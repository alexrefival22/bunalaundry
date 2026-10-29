import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  create: vi.fn(), existing: vi.fn(), logUpdate: vi.fn(), findMany: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn(),
  settings: vi.fn(), submit: vi.fn(), lookup: vi.fn(),
}));
vi.mock("./db", () => {
  const db = { notificationLog: { create: mocks.create, findUnique: mocks.existing, findUniqueOrThrow: mocks.existing, update: mocks.logUpdate },
    gatewayOutbox: { findMany: mocks.findMany, updateMany: mocks.updateMany, findUniqueOrThrow: mocks.findUnique } };
  return { prisma: { ...db, $transaction: (fn: (tx: typeof db) => unknown) => fn(db) } };
});
vi.mock("./settings", () => ({ getSettings: mocks.settings }));
vi.mock("./whatsapp-gateway", () => ({ gatewayToken: () => "token", submitGateway: mocks.submit, lookupGateway: mocks.lookup }));
import { enqueueGateway, processGatewayOutbox } from "./whatsapp-outbox";
import { sendWhatsapp } from "./whatsapp";
import type { AppSettings } from "./settings";
import type { Prisma } from "@prisma/client";
const settings = { whatsappProvider: "gateway", whatsappEnabled: true, whatsappSimulate: false };
const row = { id: "outbox", notificationId: "log", status: "PENDING", idempotencyKey: "stable", notification: { recipient: "628123456789", message: "hello" } };
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("WHATSAPP_GATEWAY_SEND_ENABLED", "true"); mocks.settings.mockResolvedValue(settings);
  mocks.create.mockImplementation(async ({ data }) => ({ id: "log", ...data })); mocks.logUpdate.mockResolvedValue({});
  mocks.updateMany.mockResolvedValue({ count: 1 }); mocks.findUnique.mockResolvedValue({ ...row, gatewayMessageId: "remote" });
  mocks.submit.mockResolvedValue({ id: "remote", status: "QUEUED" });
});
afterEach(() => vi.unstubAllEnvs());
describe("durable outbox", () => {
  it.each(["PENDING", "QUEUED", "UNKNOWN", "UNCERTAIN"])("blocks forced fallback to another provider while %s", async status => {
    mocks.existing.mockResolvedValue({ id: "original", status });
    const result = await sendWhatsapp({ to: "628123456789", event: "INVOICE", message: "hello", force: true,
      settings: { ...settings, whatsappProvider: "meta" } as AppSettings });
    expect(result).toMatchObject({ id: "original", status });
    expect(mocks.create).not.toHaveBeenCalled(); expect(mocks.submit).not.toHaveBeenCalled();
  });
  it("uses the caller transaction so business data and the outbox commit together", async () => {
    const upsert = vi.fn().mockImplementation(async ({ create }) => ({ id: "atomic", ...create }));
    const tx = { notificationLog: { upsert } } as unknown as Prisma.TransactionClient;
    const result = await enqueueGateway({ to: "628123456789", event: "READY", message: "hello", tx }, "628123456789", "order:atomic");
    expect(result.status).toBe("PENDING");
    expect(upsert.mock.calls[0][0].create.gatewayOutbox).toBeDefined();
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.submit).not.toHaveBeenCalled();
  });
  it("does not escape an aborted business transaction", async () => {
    const tx = { notificationLog: { upsert: vi.fn().mockRejectedValue({ code: "P2002" }) } } as unknown as Prisma.TransactionClient;
    await expect(enqueueGateway({ to: "628123456789", event: "READY", message: "hello", tx }, "628123456789", "order:atomic")).rejects.toEqual({ code: "P2002" });
    expect(mocks.existing).not.toHaveBeenCalled();
  });
  it("deduplicates a retried test request even when the caller changes its timestamp", async () => {
    const params = { to: "628123456789", event: "TEST", message: "hello", userId: "owner" };
    await enqueueGateway(params, params.to, "timestamp:1");
    await enqueueGateway(params, params.to, "timestamp:2");
    expect(mocks.create.mock.calls[0][0].data.dedupeKey).toBe(mocks.create.mock.calls[1][0].data.dedupeKey);
  });
  it("atomically creates the log and outbox with a stable key, even force", async () => {
    await enqueueGateway({ to: "08123456789", event: "READY", message: "hello", force: true }, "628123456789", "order:1:READY");
    const data = mocks.create.mock.calls[0][0].data;
    expect(data.dedupeKey).toBe("order:1:READY");
    expect(data.gatewayOutbox.create.idempotencyKey).toMatch(/^buna:[a-f0-9]{64}$/);
    expect(mocks.submit).not.toHaveBeenCalled();
  });
  it("returns the existing UNKNOWN message on a concurrent unique-key conflict", async () => {
    mocks.create.mockRejectedValue({ code: "P2002" }); mocks.existing.mockResolvedValue({ id: "old", status: "UNKNOWN" });
    expect(await enqueueGateway({ to: "628123456789", event: "READY", message: "hello", force: true }, "628123456789", "key")).toMatchObject({ id: "old", status: "UNKNOWN" });
    expect(mocks.submit).not.toHaveBeenCalled();
  });
  it("propagates database failures instead of reporting skipped", async () => {
    mocks.create.mockRejectedValue(new Error("database down"));
    await expect(enqueueGateway({ to: "628123456789", event: "READY", message: "hello" }, "628123456789", "key")).rejects.toThrow("database down");
  });
  it("does not enqueue simulated messages", async () => {
    mocks.settings.mockResolvedValue({ ...settings, whatsappSimulate: true });
    expect((await enqueueGateway({ to: "628123456789", event: "READY", message: "hello" }, "628123456789", "key")).status).toBe("SIMULATED");
    expect(mocks.create.mock.calls[0][0].data.gatewayOutbox).toBeUndefined();
  });
  it("does not touch the queue without the send switch", async () => {
    vi.stubEnv("WHATSAPP_GATEWAY_SEND_ENABLED", "false");
    expect(await processGatewayOutbox()).toEqual({ submitted: 0, checked: 0 });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });
  it("does not send when provider is switched or simulation enabled", async () => {
    mocks.settings.mockResolvedValue({ ...settings, whatsappProvider: "meta" });
    await processGatewayOutbox(); expect(mocks.findMany).not.toHaveBeenCalled();
  });
  it("only a winning atomic claim sends", async () => {
    mocks.findMany.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
    mocks.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await processGatewayOutbox()).submitted).toBe(0); expect(mocks.submit).not.toHaveBeenCalled();
  });
  it("persists UNKNOWN before network I/O", async () => {
    mocks.findMany.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
    mocks.submit.mockImplementation(async () => {
      expect(mocks.logUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "UNKNOWN" }) }));
      return { status: "UNKNOWN" };
    });
    await processGatewayOutbox(); expect(mocks.submit).toHaveBeenCalledTimes(1);
  });
  it("reconciles uncertain messages using lookup only", async () => {
    mocks.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ ...row, status: "UNCERTAIN", gatewayMessageId: "remote" }]);
    mocks.lookup.mockResolvedValue({ id: "remote", status: "SENT" });
    expect(await processGatewayOutbox()).toEqual({ submitted: 0, checked: 1 });
    expect(mocks.submit).not.toHaveBeenCalled(); expect(mocks.lookup).toHaveBeenCalledWith("remote");
  });
});
