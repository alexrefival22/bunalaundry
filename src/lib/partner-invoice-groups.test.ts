import { describe, expect, it } from "vitest";
import { groupInvoiceOrders } from "./partner-invoice-groups";
import { buildPartnerInvoiceSnapshot, parsePartnerInvoiceSnapshot } from "./partner-invoices";

describe("invoice kategori partner", () => {
  it("menggabungkan kategori dari beberapa batch tanpa mengubah jumlah tagihan", () => {
    const orders = [
      { serviceCategoryName: "Hotel", amount: 100_000 },
      { serviceCategoryName: "Restaurant", amount: 50_000 },
      { serviceCategoryName: "Hotel", amount: 70_000 },
      { amount: 30_000 },
    ];
    const groups = groupInvoiceOrders(orders);
    expect(groups.map(({ name, subtotal }) => ({ name, subtotal }))).toEqual([
      { name: "Hotel", subtotal: 170_000 }, { name: "Restaurant", subtotal: 50_000 }, { name: "Tanpa kategori", subtotal: 30_000 },
    ]);
    expect(groups.reduce((sum, group) => sum + group.subtotal, 0)).toBe(250_000);
    expect(groupInvoiceOrders([orders[1]])).toHaveLength(1);
  });

  it("membekukan kategori agar perubahan nama tidak mengubah invoice lama", () => {
    const category = { name: "Hotel" };
    const snapshot = buildPartnerInvoiceSnapshot({
      invoiceNo: "TEST", issuedAt: new Date(), periodStart: new Date(), periodEnd: new Date(), dueAt: new Date(),
      notes: null, createdByName: "Owner",
      business: { name: "Buna", address: "", phone: "", email: "", accentColor: "#123456", paymentInfo: "", terms: "", footer: "" },
      partner: { code: "P1", name: "Partner", picName: null, phone: null, email: null, address: null, paymentTermDays: 0, billingCycle: "MONTHLY" },
      totals: { subtotal: 100, discount: 0, total: 100 },
      orders: [{ orderId: "o1", orderNo: "O1", receivedAt: new Date().toISOString(), serviceCategoryName: category.name, status: "RECEIVED", paymentStatus: "UNPAID", total: 100, paidAmount: 0, dueAmount: 100, amount: 100, items: [] }],
    });
    category.name = "Nama baru";
    expect(parsePartnerInvoiceSnapshot(JSON.stringify(snapshot))?.orders[0].serviceCategoryName).toBe("Hotel");
  });
});
