import { describe, expect, it } from "vitest";
import { billedOrderEditBlocker, orderFinancialsChanged, type OrderFinancials } from "@/lib/order-edit";

const CURRENT: OrderFinancials = {
  subtotal: 100_000,
  itemDiscount: 5_000,
  discountAmount: 10_000,
  pickupFee: 0,
  deliveryFee: 5_000,
  additionalFee: 0,
  taxAmount: 0,
  total: 90_000,
};

const next = (overrides: Partial<OrderFinancials> = {}): OrderFinancials => ({ ...CURRENT, ...overrides });

describe("orderFinancialsChanged", () => {
  it("menganggap nilai yang sama tidak berubah", () => {
    expect(orderFinancialsChanged(CURRENT, next())).toBe(false);
  });

  it("mendeteksi perubahan total", () => {
    expect(orderFinancialsChanged(CURRENT, next({ total: 95_000 }))).toBe(true);
  });

  it.each(["subtotal", "itemDiscount", "discountAmount", "pickupFee", "deliveryFee", "additionalFee", "taxAmount"] as const)(
    "mendeteksi perubahan komponen %s",
    (field) => {
      expect(orderFinancialsChanged(CURRENT, next({ [field]: CURRENT[field] + 1 }))).toBe(true);
    },
  );

  it("mengabaikan selisih di bawah satu rupiah", () => {
    expect(orderFinancialsChanged(CURRENT, next({ total: CURRENT.total + 0.4 }))).toBe(false);
  });
});

describe("billedOrderEditBlocker", () => {
  it("mengizinkan perubahan bila pesanan belum masuk invoice partner", () => {
    expect(billedOrderEditBlocker({ invoiceNumbers: [], current: CURRENT, next: next({ total: 1 }) })).toBeNull();
  });

  it("mengizinkan perubahan non-nominal pada pesanan yang sudah ditagihkan", () => {
    expect(
      billedOrderEditBlocker({ invoiceNumbers: ["BL-PINV-1"], current: CURRENT, next: next() }),
    ).toBeNull();
  });

  it("menolak perubahan nominal dan menyebut nomor invoice", () => {
    const message = billedOrderEditBlocker({
      invoiceNumbers: ["BL-PINV-1"],
      current: CURRENT,
      next: next({ additionalFee: 2_500 }),
    });
    expect(message).toContain("BL-PINV-1");
    expect(message).toContain("VOID");
  });

  it("menyebut semua invoice bila pesanan muncul di lebih dari satu dokumen", () => {
    const message = billedOrderEditBlocker({
      invoiceNumbers: ["BL-PINV-1", "BL-PINV-2"],
      current: CURRENT,
      next: next({ discountAmount: 0 }),
    });
    expect(message).toContain("BL-PINV-1, BL-PINV-2");
  });
});
