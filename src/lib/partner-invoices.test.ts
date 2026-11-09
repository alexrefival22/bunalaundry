import { describe, expect, it } from "vitest";
import {
  billableAmountFor,
  buildPartnerInvoiceSnapshot,
  distributeDiscount,
  dueDateFor,
  invoiceDueAmount,
  invoiceOutstanding,
  isOverdue,
  parsePartnerInvoiceSnapshot,
} from "@/lib/partner-invoices";
import type { PartnerInvoiceSnapshotOrder } from "@/lib/partner-invoices";

describe("distributeDiscount", () => {
  it("membagi diskon proporsional dan jumlahnya tetap sama dengan diskon", () => {
    const shares = distributeDiscount(8_000, [158_000, 100_000]);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBe(8_000);
    expect(shares[0]).toBeGreaterThan(shares[1]);
  });

  it("membebankan sisa pembulatan ke pesanan terakhir", () => {
    const shares = distributeDiscount(1_000, [1, 1, 1]);
    expect(shares).toEqual([333, 333, 334]);
  });

  it("mengembalikan nol bila diskon nol atau tanpa pesanan berbobot", () => {
    expect(distributeDiscount(0, [100_000, 50_000])).toEqual([0, 0]);
    expect(distributeDiscount(5_000, [0, 0])).toEqual([0, 0]);
    expect(distributeDiscount(5_000, [])).toEqual([]);
  });

  it("tidak membagi ke pesanan tanpa nominal tagihan", () => {
    expect(distributeDiscount(10_000, [200_000, 0])).toEqual([10_000, 0]);
  });

  it("diskon sebesar total tagihan menutup seluruh pesanan", () => {
    expect(distributeDiscount(258_000, [158_000, 100_000])).toEqual([158_000, 100_000]);
  });
});

describe("invoiceDueAmount", () => {
  it("mengurangi total invoice dengan pembayaran yang masuk", () => {
    expect(invoiceDueAmount({ total: 250_000, paidAmount: 100_000 })).toBe(150_000);
  });

  it("tidak pernah negatif walau pembayaran melebihi total", () => {
    expect(invoiceDueAmount({ total: 100_000, paidAmount: 150_000 })).toBe(0);
  });

  it("sisa penuh saat belum ada pembayaran", () => {
    expect(invoiceDueAmount({ total: 90_000, paidAmount: 0 })).toBe(90_000);
  });
});

describe("invoiceOutstanding", () => {
  it("memakai sisa tagihan untuk invoice aktif", () => {
    expect(invoiceOutstanding({ status: "UNPAID", total: 250_000, paidAmount: 0 })).toBe(250_000);
    expect(invoiceOutstanding({ status: "PARTIAL", total: 250_000, paidAmount: 100_000 })).toBe(150_000);
  });

  it("mengabaikan invoice VOID agar tidak menambah outstanding", () => {
    expect(invoiceOutstanding({ status: "VOID", total: 250_000, paidAmount: 0 })).toBe(0);
  });

  it("nol untuk invoice yang sudah lunas", () => {
    expect(invoiceOutstanding({ status: "PAID", total: 250_000, paidAmount: 250_000 })).toBe(0);
  });
});

describe("dueDateFor", () => {
  const issuedAt = new Date("2026-10-21T00:00:00.000Z");

  it("menambahkan termin pembayaran partner dalam hari", () => {
    expect(dueDateFor(issuedAt, 14).toISOString()).toBe("2026-11-04T00:00:00.000Z");
  });

  it("termin 0 berarti jatuh tempo pada tanggal terbit", () => {
    expect(dueDateFor(issuedAt, 0).toISOString()).toBe(issuedAt.toISOString());
  });

  it("termin negatif diperlakukan sebagai 0", () => {
    expect(dueDateFor(issuedAt, -5).toISOString()).toBe(issuedAt.toISOString());
  });
});

describe("billableAmountFor", () => {
  it("menghitung sisa tagihan pesanan yang akan ditagihkan", () => {
    expect(billableAmountFor({ total: 300_000, paidAmount: 120_000 })).toBe(180_000);
  });

  it("nol bila pesanan sudah lunas", () => {
    expect(billableAmountFor({ total: 300_000, paidAmount: 300_000 })).toBe(0);
  });

  it("tidak negatif walau pembayaran melebihi total (refund)", () => {
    expect(billableAmountFor({ total: 200_000, paidAmount: 250_000 })).toBe(0);
  });
});

describe("isOverdue", () => {
  const now = new Date("2026-10-21T00:00:00.000Z");

  it("true bila belum lunas dan jatuh tempo sudah lewat", () => {
    expect(isOverdue({ status: "UNPAID", dueAt: new Date("2026-10-20T00:00:00.000Z") }, now)).toBe(true);
    expect(isOverdue({ status: "PARTIAL", dueAt: new Date("2026-10-01T00:00:00.000Z") }, now)).toBe(true);
  });

  it("false bila jatuh tempo belum lewat", () => {
    expect(isOverdue({ status: "UNPAID", dueAt: new Date("2026-11-04T00:00:00.000Z") }, now)).toBe(false);
  });

  it("false untuk invoice lunas atau dibatalkan", () => {
    expect(isOverdue({ status: "PAID", dueAt: new Date("2026-01-01T00:00:00.000Z") }, now)).toBe(false);
    expect(isOverdue({ status: "VOID", dueAt: new Date("2026-01-01T00:00:00.000Z") }, now)).toBe(false);
  });
});

const BUSINESS_SNAPSHOT = {
  name: "Buna Laundry",
  address: "Jl. Kenanga 5, Jakarta",
  phone: "021-5551234",
  email: "halo@bunalaundry.id",
  accentColor: "#1d68d8",
  paymentInfo: "BCA 1234567890 a/n Buna Laundry",
  terms: "Barang disimpan maksimal 30 hari.",
  footer: "Terima kasih telah menggunakan Buna Laundry.",
};

const PARTNER_SNAPSHOT = {
  code: "PT-0001",
  name: "Hotel Mawar",
  picName: "Ibu Rina",
  phone: "081200000001",
  email: "finance@hotelmawar.test",
  address: "Jl. Mawar 10, Jakarta",
  paymentTermDays: 14,
  billingCycle: "MONTHLY",
};

const SNAPSHOT_ORDER: PartnerInvoiceSnapshotOrder = {
  orderId: "order_1",
  orderNo: "BL-ORD-20261001-0001",
  receivedAt: "2026-10-01T02:00:00.000Z",
  status: "COMPLETED",
  paymentStatus: "PARTIAL",
  total: 350_000,
  paidAmount: 100_000,
  dueAmount: 250_000,
  amount: 300_000,
  items: [
    {
      serviceName: "Cuci Kering",
      quantity: 12,
      serviceUnit: "kg",
      lineTotal: 300_000,
      unitPrice: 25_000,
      discount: 0,
      weightKg: 12,
      note: null,
      treatments: [{ name: "Pewangi", quantity: 1, price: 5_000, total: 5_000 }],
    },
  ],
};

function buildSnapshot(
  orders = [SNAPSHOT_ORDER],
  totals: Parameters<typeof buildPartnerInvoiceSnapshot>[0]["totals"] = {
    subtotal: 750_000,
    discount: 50_000,
    total: 700_000,
  },
) {
  return buildPartnerInvoiceSnapshot({
    invoiceNo: "BL-PINV-20261021-0001",
    issuedAt: new Date("2026-10-21T03:00:00.000Z"),
    periodStart: new Date("2026-10-01T00:00:00.000Z"),
    periodEnd: new Date("2026-10-20T00:00:00.000Z"),
    dueAt: new Date("2026-11-04T03:00:00.000Z"),
    notes: "Transfer sebelum jatuh tempo.",
    createdByName: "Sari",
    business: BUSINESS_SNAPSHOT,
    partner: PARTNER_SNAPSHOT,
    totals,
    orders,
  });
}

describe("buildPartnerInvoiceSnapshot", () => {
  it("membekukan identitas bisnis, partner, nominal, dan baris pesanan", () => {
    const snapshot = buildSnapshot();

    expect(snapshot.version).toBe(1);
    expect(snapshot.invoiceNo).toBe("BL-PINV-20261021-0001");
    expect(snapshot.issuedAt).toBe("2026-10-21T03:00:00.000Z");
    expect(snapshot.periodStart).toBe("2026-10-01T00:00:00.000Z");
    expect(snapshot.periodEnd).toBe("2026-10-20T00:00:00.000Z");
    expect(snapshot.dueAt).toBe("2026-11-04T03:00:00.000Z");
    expect(snapshot.notes).toBe("Transfer sebelum jatuh tempo.");
    expect(snapshot.createdByName).toBe("Sari");
    expect(snapshot.business).toEqual(BUSINESS_SNAPSHOT);
    expect(snapshot.partner).toEqual(PARTNER_SNAPSHOT);
    expect(snapshot.totals).toEqual({
      subtotal: 750_000,
      discount: 50_000,
      total: 700_000,
      discountType: null,
      discountValue: 50_000,
    });
    expect(snapshot.orders).toHaveLength(1);
    expect(snapshot.orders[0]).toEqual({ ...SNAPSHOT_ORDER, serviceCategoryName: null });
  });

  it("menyimpan jenis dan nilai mentah diskon persen pada snapshot", () => {
    const snapshot = buildSnapshot([SNAPSHOT_ORDER], {
      subtotal: 750_000,
      discount: 75_000,
      total: 675_000,
      discountType: "PERCENT",
      discountValue: 10,
    });

    expect(snapshot.totals.discountType).toBe("PERCENT");
    expect(snapshot.totals.discountValue).toBe(10);
    expect(snapshot.totals.discount).toBe(75_000);
  });

  it("menyalin detail item (harga satuan, berat, treatment) ke snapshot", () => {
    const snapshot = buildSnapshot();
    expect(snapshot.orders[0].items[0]).toMatchObject({
      unitPrice: 25_000,
      weightKg: 12,
      treatments: [{ name: "Pewangi", quantity: 1, price: 5_000, total: 5_000 }],
    });
  });

  it("menyalin baris pesanan sehingga perubahan sumber tidak mengubah snapshot", () => {
    const orders = [{ ...SNAPSHOT_ORDER, items: [...SNAPSHOT_ORDER.items] }];
    const snapshot = buildSnapshot(orders);

    orders[0].total = 1;
    orders[0].items.push({ serviceName: "Setrika", quantity: 1, serviceUnit: "pcs", lineTotal: 10_000 });

    expect(snapshot.orders[0].total).toBe(350_000);
    expect(snapshot.orders[0].items).toHaveLength(1);
  });

  it("mendukung invoice tanpa pesanan (mis. periode kosong yang sudah dibatalkan)", () => {
    const snapshot = buildSnapshot([]);
    expect(snapshot.orders).toEqual([]);
    expect(snapshot.totals.total).toBe(700_000);
  });
});

describe("parsePartnerInvoiceSnapshot", () => {
  it("membaca kembali snapshot hasil build tanpa kehilangan data", () => {
    const snapshot = buildSnapshot();
    expect(parsePartnerInvoiceSnapshot(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it("mengembalikan null untuk data kosong atau rusak", () => {
    expect(parsePartnerInvoiceSnapshot(null)).toBeNull();
    expect(parsePartnerInvoiceSnapshot(undefined)).toBeNull();
    expect(parsePartnerInvoiceSnapshot("")).toBeNull();
    expect(parsePartnerInvoiceSnapshot("{bukan json")).toBeNull();
    expect(parsePartnerInvoiceSnapshot("{}")).toBeNull();
    expect(parsePartnerInvoiceSnapshot(JSON.stringify({ business: {}, partner: {} }))).toBeNull();
    expect(
      parsePartnerInvoiceSnapshot(JSON.stringify({ business: {}, partner: {}, totals: {}, orders: "x" })),
    ).toBeNull();
  });

  it("melengkapi field opsional pada snapshot lama", () => {
    const raw = JSON.stringify({
      invoiceNo: "BL-PINV-20260101-0001",
      issuedAt: "2026-01-01T00:00:00.000Z",
      periodStart: "2025-12-01T00:00:00.000Z",
      periodEnd: "2025-12-31T00:00:00.000Z",
      dueAt: "2026-01-15T00:00:00.000Z",
      createdByName: "Sari",
      business: BUSINESS_SNAPSHOT,
      partner: PARTNER_SNAPSHOT,
      totals: { subtotal: 100_000, discount: 0, total: 100_000 },
      orders: [{ orderId: "order_9", orderNo: "BL-ORD-20251201-0009", receivedAt: "2025-12-01T02:00:00.000Z" }],
    });

    const parsed = parsePartnerInvoiceSnapshot(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe(1);
    expect(parsed?.notes).toBeNull();
    expect(parsed?.orders[0].items).toEqual([]);
    expect(parsed?.orders[0].status).toBe("COMPLETED");
    expect(parsed?.orders[0].paymentStatus).toBe("UNPAID");
  });
});