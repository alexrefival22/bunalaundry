import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gatewayConnection, lookupGateway, submitGateway, GATEWAY_TIMEOUT_MS } from "./whatsapp-gateway";

const fetchMock = vi.fn();
beforeEach(() => { vi.stubEnv("BUNA_SEND_TOKEN", "test-secret"); vi.stubGlobal("fetch", fetchMock); fetchMock.mockReset(); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
const send = () => submitGateway("628123456789", "Test message", "order:one:READY");

describe("gateway transport", () => {
  it("sends the contract with Bearer, durable key and 70 second timeout", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "msg-1", status: "queued" }), { status: 202 }));
    expect(await send()).toEqual({ id: "msg-1", status: "QUEUED" });
    expect(timeout).toHaveBeenCalledWith(GATEWAY_TIMEOUT_MS);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("https://wa-api.bunalaundry.com/api/v1/messages");
    expect(options.headers.Authorization).toBe("Bearer test-secret");
    expect(options.redirect).toBe("error");
    expect(JSON.parse(options.body)).toEqual({ kind: "text", to: "628123456789", body: "Test message", idempotencyKey: "order:one:READY" });
  });
  it.each([500, 502, 408, 429])("does not retry ambiguous HTTP %s", async status => {
    fetchMock.mockResolvedValue(new Response("error", { status }));
    expect((await send()).status).toBe("UNKNOWN");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("does not retry timeout or expose arbitrary errors", async () => {
    fetchMock.mockRejectedValue(new Error("timeout test-secret"));
    const result = await send();
    expect(result.status).toBe("UNKNOWN");
    expect(JSON.stringify(result)).not.toContain("test-secret");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it.each([400, 401, 403, 413])("records explicit HTTP %s rejection", async status => {
    fetchMock.mockResolvedValue(new Response("secret error", { status }));
    expect((await send()).status).toBe("FAILED");
  });
  it.each([{}, { id: "msg-1" }, { status: "sent" }, { id: "msg-1", status: "new-status" }])("fails closed on malformed response %j", async payload => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(payload)));
    expect((await send()).status).toBe("UNKNOWN");
  });
  it("keeps a duplicate uncertain response uncertain", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ duplicate: true, id: "msg-1", status: "uncertain" })));
    expect(await send()).toEqual({ id: "msg-1", status: "UNCERTAIN" });
  });
  it("uses GET to reconcile and does not treat 404 as permission to resend", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 404 }));
    expect(await lookupGateway("msg-1")).toEqual({ id: "msg-1", status: "UNKNOWN" });
    expect(fetchMock.mock.calls[0][1].method).toBe("GET");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("rejects a mismatched status record", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "another", status: "sent" })));
    expect((await lookupGateway("msg-1")).status).toBe("UNKNOWN");
  });
  it("returns only connection state", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ state: "connected", jid: "private" })));
    expect(await gatewayConnection()).toBe("connected");
  });
  it("validates body and token before network", async () => {
    expect((await submitGateway("628123456789", "x".repeat(4097), "key")).status).toBe("FAILED");
    vi.stubEnv("BUNA_SEND_TOKEN", "");
    expect((await send()).status).toBe("FAILED");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
