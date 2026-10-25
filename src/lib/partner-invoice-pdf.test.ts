import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { partnerInvoicePdfFileName, renderPartnerInvoicePdf } from "@/lib/partner-invoice-pdf";
import type { PartnerInvoiceDetail } from "@/lib/partner-invoices";

function makeDetail(overrides: Partial<PartnerInvoiceDetail> = {}): PartnerInvoiceDetail {
  return {
    invoice: {
      id: "pinv_1",
      invoiceNo: "BL-PINV-20261021-0001",
      partnerId: "partner_1",
      periodStart: new Date("2026-10-01T00:00:00.000Z"),
      periodEnd: new Date("2026-10-20T00:00:00.000Z"),
      issuedAt: new Date("2026-10-21T03:00:00.000Z"),
      dueAt: new Date("2026-11-04T03:00:00.000Z"),
      subtotal: 750_000,
      discount: 50_000,
      discountType: null,
      discountValue: 50_000,
      total: 700_000,
      paidAmount: 200_000,
      status: "PARTIAL",
      notes: "Transfer ke rekening BCA sebelum jatuh tempo.",
      createdByName: "Sari",
    },
    partner: {
      id: "partner_1",
      code: "PT-0001",
      name: "Hotel Mawar",
      picName: "Ibu Rina",
      phone: "081200000001",
      email: "finance@hotelmawar.test",
      address: "Jl. Mawar 10, Jakarta",
      paymentTermDays: 14,
      billingCycle: "MONTHLY",
    },
    orders: [
      {
        id: "order_1",
        orderNo: "BL-ORD-20261001-0001",
        receivedAt: new Date("2026-10-01T02:00:00.000Z"),
        status: "COMPLETED",
        paymentStatus: "PARTIAL",
        total: 400_000,
        paidAmount: 100_000,
        dueAmount: 300_000,
        amount: 350_000,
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
          { serviceName: "Setrika", quantity: 4, serviceUnit: "pcs", lineTotal: 100_000 },
        ],
      },
      {
        id: "order_2",
        orderNo: "BL-ORD-20261005-0002",
        receivedAt: new Date("2026-10-05T02:00:00.000Z"),
        status: "COMPLETED",
        paymentStatus: "UNPAID",
        total: 350_000,
        paidAmount: 0,
        dueAmount: 350_000,
        amount: 350_000,
        items: [{ serviceName: "Bed Cover", quantity: 2, serviceUnit: "pcs", lineTotal: 350_000 }],
      },
    ],
    payments: [
      {
        id: "payment_1",
        receiptNo: "BL-PAY-20261021-0001",
        paidAt: new Date("2026-10-21T04:00:00.000Z"),
        method: "TRANSFER",
        amount: 200_000,
        reference: "TRF-101",
        note: null,
        receivedByName: "Sari",
        orderNo: "BL-ORD-20261001-0001",
      },
    ],
    dueAmount: 500_000,
    overdue: false,
    snapshot: null,
    ...overrides,
  };
}

const BUSINESS = {
  name: "Buna Laundry",
  address: "Jl. Kenanga 5, Jakarta",
  phone: "021-5551234",
  email: "halo@bunalaundry.id",
  accentColor: "#1d68d8",
  paymentInfo: "BCA 1234567890 a/n Buna Laundry",
  terms: "Barang disimpan maksimal 30 hari.",
  footer: "Terima kasih telah menggunakan Buna Laundry.",
  logoUrl: "",
  showLogo: false,
};

describe("partnerInvoicePdfFileName", () => {
  it("membersihkan karakter yang tidak valid untuk nama file", () => {
    expect(partnerInvoicePdfFileName("BL/PINV 2026#1")).toBe("BL-PINV-2026-1.pdf");
  });

  it("memakai nama cadangan bila nomor kosong", () => {
    expect(partnerInvoicePdfFileName("///")).toBe("invoice-partner.pdf");
  });
});

describe("renderPartnerInvoicePdf", () => {
  it("menghasilkan berkas PDF yang valid dengan metadata invoice", async () => {
    const bytes = await renderPartnerInvoicePdf({
      detail: makeDetail(),
      business: BUSINESS,
      statusLabel: "Dibayar Sebagian",
    });
    expect(bytes.byteLength).toBeGreaterThan(1_000);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");

    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe("Invoice Partner BL-PINV-20261021-0001");
  });

  it("memakai beberapa halaman bila pesanan sangat banyak", async () => {
    const orders = Array.from({ length: 70 }, (_, index) => ({
      id: `order_${index}`,
      orderNo: `BL-ORD-20261001-${String(index + 1).padStart(4, "0")}`,
      receivedAt: new Date("2026-10-01T02:00:00.000Z"),
      status: "COMPLETED",
      paymentStatus: "UNPAID",
      total: 150_000,
      paidAmount: 0,
      dueAmount: 150_000,
      amount: 150_000,
      items: [
        { serviceName: "Cuci Kering Setrika Lipat", quantity: 5, serviceUnit: "kg", lineTotal: 150_000 },
        { serviceName: "Bed Cover", quantity: 1, serviceUnit: "pcs", lineTotal: 50_000 },
        { serviceName: "Sepatu", quantity: 1, serviceUnit: "pcs", lineTotal: 45_000 },
      ],
    }));

    const bytes = await renderPartnerInvoicePdf({
      detail: makeDetail({ orders }),
      business: BUSINESS,
      statusLabel: "Belum Dibayar",
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });

  it("mencetak diskon persen dan baris item bertreatment", async () => {
    const base = makeDetail();
    const detail = makeDetail({
      invoice: {
        ...base.invoice,
        discountType: "PERCENT",
        discountValue: 10,
        discount: 75_000,
        total: 675_000,
      },
    });

    const bytes = await renderPartnerInvoicePdf({
      detail,
      business: BUSINESS,
      statusLabel: "Dibayar Sebagian",
    });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });

  it("tetap berjalan saat data opsional kosong", async () => {
    const base = makeDetail();
    const detail = makeDetail({
      invoice: {
        ...base.invoice,
        notes: null,
        discount: 0,
        discountType: null,
        discountValue: 0,
        paidAmount: 0,
        status: "UNPAID",
      },
      partner: { ...base.partner, picName: null, phone: null, email: null, address: null },
      payments: [],
      dueAmount: 700_000,
    });

    const bytes = await renderPartnerInvoicePdf({
      detail,
      business: { ...BUSINESS, address: "", phone: "", email: "", paymentInfo: "", terms: "", footer: "" },
      statusLabel: "Belum Dibayar",
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });

  it("menormalkan nama partner dan catatan di luar Latin-1", async () => {
    const base = makeDetail();
    const detail = makeDetail({
      partner: { ...base.partner, name: "Hotel 🧺 Mawar — Cabang “Utama”" },
      invoice: { ...base.invoice, notes: "Mohon transfer tepat waktu… 🧺" },
    });
    const bytes = await renderPartnerInvoicePdf({ detail, business: BUSINESS, statusLabel: "Dibayar Sebagian" });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });
});

