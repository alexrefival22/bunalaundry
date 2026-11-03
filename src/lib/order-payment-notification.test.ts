import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSettings: vi.fn(), audit: vi.fn(), nextDocNumber: vi.fn(), enqueue: vi.fn(),
  transaction: vi.fn(), findOrder: vi.fn(), createOrder: vi.fn(), updateOrder: vi.fn(),
  createPayment: vi.fn(), findCustomer: vi.fn(), notificationCreate: vi.fn(), notificationFind: vi.fn(),
}));
vi.mock("./db", () => ({ prisma: {
  $transaction: mocks.transaction,
  order: { findUnique: mocks.findOrder },
  notificationLog: { create: mocks.notificationCreate, findUnique: mocks.notificationFind },
} }));
vi.mock("./audit", () => ({ writeAudit: mocks.audit }));
vi.mock("./settings", () => ({ getSettings: mocks.getSettings }));
vi.mock("./numbering", () => ({ nextDocNumber: mocks.nextDocNumber, nextCode: vi.fn() }));
vi.mock("./whatsapp-outbox", () => ({ enqueueGateway: mocks.enqueue }));
vi.mock("./signed-link", () => ({ publicTrackUrl: () => "https://example.test/track", publicInvoiceUrl: () => "https://example.test/invoice" }));

import { addOrderPayment, createOrder } from "./orders";
import { sendOrderNotification } from "./whatsapp";
import { orderCreateSchema, paymentSchema } from "./validation";
import type { SessionUser } from "./auth";

const user = { id: "staff", name: "Staff test", role: "OWNER" } as SessionUser;
const tx = {
  order: { findUnique: mocks.findOrder, create: mocks.createOrder, update: mocks.updateOrder },
  payment: { create: mocks.createPayment },
  customer: { findUnique: mocks.findCustomer },
};
let current: any;
let committed = false;
let settings: any;

beforeEach(() => {
  vi.clearAllMocks();
  committed = false;
  current = {
    id: "order-1", orderNo: "ORD-1", type: "RETAIL", total: 100_000,
    status: "RECEIVED", paymentStatus: "UNPAID", paidAmount: 0, dueAmount: 100_000,
    customer: { id: "customer-1", name: "Test customer", phone: "081234567890" },
    invoice: null, partner: null, partnerId: null, payments: [],
  };
  settings = {
    orderPrefix: "ORD", invoicePrefix: "INV", ownerApprovalDiscountPercent: 50,
    whatsappProvider: "gateway", whatsappEnabled: true, whatsappSimulate: true,
    notifyOnStatusChange: false, businessName: "Test Laundry",
    templates: {
      PAYMENT_RECEIVED: "{customer}|{receipt_no}|{payment_amount}|{payment_method}|{due_amount}|{payment_status}",
      ORDER_RECEIVED: "Order {order_no}",
    },
  };
  let paymentSequence = 0;
  mocks.getSettings.mockImplementation(async () => settings);
  mocks.audit.mockResolvedValue(undefined);
  mocks.findOrder.mockImplementation(async () => current);
  mocks.findCustomer.mockResolvedValue(current.customer);
  mocks.updateOrder.mockImplementation(async ({ data }: any) => Object.assign(current, data));
  mocks.createOrder.mockImplementation(async ({ data }: any) => Object.assign(current, data));
  mocks.createPayment.mockImplementation(async ({ data }: any) => {
    current.payments.push(data);
    return { id: data.receiptNo, ...data };
  });
  mocks.nextDocNumber.mockImplementation(async (_: unknown, kind: string) => kind === "payment" ? `RCPT-${++paymentSequence}` : "ORD-1");
  mocks.transaction.mockImplementation(async (fn: (client: typeof tx) => Promise<unknown>) => {
    const result = await fn(tx);
    committed = true;
    return result;
  });
  mocks.enqueue.mockResolvedValue({ id: "notification-1", status: "PENDING" });
  mocks.notificationCreate.mockResolvedValue({ id: "notification-1" });
  mocks.notificationFind.mockResolvedValue(null);
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Unexpected network access in unit test"); }));
});
afterEach(() => vi.unstubAllGlobals());

describe("opt-in payment receipt notifications", () => {
  it("defaults to false for existing payment and checkout callers", () => {
    expect(paymentSchema.parse({ amount: 1000, method: "CASH" }).sendNotification).toBe(false);
    const data = orderCreateSchema.parse(checkoutInput());
    expect(data.advancePayment?.sendNotification).toBe(false);
  });

  it("records payment without notification when unchecked", async () => {
    const result = await addOrderPayment("order-1", { amount: 10_000, method: "CASH", sendNotification: false }, user);
    expect(result.receiptNo).toBe("RCPT-1");
    expect(result.notification).toBeNull();
    expect(mocks.enqueue).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("enqueues gateway receipts inside the same transaction and uses a unique key per installment", async () => {
    mocks.enqueue.mockImplementation(async (params: any) => {
      expect(committed).toBe(false);
      expect(params.tx).toBe(tx);
      expect(params.message).not.toMatch(/\{\w+\}/);
      return { id: params.dedupeKey, status: "PENDING" };
    });
    await addOrderPayment("order-1", { amount: 10_000, method: "CASH", sendNotification: true }, user);
    committed = false;
    await addOrderPayment("order-1", { amount: 20_000, method: "CASH", sendNotification: true }, user);
    const calls = mocks.enqueue.mock.calls.map(([params]) => params);
    expect(calls.map((p) => p.dedupeKey)).toEqual([
      "order:order-1:PAYMENT_RECEIVED:RCPT-1", "order:order-1:PAYMENT_RECEIVED:RCPT-2",
    ]);
    expect(calls[0].message).toContain("RCPT-1");
    expect(calls[1].message).toContain("RCPT-2");
    expect(current.dueAmount).toBe(70_000);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects the gateway business transaction if enqueue persistence fails", async () => {
    mocks.enqueue.mockRejectedValueOnce(new Error("outbox persistence failed"));
    await expect(addOrderPayment("order-1", { amount: 10_000, method: "CASH", sendNotification: true }, user)).rejects.toThrow("outbox persistence failed");
    expect(committed).toBe(false);
  });

  it("does not report committed payment as failed if non-gateway notification logging fails", async () => {
    settings.whatsappProvider = "meta";
    mocks.notificationFind.mockImplementation(async () => {
      expect(committed).toBe(true);
      throw new Error("notification log failure");
    });
    const result = await addOrderPayment("order-1", { amount: 10_000, method: "CASH", sendNotification: true }, user);
    expect(result.receiptNo).toBe("RCPT-1");
    expect(result.order.paidAmount).toBe(10_000);
    expect(result.notification?.status).toBe("FAILED");
    expect(result.notification?.error).not.toContain("notification log failure");
    expect(mocks.enqueue).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("respects global notification disable even when checked", async () => {
    settings.whatsappEnabled = false;
    const result = await addOrderPayment("order-1", { amount: 10_000, method: "CASH", sendNotification: true }, user);
    expect(result.notification?.status).toBe("SKIPPED");
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("does not label refunds as payment received", async () => {
    current.payments = [{ type: "PAYMENT", amount: 20_000 }];
    await addOrderPayment("order-1", { amount: 10_000, method: "CASH", type: "REFUND", sendNotification: true }, user);
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("refuses receipt-less PAYMENT_RECEIVED to prevent order-wide deduplication", async () => {
    expect((await sendOrderNotification({ orderId: "order-1", event: "PAYMENT_RECEIVED", settings })).status).toBe("SKIPPED");
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });
});

function checkoutInput() {
  return {
    type: "RETAIL", customerId: "customer-1", sendNotification: false,
    items: [{ serviceName: "Laundry", serviceUnit: "KG", quantity: 1, unitPrice: 100_000 }],
    advancePayment: { amount: 10_000, method: "CASH" },
  };
}

describe("checkout payment receipt independence", () => {
  it("preserves intake-linked order category and measured weight through authoritative pricing", async () => {
    const partnerTx = {
      ...tx,
      partner: { findUnique: vi.fn().mockResolvedValue({ id: "partner-1", name: "Hotel test", status: "ACTIVE", creditLimit: 0 }) },
      intakeBatch: { findUnique: vi.fn().mockResolvedValue({ id: "intake-1", partnerId: "partner-1" }) },
    };
    mocks.transaction.mockImplementationOnce(async (fn: (client: typeof partnerTx) => Promise<unknown>) => {
      const result = await fn(partnerTx); committed = true; return result;
    });
    const input = orderCreateSchema.parse({
      type: "PARTNER", partnerId: "partner-1", intakeBatchId: "intake-1", sendNotification: false,
      items: [{ categoryId: "category-1", serviceName: "Sprei", serviceUnit: "PCS", quantity: 6, unitPrice: 10_000, weightKg: 3.5 }],
    });
    await createOrder(input, user);
    expect(mocks.createOrder.mock.calls[0][0].data).toMatchObject({
      partnerId: "partner-1", intakeBatchId: "intake-1",
      items: { create: [expect.objectContaining({ categoryId: "category-1", weightKg: 3.5, quantity: 6, lineTotal: 60_000 })] },
    });
  });

  it("sends only the advance-payment receipt when order notification is unchecked", async () => {
    const input = orderCreateSchema.parse(checkoutInput());
    input.advancePayment!.sendNotification = true;
    const result = await createOrder(input, user);
    expect(result.notification).toBeNull();
    expect(result.paymentNotification?.status).toBe("PENDING");
    expect(mocks.enqueue).toHaveBeenCalledTimes(1);
    expect(mocks.enqueue.mock.calls[0][0]).toMatchObject({ event: "PAYMENT_RECEIVED", tx });
  });

  it("sends only order notification when payment notification is unchecked", async () => {
    const input = orderCreateSchema.parse(checkoutInput());
    input.sendNotification = true;
    const result = await createOrder(input, user);
    expect(result.notification?.status).toBe("PENDING");
    expect(result.paymentNotification).toBeNull();
    expect(mocks.enqueue).toHaveBeenCalledTimes(1);
    expect(mocks.enqueue.mock.calls[0][0].event).toBe("ORDER_RECEIVED");
  });

  it("returns saved checkout with failed receipt notification after a non-gateway failure", async () => {
    settings.whatsappProvider = "meta";
    mocks.notificationFind.mockRejectedValueOnce(new Error("notification failure"));
    const input = orderCreateSchema.parse(checkoutInput());
    input.advancePayment!.sendNotification = true;
    const result = await createOrder(input, user);
    expect(committed).toBe(true);
    expect(result.order.paidAmount).toBe(10_000);
    expect(result.paymentNotification?.status).toBe("FAILED");
  });
});
