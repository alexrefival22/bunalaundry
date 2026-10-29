import { describe, expect, it } from "vitest";
import {
  buildInvoiceSnapshot,
  parseInvoiceSnapshot,
  type InvoiceOrder,
  type InvoiceSnapshot,
} from "@/lib/invoices";
import { DEFAULT_TEMPLATES, type AppSettings } from "@/lib/settings";

const SETTINGS: AppSettings = {
  businessName: "Buna Laundry",
  tagline: "Bersih, Wangi, Tepat Waktu",
  phone: "021-5551234",
  whatsapp: "081200000000",
  email: "halo@bunalaundry.id",
  address: "Jl. Mawar 1, Jakarta",
  logoUrl: "/uploads/logo.png",
  heroImage: "",
  timezone: "Asia/Jakarta",
  currency: "IDR",
  orderPrefix: "BL-ORD",
  invoicePrefix: "BL-INV",
  taxRate: 0,
  pickupFee: 0,
  deliveryFee: 5_000,
  maxDiscountPercent: 20,
  ownerApprovalDiscountPercent: 50,
  plan: "BUSINESS",
  invoiceAccent: "#123456",
  invoiceFooter: "Terima kasih",
  invoiceTerms: "Barang disimpan maksimal 7 hari.",
  paymentInfo: "BCA 1234567890 a/n Buna Laundry",
  invoiceBrandingEnabled: true,
  invoiceShowPartnerIdentity: true,
  invoiceLogoEnabled: true,
  whatsappEnabled: true,
  whatsappSimulate: true,
  whatsappSender: "081200000000",
  whatsappProvider: "meta",
  whatsappFonnteToken: "",
  whatsappWablasToken: "",
  whatsappWablasUrl: "",
  notifyOnStatusChange: true,
  templates: DEFAULT_TEMPLATES,
  qrisEnabled: false,
  qrisImage: "",
  qrisMerchantName: "",
  qrisInstructions: "",
  qrisWhatsappNumber: "",
};

function makeOrder(overrides: Record<string, unknown> = {}): InvoiceOrder {
  return {
    orderNo: "BL-ORD-20261021-0001",
    type: "RETAIL",
    receivedAt: new Date("2026-10-21T02:00:00.000Z"),
    estimatedDoneAt: new Date("2026-10-22T10:00:00.000Z"),
    completedAt: null,
    notes: "Tanpa pewangi",
    createdBy: { name: "Sari" },
    customer: {
      name: "Budi",
      phone: "081211112222",
      email: "budi@mail.test",
      address: "Jl. Kenanga 2",
      code: "CUS-0001",
    },
    partner: null,
    items: [
      {
        serviceName: "Cuci Kering",
        serviceUnit: "kg",
        quantity: 3.5,
        unitPrice: 7_000,
        discount: 0,
        lineTotal: 24_500,
        note: null,
        treatments: [{ name: "Setrika", quantity: 1, total: 5_000 }],
      },
    ],
    subtotal: 24_500,
    itemDiscount: 0,
    discountType: null,
    discountValue: 0,
    discountAmount: 0,
    discountReason: null,
    pickupFee: 0,
    deliveryFee: 5_000,
    additionalFee: 0,
    taxRate: 0,
    taxAmount: 0,
    total: 29_500,
    payments: [
      {
        receiptNo: "BL-PAY-20261021-0001",
        paidAt: new Date("2026-10-21T05:00:00.000Z"),
        method: "CASH",
        type: "PAYMENT",
        amount: 29_500,
        reference: null,
        receivedBy: { name: "Sari" },
      },
    ],
    ...overrides,
  } as unknown as InvoiceOrder;
}

const ISSUED_AT = new Date("2026-10-21T06:00:00.000Z");

function build(overrides: Record<string, unknown> = {}, settings: AppSettings = SETTINGS): InvoiceSnapshot {
  return buildInvoiceSnapshot({
    invoiceNo: "BL-INV-20261021-0001",
    issuedAt: ISSUED_AT,
    order: makeOrder(overrides),
    settings,
  });
}

describe("buildInvoiceSnapshot", () => {
  it("membekukan identitas dokumen dan bisnis", () => {
    const snapshot = build();
    expect(snapshot.version).toBe(1);
    expect(snapshot.invoiceNo).toBe("BL-INV-20261021-0001");
    expect(snapshot.issuedAt).toBe(ISSUED_AT.toISOString());
    expect(snapshot.business).toMatchObject({
      name: "Buna Laundry",
      tagline: "Bersih, Wangi, Tepat Waktu",
      phone: "021-5551234",
      email: "halo@bunalaundry.id",
      address: "Jl. Mawar 1, Jakarta",
      logoUrl: "/uploads/logo.png",
      showLogo: true,
      accentColor: "#123456",
      footer: "Terima kasih",
      terms: "Barang disimpan maksimal 7 hari.",
      paymentInfo: "BCA 1234567890 a/n Buna Laundry",
    });
  });

  it("menyembunyikan logo bila branding dimatikan atau logo kosong", () => {
    expect(build({}, { ...SETTINGS, invoiceLogoEnabled: false }).business.showLogo).toBe(false);
    expect(build({}, { ...SETTINGS, logoUrl: "" }).business.showLogo).toBe(false);
  });

  it("memakai warna aksen bawaan bila pengaturan kosong", () => {
    expect(build({}, { ...SETTINGS, invoiceAccent: "" }).business.accentColor).toBe("#1d68d8");
  });

  it("menyalin identitas pelanggan retail", () => {
    expect(build().customer).toEqual({
      name: "Budi",
      phone: "081211112222",
      email: "budi@mail.test",
      address: "Jl. Kenanga 2",
      code: "CUS-0001",
      partnerName: null,
    });
  });

  it("memakai identitas partner bila pesanan tidak punya pelanggan", () => {
    const snapshot = build({
      type: "PARTNER",
      customer: null,
      partner: {
        name: "Hotel Melati",
        phone: "021-777",
        email: "fo@melati.test",
        address: "Jl. Melati 9",
        code: "PTR-0001",
      },
    });
    expect(snapshot.customer).toEqual({
      name: "Hotel Melati",
      phone: "021-777",
      email: "fo@melati.test",
      address: "Jl. Melati 9",
      code: "PTR-0001",
      partnerName: "Hotel Melati",
    });
  });

  it("memakai nama generik bila pelanggan dan partner tidak ada", () => {
    const snapshot = build({ customer: null, partner: null });
    expect(snapshot.customer.name).toBe("Pelanggan");
    expect(snapshot.customer.partnerName).toBeNull();
  });

  it("membekukan item, perlakuan, dan total", () => {
    const snapshot = build();
    expect(snapshot.items).toEqual([
      {
        name: "Cuci Kering",
        unit: "kg",
        quantity: 3.5,
        unitPrice: 7_000,
        discount: 0,
        lineTotal: 24_500,
        note: null,
        treatments: [{ name: "Setrika", quantity: 1, total: 5_000 }],
      },
    ]);
    expect(snapshot.totals.total).toBe(29_500);
    expect(snapshot.totals.deliveryFee).toBe(5_000);
  });

  it("membekukan pembayaran beserta penerimanya", () => {
    expect(build().payments).toEqual([
      {
        receiptNo: "BL-PAY-20261021-0001",
        paidAt: "2026-10-21T05:00:00.000Z",
        method: "CASH",
        type: "PAYMENT",
        amount: 29_500,
        reference: null,
        receivedBy: "Sari",
      },
    ]);
  });

  it("total snapshot konsisten dengan komponennya", () => {
    const { totals } = build();
    const expected =
      totals.subtotal -
      totals.itemDiscount -
      totals.discountAmount +
      totals.pickupFee +
      totals.deliveryFee +
      totals.additionalFee +
      totals.taxAmount;
    expect(totals.total).toBe(expected);
  });
});

describe("parseInvoiceSnapshot", () => {
  it("mengembalikan snapshot yang dibangun apa adanya (round-trip)", () => {
    const snapshot = build();
    expect(parseInvoiceSnapshot(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it.each([
    ["JSON rusak", '{"version":1,'],
    ["string biasa", "bukan json"],
    ["literal undefined", "undefined"],
    ["null", "null"],
    ["array", "[]"],
    ["angka", "42"],
    ["string JSON", '"teks"'],
  ])("tidak melempar error untuk %s", (_label, raw) => {
    expect(parseInvoiceSnapshot(raw)).toBeNull();
  });

  it.each(["items", "totals", "business"])("menolak snapshot lama yang tidak punya %s", (field) => {
    const snapshot = build() as unknown as Record<string, unknown>;
    delete snapshot[field];
    expect(parseInvoiceSnapshot(JSON.stringify(snapshot))).toBeNull();
  });

  it("menambahkan daftar pembayaran kosong untuk snapshot versi lama", () => {
    const snapshot = build() as unknown as Record<string, unknown>;
    delete snapshot.payments;
    const parsed = parseInvoiceSnapshot(JSON.stringify(snapshot));
    expect(parsed?.payments).toEqual([]);
    expect(parsed?.totals.total).toBe(29_500);
  });

  it("menambahkan daftar perlakuan kosong bila item lama tidak menyimpannya", () => {
    const snapshot = build();
    const legacy = {
      ...snapshot,
      items: snapshot.items.map(({ treatments: _treatments, ...item }) => item),
    };
    const parsed = parseInvoiceSnapshot(JSON.stringify(legacy));
    expect(parsed?.items).toHaveLength(1);
    expect(parsed?.items[0].treatments).toEqual([]);
    expect(parsed?.items[0].name).toBe("Cuci Kering");
  });

  it("mempertahankan angka dan tanggal agar dokumen tidak berubah", () => {
    const parsed = parseInvoiceSnapshot(JSON.stringify(build()));
    expect(parsed?.totals.subtotal).toBe(24_500);
    expect(parsed?.payments[0].paidAt).toBe("2026-10-21T05:00:00.000Z");
    expect(parsed?.order.receivedAt).toBe("2026-10-21T02:00:00.000Z");
  });
});

