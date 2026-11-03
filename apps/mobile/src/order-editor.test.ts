import { describe, expect, it } from "vitest";
import { orderEditBlock, orderEditDraft, orderEditFinancialBlock, orderEditPayload, orderEditPreview } from "./order-editor";
const order = { id: "order-1", status: "WASHING", type: "PARTNER", partnerId: "partner-1", customerId: null, intakeBatchId: "intake-1", paidAmount: 1000, estimatedDoneAt: "2026-11-03T03:30:00.000Z", subtotal: 22500, itemDiscount: 1000, discountAmount: 2250, pickupFee: 1000, deliveryFee: 2000, additionalFee: 500, taxAmount: 2375, total: 26125, discountType: "PERCENT", discountValue: 10, taxRate: 10,
  items: [{ serviceId: "service-1", categoryId: "cat-1", serviceName: "Cuci", serviceUnit: "KG", quantity: 2.5, unitPrice: 7000, discount: 1000, weightKg: 3.75, note: "Pisahkan", treatments: [{ treatmentId: "t-1", name: "Treatment", price: 3000, quantity: 2 }] }] };
describe("order editing mobile contract", () => {
  it("preserves fractional quantities, category, weight and treatment pricing while excluding immutable customer/partner/payment fields", () => {
    const payload = orderEditPayload(orderEditDraft(order));
    expect(payload.items[0]).toMatchObject({ serviceId: "service-1", categoryId: "cat-1", quantity: 2.5, weightKg: 3.75, treatments: [{ treatmentId: "t-1", price: 3000, quantity: 2, name: "Treatment" }] });
    expect(payload.estimatedDoneAt).toBe(order.estimatedDoneAt);
    for (const field of ["customerId", "partnerId", "intakeBatchId", "advancePayment", "paidAmount", "total"]) expect(payload).not.toHaveProperty(field);
  });
  it("calculates fees, item/order discounts and tax with the canonical engine", () => {
    const totals = orderEditPreview(orderEditPayload(orderEditDraft(order)));
    expect(totals).toMatchObject({ subtotal: 22500, itemDiscount: 1000, discountAmount: 2250, total: 26125, taxAmount: 2375 });
  });
  it("blocks reductions below received payments and billed financial changes while allowing notes-only edits", () => {
    const totals = orderEditPreview(orderEditPayload(orderEditDraft(order)));
    expect(orderEditFinancialBlock({ ...order, paidAmount: 30000 }, totals)).toContain("pembayaran");
    expect(orderEditFinancialBlock({ ...order, invoiceLinks: [{ invoiceId: "invoice-1" }] }, totals)).toBeNull();
    expect(orderEditFinancialBlock({ ...order, invoiceLinks: [{ invoiceId: "invoice-1" }] }, { ...totals, total: totals.total + 1000 })).toContain("VOID");
  });
  it("matches status and role guards before permitting an edit", () => {
    expect(orderEditBlock(order, { role: "CASHIER", permissions: ["orders.edit"] })).toBeNull();
    expect(orderEditBlock({ ...order, status: "COMPLETED" }, { role: "OWNER", permissions: ["orders.edit"] })).toContain("selesai");
    expect(orderEditBlock({ ...order, invoice: {} }, { role: "CASHIER", permissions: ["orders.edit"] })).toContain("Admin/Owner");
    expect(orderEditBlock(order, { role: "OPERATOR", permissions: [] })).toContain("izin");
  });
  it("rejects invalid treatment counts, totals and weights without a mutation", () => {
    const draft = orderEditDraft(order); draft.items[0].treatments[0].quantity = "0";
    expect(() => orderEditPayload(draft)).toThrow("minimal 1");
    draft.items[0].treatments[0].quantity = "1"; draft.items[0].weightKg = "-1";
    expect(() => orderEditPayload(draft)).toThrow("Berat");
    draft.items[0].weightKg = ""; draft.discountValue = "101";
    expect(() => orderEditPayload(draft)).toThrow("100%");
  });
});
