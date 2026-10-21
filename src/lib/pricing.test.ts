import { describe, expect, it } from "vitest";
import {
  computeOrderTotals,
  computePartnerInvoiceTotals,
  dueAmountFor,
  netPaid,
  paymentStatusFor,
  priceItem,
  validateDiscount,
} from "./pricing";

const POLICY = { maxPercent: 20, ownerApprovalPercent: 10 };

describe("priceItem", () => {
  it("menjumlahkan treatment lalu mengurangi diskon item", () => {
    const item = priceItem({
      serviceName: "Cuci Kemeja",
      serviceUnit: "PCS",
      quantity: 2,
      unitPrice: 10_000,
      discount: 5_000,
      treatments: [{ name: "Pewangi", price: 2_000, quantity: 2 }],
    });

    expect(item.gross).toBe(20_000);
    expect(item.treatmentTotal).toBe(4_000);
    expect(item.discount).toBe(5_000);
    expect(item.lineTotal).toBe(19_000);
  });

  it("membatasi diskon item agar tidak melebihi nilai baris", () => {
    const item = priceItem({
      serviceName: "Setrika",
      serviceUnit: "PCS",
      quantity: 1,
      unitPrice: 8_000,
      discount: 50_000,
    });

    expect(item.discount).toBe(8_000);
    expect(item.lineTotal).toBe(0);
  });
});

describe("computeOrderTotals", () => {
  it("menghitung diskon persen, biaya antar-jemput, dan pajak", () => {
    const totals = computeOrderTotals({
      items: [{ serviceName: "Cuci Setrika", serviceUnit: "KG", quantity: 2, unitPrice: 25_000 }],
      discount: { type: "PERCENT", value: 10 },
      pickupFee: 5_000,
      taxRate: 10,
    });

    expect(totals.subtotal).toBe(50_000);
    expect(totals.discountAmount).toBe(5_000);
    expect(totals.taxAmount).toBe(5_000);
    expect(totals.total).toBe(55_000);
  });

  it("tidak pernah menghasilkan total negatif", () => {
    const totals = computeOrderTotals({
      items: [{ serviceName: "Cuci", serviceUnit: "KG", quantity: 1, unitPrice: 10_000 }],
      discount: { type: "FIXED", value: 99_999 },
    });

    expect(totals.discountAmount).toBe(10_000);
    expect(totals.total).toBe(0);
  });

  it("menjepit tarif pajak ke 0-100", () => {
    const totals = computeOrderTotals({
      items: [{ serviceName: "Cuci", serviceUnit: "KG", quantity: 1, unitPrice: 10_000 }],
      taxRate: 150,
    });

    expect(totals.taxRate).toBe(100);
    expect(totals.taxAmount).toBe(10_000);
    expect(totals.total).toBe(20_000);
  });
});

describe("validateDiscount", () => {
  it("mengizinkan kasir sampai batas diskon", () => {
    const result = validateDiscount({ subtotal: 100_000, type: "PERCENT", value: 10, role: "CASHIER", policy: POLICY });
    expect(result.ok).toBe(true);
    expect(result.amount).toBe(10_000);
    expect(result.requiresApproval).toBe(false);
  });

  it("meminta persetujuan Owner di atas ambang", () => {
    const result = validateDiscount({ subtotal: 100_000, type: "PERCENT", value: 15, role: "CASHIER", policy: POLICY });
    expect(result.ok).toBe(false);
    expect(result.requiresApproval).toBe(true);
  });

  it("menolak diskon melebihi batas keras non-owner", () => {
    const result = validateDiscount({ subtotal: 100_000, type: "PERCENT", value: 25, role: "CASHIER", policy: POLICY });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("batas 20%");
  });

  it("mengizinkan Owner memberi diskon di atas ambang", () => {
    const result = validateDiscount({ subtotal: 100_000, type: "PERCENT", value: 25, role: "OWNER", policy: POLICY });
    expect(result.ok).toBe(true);
    expect(result.amount).toBe(25_000);
  });

  it("menolak diskon nominal melebihi subtotal", () => {
    const result = validateDiscount({ subtotal: 50_000, type: "FIXED", value: 60_000, role: "OWNER", policy: POLICY });
    expect(result.ok).toBe(false);
    expect(result.amount).toBe(0);
  });

  it("mengembalikan nol bila tidak ada diskon", () => {
    const result = validateDiscount({ subtotal: 50_000, type: null, value: 0, role: "CASHIER", policy: POLICY });
    expect(result.ok).toBe(true);
    expect(result.amount).toBe(0);
  });
});

describe("status pembayaran", () => {
  it("menentukan status dari total dan jumlah dibayar", () => {
    expect(paymentStatusFor(1_000, 0)).toBe("UNPAID");
    expect(paymentStatusFor(1_000, 400)).toBe("PARTIAL");
    expect(paymentStatusFor(1_000, 1_000)).toBe("PAID");
    expect(paymentStatusFor(0, 0)).toBe("PAID");
  });

  it("menghitung sisa tagihan tanpa nilai negatif", () => {
    expect(dueAmountFor(10_000, 4_000)).toBe(6_000);
    expect(dueAmountFor(10_000, 15_000)).toBe(0);
  });

  it("menghitung kas bersih setelah refund", () => {
    expect(netPaid([{ amount: 10_000 }, { amount: 2_500, type: "REFUND" }])).toBe(7_500);
  });
});

describe("computePartnerInvoiceTotals", () => {
  it("hanya menagih sisa yang belum dibayar dan belum ditagih", () => {
    const totals = computePartnerInvoiceTotals(
      [
        { total: 10_000, paidAmount: 2_000 },
        { total: 5_000, paidAmount: 5_000 },
        { total: 8_000, paidAmount: 0, invoicedAmount: 3_000 },
      ],
      1_000,
    );

    expect(totals.subtotal).toBe(13_000);
    expect(totals.discount).toBe(1_000);
    expect(totals.total).toBe(12_000);
  });

  it("membatasi diskon pada subtotal", () => {
    const totals = computePartnerInvoiceTotals([{ total: 4_000, paidAmount: 0 }], 9_000);
    expect(totals.discount).toBe(4_000);
    expect(totals.total).toBe(0);
  });

  it("menghitung diskon persen dari subtotal dan menyimpan nilai mentahnya", () => {
    const totals = computePartnerInvoiceTotals([{ total: 200_000, paidAmount: 0 }], 10, "PERCENT");
    expect(totals).toMatchObject({
      subtotal: 200_000,
      discount: 20_000,
      discountType: "PERCENT",
      discountValue: 10,
      total: 180_000,
    });
  });

  it("membatasi persen pada 100% dan membulatkan rupiah", () => {
    const totals = computePartnerInvoiceTotals([{ total: 150_000, paidAmount: 0 }], 150, "PERCENT");
    expect(totals.discount).toBe(150_000);
    expect(totals.discountValue).toBe(100);
    expect(totals.total).toBe(0);
  });

  it("diskon nominal (FIXED) menyimpan nilai rupiah yang sudah dibatasi", () => {
    const totals = computePartnerInvoiceTotals([{ total: 100_000, paidAmount: 0 }], 25_000, "FIXED");
    expect(totals).toMatchObject({ discountType: "FIXED", discountValue: 25_000, discount: 25_000 });
  });

  it("invoice lama tanpa jenis diskon diperlakukan sebagai nominal", () => {
    const totals = computePartnerInvoiceTotals([{ total: 100_000, paidAmount: 0 }], 12_500, null);
    expect(totals).toMatchObject({ discountType: null, discountValue: 12_500, discount: 12_500 });
  });
});
