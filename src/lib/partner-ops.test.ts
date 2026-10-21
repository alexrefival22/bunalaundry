import { describe, expect, it } from "vitest";
import {
  adjustmentKey,
  computeOutstandingLines,
  findOutstandingLine,
  groupLines,
  intakeStatusFor,
  isIntakeStatus,
  lineKey,
  prorateWeight,
  totalQuantity,
} from "@/lib/partner-ops";

describe("lineKey / adjustmentKey", () => {
  it("menyamakan nama dan satuan tanpa peduli huruf besar/kecil dan spasi", () => {
    expect(lineKey({ itemName: " Sprei King ", unit: "pcs" })).toBe(lineKey({ itemName: "sprei king", unit: "PCS" }));
  });

  it("memisahkan baris dengan kategori yang berbeda", () => {
    expect(lineKey({ categoryId: "cat-1", itemName: "Sprei", unit: "PCS" })).not.toBe(
      lineKey({ categoryId: "cat-2", itemName: "Sprei", unit: "PCS" }),
    );
  });

  it("kunci penyesuaian mengabaikan satuan (tabel penyesuaian tidak punya kolom satuan)", () => {
    expect(adjustmentKey({ itemName: "Handuk", categoryId: null })).toBe(
      adjustmentKey({ itemName: " handuk ", categoryId: null }),
    );
  });
});

describe("groupLines", () => {
  it("menjumlahkan baris item yang sama (pengiriman bertahap)", () => {
    const grouped = groupLines([
      { categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 3 },
      { categoryId: null, itemName: "sprei", unit: "pcs", quantity: 2.5 },
    ]);
    expect(grouped.size).toBe(1);
    expect([...grouped.values()][0].quantity).toBe(5.5);
  });

  it("merapikan artefak pembulatan float saat menjumlahkan", () => {
    const grouped = groupLines([
      { categoryId: null, itemName: "Karpet", unit: "METER", quantity: 0.1 },
      { categoryId: null, itemName: "Karpet", unit: "METER", quantity: 0.2 },
    ]);
    expect([...grouped.values()][0].quantity).toBe(0.3);
  });

  it("menjumlahkan berat timbangan baris yang sama", () => {
    const grouped = groupLines([
      { categoryId: null, itemName: "Sprei", unit: "KG", quantity: 2, weightKg: 1.25 },
      { categoryId: null, itemName: "sprei", unit: "kg", quantity: 3, weightKg: 2.5 },
    ]);
    expect([...grouped.values()][0]).toMatchObject({ quantity: 5, weightKg: 3.75 });
  });
});

describe("prorateWeight", () => {
  it("memprorata berat sesuai sisa kuantitas", () => {
    expect(prorateWeight(10, 4, 10)).toBe(4);
    expect(prorateWeight(7.5, 1, 3)).toBe(2.5);
  });

  it("null bila tidak ditimbang atau kuantitas intake nol", () => {
    expect(prorateWeight(null, 5, 10)).toBeNull();
    expect(prorateWeight(undefined, 5, 10)).toBeNull();
    expect(prorateWeight(0, 5, 10)).toBeNull();
    expect(prorateWeight(5, 5, 0)).toBeNull();
  });

  it("membatasi rasio antara 0 dan 1", () => {
    expect(prorateWeight(5, 20, 10)).toBe(5);
    expect(prorateWeight(5, -3, 10)).toBe(0);
  });
});

describe("computeOutstandingLines", () => {
  const intake = [
    { categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 10 },
    { categoryId: null, itemName: "Sarung Bantal", unit: "PCS", quantity: 4 },
  ];

  it("menghitung sisa = intake + penyesuaian - dispatch", () => {
    const lines = computeOutstandingLines({
      intake,
      dispatched: [{ categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 6 }],
    });
    expect(lines.find((line) => line.itemName === "Sprei")?.outstandingQty).toBe(4);
    expect(lines.find((line) => line.itemName === "Sarung Bantal")?.outstandingQty).toBe(4);
  });

  it("menjumlahkan beberapa pengiriman untuk baris yang sama", () => {
    const lines = computeOutstandingLines({
      intake,
      dispatched: [
        { categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 2.5 },
        { categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 3.5 },
      ],
    });
    expect(lines[0].dispatchedQty).toBe(6);
    expect(lines[0].outstandingQty).toBe(4);
  });

  it("menyertakan penyesuaian negatif dan positif pada baris yang cocok", () => {
    const lines = computeOutstandingLines({
      intake,
      dispatched: [{ categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 8 }],
      adjustments: [
        { categoryId: null, itemName: "sprei", quantity: -1 },
        { categoryId: null, itemName: "Sarung Bantal", quantity: 2 },
      ],
    });
    expect(lines.find((line) => line.itemName === "Sprei")).toMatchObject({ adjustedQty: -1, outstandingQty: 1 });
    expect(lines.find((line) => line.itemName === "Sarung Bantal")?.outstandingQty).toBe(6);
  });

  it("tidak pernah menghasilkan sisa negatif walau dispatch melebihi intake", () => {
    const lines = computeOutstandingLines({
      intake,
      dispatched: [{ categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 12 }],
    });
    expect(lines.find((line) => line.itemName === "Sprei")).toMatchObject({ dispatchedQty: 12, outstandingQty: 0 });
  });

  it("mengabaikan penyesuaian tanpa baris intake dan dispatch item asing", () => {
    const lines = computeOutstandingLines({
      intake: [{ categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 1 }],
      dispatched: [{ categoryId: null, itemName: "Bed Cover", unit: "PCS", quantity: 5 }],
      adjustments: [{ categoryId: null, itemName: "Item Tidak Ada", quantity: -3 }],
    });
    expect(lines).toHaveLength(1);
    expect(lines[0].outstandingQty).toBe(1);
  });

  it("membebankan penyesuaian ke baris dengan kuantitas terbesar bila nama sama muncul dua satuan", () => {
    const lines = computeOutstandingLines({
      intake: [
        { categoryId: null, itemName: "Karpet", unit: "PCS", quantity: 2 },
        { categoryId: null, itemName: "Karpet", unit: "METER", quantity: 9 },
      ],
      adjustments: [{ categoryId: null, itemName: "Karpet", quantity: -1 }],
    });
    expect(lines.find((line) => line.unit === "METER")).toMatchObject({ adjustedQty: -1, outstandingQty: 8 });
    expect(lines.find((line) => line.unit === "PCS")?.adjustedQty).toBe(0);
  });

  it("membawa berat intake dan memprorata berat sisa", () => {
    const lines = computeOutstandingLines({
      intake: [{ categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 10, weightKg: 5 }],
      dispatched: [{ categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 4 }],
    });
    expect(lines[0]).toMatchObject({ outstandingQty: 6, weightKg: 3 });
  });

  it("berat sisa null bila intake tidak ditimbang", () => {
    const lines = computeOutstandingLines({
      intake: [{ categoryId: null, itemName: "Sprei", unit: "PCS", quantity: 10 }],
    });
    expect(lines[0].weightKg).toBeNull();
  });
});
describe("findOutstandingLine / totalQuantity", () => {
  it("menemukan baris berdasarkan kategori, nama dan satuan", () => {
    const lines = computeOutstandingLines({
      intake: [{ categoryId: "cat-1", itemName: "Sprei", unit: "PCS", quantity: 3 }],
    });
    expect(findOutstandingLine(lines, { categoryId: "cat-1", itemName: "sprei", unit: "pcs" })).not.toBeNull();
    expect(findOutstandingLine(lines, { categoryId: "cat-1", itemName: "Sprei", unit: "KG" })).toBeNull();
  });

  it("menjumlahkan kuantitas lintas baris dengan pembulatan dua desimal", () => {
    expect(totalQuantity([{ quantity: 3.333 }, { quantity: 3.333 }])).toBe(6.67);
    expect(totalQuantity([])).toBe(0);
  });
});

describe("intakeStatusFor", () => {
  it("tetap RECEIVED bila belum ada pengiriman", () => {
    expect(intakeStatusFor({ current: "RECEIVED", intakeQty: 10, dispatchedQty: 0 })).toBe("RECEIVED");
  });

  it("mempertahankan PROCESSING selama belum ada pengiriman", () => {
    expect(intakeStatusFor({ current: "PROCESSING", intakeQty: 10, dispatchedQty: 0 })).toBe("PROCESSING");
  });

  it("menjadi PARTIALLY_DISPATCHED saat dikirim sebagian", () => {
    expect(intakeStatusFor({ current: "PROCESSING", intakeQty: 10, dispatchedQty: 2.5 })).toBe(
      "PARTIALLY_DISPATCHED",
    );
  });

  it("menjadi DISPATCHED saat seluruh target terkirim", () => {
    expect(intakeStatusFor({ current: "PARTIALLY_DISPATCHED", intakeQty: 10, dispatchedQty: 10 })).toBe("DISPATCHED");
    expect(intakeStatusFor({ current: "PROCESSING", intakeQty: 0, dispatchedQty: 1 })).toBe("DISPATCHED");
  });

  it("kembali ke RECEIVED bila tidak ada pengiriman tersisa pada batch", () => {
    expect(intakeStatusFor({ current: "PARTIALLY_DISPATCHED", intakeQty: 10, dispatchedQty: 0 })).toBe("RECEIVED");
  });

  it("isIntakeStatus hanya menerima status yang dikenal", () => {
    expect(isIntakeStatus("DISPATCHED")).toBe(true);
    expect(isIntakeStatus("UNKNOWN")).toBe(false);
    expect(isIntakeStatus(null)).toBe(false);
    expect(isIntakeStatus(undefined)).toBe(false);
  });
});