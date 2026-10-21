import type { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { dateStamp, nextCode, nextDocNumber, nextSequence, type DocKind } from "@/lib/numbering";

/**
 * `Counter` palsu di memori: meniru `tx.counter.upsert` sehingga logika
 * penomoran (key per periode, prefix, padding) bisa diuji tanpa database.
 */
type UpsertArgs = {
  where: { key: string };
  create: { key: string; value: number };
  update: { value: { increment: number } };
};

function fakeTx(initial: Record<string, number> = {}) {
  const counters = new Map<string, number>(Object.entries(initial));
  const upsert = async ({ where, create, update }: UpsertArgs) => {
    const current = counters.get(where.key);
    const value = current === undefined ? create.value : current + update.value.increment;
    counters.set(where.key, value);
    return { key: where.key, value };
  };
  return {
    counters,
    tx: { counter: { upsert } } as unknown as Prisma.TransactionClient,
  };
}

const OCT_21 = new Date("2026-10-21T03:00:00.000Z"); // 10.00 WIB
const OCT_22 = new Date("2026-10-22T03:00:00.000Z");

describe("dateStamp", () => {
  it("memakai tanggal WIB, bukan UTC", () => {
    expect(dateStamp(OCT_21)).toBe("20261021");
    // 20 Okt 17:30 UTC = 21 Okt 00:30 WIB
    expect(dateStamp(new Date("2026-10-20T17:30:00.000Z"))).toBe("20261021");
    // 20 Okt 16:59 UTC = 20 Okt 23:59 WIB
    expect(dateStamp(new Date("2026-10-20T16:59:00.000Z"))).toBe("20261020");
  });

  it("memakai tanggal berjalan bila tidak diberi argumen", () => {
    expect(dateStamp()).toMatch(/^\d{8}$/);
  });
});

describe("nextSequence", () => {
  it("menaikkan counter per key secara berurutan", async () => {
    const { tx } = fakeTx();
    expect(await nextSequence(tx, "order:20261021")).toBe(1);
    expect(await nextSequence(tx, "order:20261021")).toBe(2);
    expect(await nextSequence(tx, "order:20261021")).toBe(3);
  });

  it("melanjutkan dari nilai yang sudah ada di database", async () => {
    const { tx } = fakeTx({ "order:20261021": 41 });
    expect(await nextSequence(tx, "order:20261021")).toBe(42);
  });

  it("memisahkan counter antar key", async () => {
    const { tx, counters } = fakeTx();
    await nextSequence(tx, "order:20261021");
    await nextSequence(tx, "invoice:20261021");
    await nextSequence(tx, "invoice:20261021");
    expect(counters.get("order:20261021")).toBe(1);
    expect(counters.get("invoice:20261021")).toBe(2);
  });
});

describe("nextDocNumber", () => {
  it("memformat nomor dokumen dengan prefix bawaan dan padding empat digit", async () => {
    const { tx } = fakeTx();
    expect(await nextDocNumber(tx, "invoice", { date: OCT_21 })).toBe("BL-INV-20261021-0001");
    expect(await nextDocNumber(tx, "invoice", { date: OCT_21 })).toBe("BL-INV-20261021-0002");
  });

  it("memakai prefix dari pengaturan bila tersedia", async () => {
    const { tx } = fakeTx();
    expect(
      await nextDocNumber(tx, "invoice", { date: OCT_21, prefixes: { invoice: "BUNALAUNDRY" } }),
    ).toBe("BUNALAUNDRY-20261021-0001");
  });

  it("memakai prefix bawaan untuk setiap jenis dokumen", async () => {
    const kinds: DocKind[] = ["order", "invoice", "payment", "intake", "dispatch", "partnerInvoice"];
    const { tx } = fakeTx();
    const numbers = await Promise.all(kinds.map((kind) => nextDocNumber(tx, kind, { date: OCT_21 })));
    expect(numbers).toEqual([
      "BL-ORD-20261021-0001",
      "BL-INV-20261021-0001",
      "BL-PAY-20261021-0001",
      "BL-IN-20261021-0001",
      "BL-OUT-20261021-0001",
      "BL-PINV-20261021-0001",
    ]);
  });

  it("mengulang dari 0001 pada hari berikutnya", async () => {
    const { tx } = fakeTx();
    expect(await nextDocNumber(tx, "order", { date: OCT_21 })).toBe("BL-ORD-20261021-0001");
    expect(await nextDocNumber(tx, "order", { date: OCT_21 })).toBe("BL-ORD-20261021-0002");
    expect(await nextDocNumber(tx, "order", { date: OCT_22 })).toBe("BL-ORD-20261022-0001");
  });

  it("mendukung padding khusus dan nomor di atas 9999", async () => {
    const { tx } = fakeTx({ "order:20261021": 9999 });
    expect(await nextDocNumber(tx, "order", { date: OCT_21, pad: 6 })).toBe("BL-ORD-20261021-010000");
    expect(await nextDocNumber(tx, "order", { date: OCT_21 })).toBe("BL-ORD-20261021-10001");
  });

  it("memakai tanggal berjalan bila tidak diberi tanggal", async () => {
    const { tx } = fakeTx();
    const number = await nextDocNumber(tx, "order");
    expect(number).toMatch(/^BL-ORD-\d{8}-0001$/);
  });
});

describe("nextCode", () => {
  it("membuat kode master data berurutan tanpa tanggal", async () => {
    const { tx } = fakeTx();
    expect(await nextCode(tx, "customer")).toBe("CUS-0001");
    expect(await nextCode(tx, "customer")).toBe("CUS-0002");
    expect(await nextCode(tx, "partner")).toBe("PTR-0001");
  });

  it("memakai prefix khusus dan tidak berbagi counter dengan dokumen", async () => {
    const { tx, counters } = fakeTx();
    expect(await nextCode(tx, "customer", { customer: "PLG" })).toBe("PLG-0001");
    await nextDocNumber(tx, "order", { date: OCT_21 });
    expect(counters.has("customer:code")).toBe(true);
    expect(counters.get("order:20261021")).toBe(1);
  });
});
