import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { intakePdfFileName, renderIntakePdf } from "@/lib/intake-pdf";
import type { IntakeBatchDetail } from "@/lib/partner-ops";

function makeItem(index: number): IntakeBatchDetail["batch"]["items"][number] {
  return {
    id: `item_${index}`,
    categoryId: null, orderId: null, legacyReserved: false,
    itemName: index % 2 === 0 ? "Cuci Kering" : "Selimut",
    quantity: index + 1,
    unit: index % 2 === 0 ? "kg" : "pcs",
    weightKg: index % 2 === 0 ? index + 1 : null,
    condition: index % 3 === 0 ? "Baik" : null,
    note: index % 4 === 0 ? "Warna putih" : null,
  };
}

function makeDetail(overrides: Partial<IntakeBatchDetail> = {}): IntakeBatchDetail {
  return {
    batch: {
      id: "intake_1",
      receiptNo: "BL-IN-20261021-0001",
      partnerId: "partner_1",
      receivedAt: new Date("2026-10-21T03:00:00.000Z"),
      referenceNo: "BON-001",
      notes: "Barang diterima dalam keadaan baik.",
      status: "RECEIVED",
      receivedById: "user_1",
      createdAt: new Date("2026-10-21T03:00:00.000Z"),
      dispatches: [],
      adjustments: [],
      partner: {
        id: "partner_1",
        name: "Hotel Mawar",
        code: "PT-0001",
        phone: "081200000001",
        picName: "Ibu Rina",
        paymentTermDays: 14,
      },
      receivedBy: { id: "user_1", name: "Sari" },
      items: [makeItem(0), makeItem(1), makeItem(2)],
    },
    lines: [],
    dispatches: [],
    adjustments: [],
    orders: [],
    ...overrides,
  };
}

const BUSINESS = {
  name: "Buna Laundry",
  address: "Jl. Kenanga 5, Jakarta",
  phone: "021-5551234",
  email: "halo@bunalaundry.id",
  accentColor: "#1d68d8",
  footer: "Terima kasih telah menggunakan Buna Laundry.",
  logoUrl: "",
  showLogo: false,
};

describe("intakePdfFileName", () => {
  it("membersihkan karakter yang tidak valid untuk nama file", () => {
    expect(intakePdfFileName("BL/IN 2026#1")).toBe("BL-IN-2026-1.pdf");
  });

  it("memakai nama cadangan bila nomor kosong", () => {
    expect(intakePdfFileName("///")).toBe("intake-partner.pdf");
  });
});

describe("renderIntakePdf", () => {
  it("menghasilkan berkas PDF yang valid dengan metadata intake", async () => {
    const bytes = await renderIntakePdf({
      detail: makeDetail(),
      business: BUSINESS,
      statusLabel: "Diterima",
    });
    expect(bytes.byteLength).toBeGreaterThan(1_000);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");

    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe("Intake BL-IN-20261021-0001");
  });

  it("memakai beberapa halaman bila item sangat banyak", async () => {
    const detail = makeDetail({
      batch: {
        ...makeDetail().batch,
        items: Array.from({ length: 80 }, (_, index) => makeItem(index)),
      },
    });

    const bytes = await renderIntakePdf({ detail, business: BUSINESS, statusLabel: "Diterima" });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });

  it("tetap berjalan saat data opsional kosong", async () => {
    const base = makeDetail();
    const detail = makeDetail({
      batch: {
        ...base.batch,
        referenceNo: null,
        notes: null,
        partner: { ...base.batch.partner, picName: null, phone: null },
        items: [
          {
            id: "item_1",
            categoryId: null, orderId: null, legacyReserved: false,
            itemName: "Bed Cover",
            quantity: 2,
            unit: "pcs",
            weightKg: null,
            condition: null,
            note: null,
          },
        ],
      },
    });

    const bytes = await renderIntakePdf({
      detail,
      business: { ...BUSINESS, address: "", phone: "", email: "", footer: "" },
      statusLabel: "Diterima",
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });

  it("menormalkan nama partner dan catatan di luar Latin-1", async () => {
    const base = makeDetail();
    const detail = makeDetail({
      batch: {
        ...base.batch,
        partner: { ...base.batch.partner, name: "Hotel 🧺 Mawar — Cabang “Utama”" },
        notes: "Segera proses… 🧺",
      },
    });
    const bytes = await renderIntakePdf({ detail, business: BUSINESS, statusLabel: "Diterima" });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });
});