import { describe, expect, it } from "vitest";
import {
  ORDER_DELETION_MESSAGES,
  orderDeletionBlockers,
  orderDeletionMessage,
  type OrderDeletionFacts,
} from "@/lib/order-delete";

const CLEAN: OrderDeletionFacts = {
  status: "CANCELLED",
  paymentCount: 0,
  invoiceCount: 0,
  partnerInvoiceCount: 0,
};

const codes = (facts: Partial<OrderDeletionFacts>) =>
  orderDeletionBlockers({ ...CLEAN, ...facts }).map((blocker) => blocker.code);

describe("orderDeletionBlockers", () => {
  it("mengizinkan pesanan batal tanpa pembayaran dan tanpa dokumen", () => {
    expect(orderDeletionBlockers(CLEAN)).toEqual([]);
  });

  it.each(["RECEIVED", "PROCESSING", "COMPLETED", "DELIVERED"])(
    "menolak pesanan berstatus %s karena belum dibatalkan",
    (status) => {
      expect(codes({ status })).toEqual(["NOT_CANCELLED"]);
    },
  );

  it("menolak status yang hanya mirip CANCELLED (harus huruf besar persis)", () => {
    expect(codes({ status: "cancelled" })).toEqual(["NOT_CANCELLED"]);
  });

  it("menolak pesanan yang sudah punya pembayaran", () => {
    expect(codes({ paymentCount: 1 })).toEqual(["HAS_PAYMENT"]);
  });

  it("refund juga dihitung sebagai pembayaran", () => {
    expect(codes({ paymentCount: 2 })).toEqual(["HAS_PAYMENT"]);
  });

  it("menolak pesanan yang sudah punya invoice", () => {
    expect(codes({ invoiceCount: 1 })).toEqual(["HAS_INVOICE"]);
  });

  it("menolak pesanan yang sudah masuk invoice partner", () => {
    expect(codes({ partnerInvoiceCount: 1 })).toEqual(["HAS_PARTNER_INVOICE"]);
  });

  it("mengumpulkan semua alasan dengan urutan tetap", () => {
    expect(
      codes({ status: "COMPLETED", paymentCount: 1, invoiceCount: 1, partnerInvoiceCount: 1 }),
    ).toEqual(["NOT_CANCELLED", "HAS_PAYMENT", "HAS_INVOICE", "HAS_PARTNER_INVOICE"]);
  });

  it("memberi pesan yang bisa langsung ditampilkan untuk setiap alasan", () => {
    const blockers = orderDeletionBlockers({ ...CLEAN, paymentCount: 1, invoiceCount: 1 });
    for (const blocker of blockers) {
      expect(blocker.message).toBe(ORDER_DELETION_MESSAGES[blocker.code]);
      expect(blocker.message.length).toBeGreaterThan(10);
    }
  });
});

describe("orderDeletionMessage", () => {
  it("menggabungkan beberapa alasan menjadi satu kalimat", () => {
    const message = orderDeletionMessage(orderDeletionBlockers({ ...CLEAN, status: "COMPLETED", paymentCount: 1 }));
    expect(message).toBe(
      `${ORDER_DELETION_MESSAGES.NOT_CANCELLED} ${ORDER_DELETION_MESSAGES.HAS_PAYMENT}`,
    );
  });

  it("kosong bila pesanan boleh dihapus", () => {
    expect(orderDeletionMessage(orderDeletionBlockers(CLEAN))).toBe("");
  });
});
