import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { invoicePdfFileName, pdfSafeText, renderInvoicePdf } from "@/lib/invoice-pdf";
import type { InvoiceSnapshot } from "@/lib/invoices";

function makeSnapshot(overrides: Partial<InvoiceSnapshot> = {}): InvoiceSnapshot {
  return {
    version: 1,
    invoiceNo: "BL-INV-20261021-0001",
    issuedAt: "2026-10-21T06:00:00.000Z",
    business: {
      name: "Buna Laundry",
      tagline: "Bersih, Wangi, Tepat Waktu",
      phone: "021-5551234",
      whatsapp: "081200000000",
      email: "halo@bunalaundry.id",
      address: "Jl. Mawar 1, Jakarta",
      logoUrl: "",
      showLogo: false,
      accentColor: "#1d68d8",
      footer: "Terima kasih telah menggunakan Buna Laundry.",
      terms: "Barang disimpan maksimal 7 hari.",
      paymentInfo: "BCA 1234567890 a/n Buna Laundry",
    },
    customer: {
      name: "Budi Santoso",
      phone: "081211112222",
      email: "budi@mail.test",
      address: "Jl. Kenanga 2, Jakarta",
      code: "CUS-0001",
      partnerName: null,
    },
    order: {
      orderNo: "BL-ORD-20261021-0001",
      type: "RETAIL",
      receivedAt: "2026-10-21T02:00:00.000Z",
      estimatedDoneAt: "2026-10-22T10:00:00.000Z",
      completedAt: null,
      notes: "Tanpa pewangi",
      cashier: "Sari",
    },
    items: [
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
    ],
    totals: {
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
    },
    payments: [
      {
        receiptNo: "BL-PAY-20261021-0001",
        paidAt: "2026-10-21T05:00:00.000Z",
        method: "CASH",
        type: "PAYMENT",
        amount: 29_500,
        reference: null,
        receivedBy: "Sari",
      },
    ],
    ...overrides,
  };
}

const LIVE = { paid: 29_500, due: 0, paymentStatus: "PAID" };

describe("pdfSafeText", () => {
  it("menormalkan tanda baca tipografis agar aman di font WinAnsi", () => {
    expect(pdfSafeText("“Cuci” – 3,5 kg…")).toBe('"Cuci" - 3,5 kg...');
  });

  it("membuang karakter di luar Latin-1 dan merapikan spasi", () => {
    expect(pdfSafeText("Buna 🧺 Laundry\u00a0")).toBe("Buna  Laundry");
  });

  it("mengembalikan string kosong untuk nilai kosong", () => {
    expect(pdfSafeText(null)).toBe("");
    expect(pdfSafeText(undefined)).toBe("");
  });
});

describe("invoicePdfFileName", () => {
  it("membersihkan karakter yang tidak valid untuk nama file", () => {
    expect(invoicePdfFileName("BL/INV 2026#1")).toBe("BL-INV-2026-1.pdf");
  });

  it("memakai nama cadangan bila nomor kosong", () => {
    expect(invoicePdfFileName("///")).toBe("invoice.pdf");
  });
});

describe("renderInvoicePdf", () => {
  it("menghasilkan berkas PDF yang valid", async () => {
    const bytes = await renderInvoicePdf({ snapshot: makeSnapshot(), live: LIVE });
    expect(bytes.byteLength).toBeGreaterThan(1_000);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");

    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe("Invoice BL-INV-20261021-0001");
  });

  it("memakai beberapa halaman bila item sangat banyak", async () => {
    const items = Array.from({ length: 60 }, (_, index) => ({
      name: `Layanan laundry panjang nomor ${index + 1} dengan nama yang sengaja dibuat panjang`,
      unit: "pcs",
      quantity: 1,
      unitPrice: 5_000,
      discount: 0,
      lineTotal: 5_000,
      note: "Catatan item",
      treatments: [{ name: "Setrika", quantity: 1, total: 2_000 }],
    }));
    const bytes = await renderInvoicePdf({
      snapshot: makeSnapshot({ items }),
      live: { paid: 0, due: 300_000, paymentStatus: "UNPAID" },
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });

  it("tetap berjalan saat data opsional kosong", async () => {
    const snapshot = makeSnapshot({
      items: [],
      payments: [],
      business: {
        ...makeSnapshot().business,
        tagline: "",
        address: "",
        phone: "",
        email: "",
        footer: "",
        terms: "",
        paymentInfo: "",
      },
      customer: {
        name: "Pelanggan",
        phone: null,
        email: null,
        address: null,
        code: null,
        partnerName: null,
      },
      order: { ...makeSnapshot().order, notes: null, estimatedDoneAt: null, cashier: "" },
    });
    const bytes = await renderInvoicePdf({
      snapshot,
      live: { paid: 0, due: 0, paymentStatus: "UNPAID" },
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });
});
