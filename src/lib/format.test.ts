import { describe, expect, it } from "vitest";
import {
  addDaysToKey,
  clamp,
  formatQty,
  fromWibInput,
  percent,
  toWibInput,
  wibDateKey,
  wibDayRange,
  wibMonthKey,
  wibMonthRange,
  wibWeekStartKey,
  wibYearKey,
} from "./format";

describe("kunci tanggal WIB", () => {
  it("menggeser UTC ke kalender WIB (UTC+7)", () => {
    expect(wibDateKey(new Date("2026-10-20T17:30:00Z"))).toBe("2026-10-21");
    expect(wibDateKey(new Date("2026-10-20T16:59:00Z"))).toBe("2026-10-20");
    expect(wibMonthKey(new Date("2026-10-31T18:00:00Z"))).toBe("2026-11");
    expect(wibYearKey(new Date("2026-12-31T17:30:00Z"))).toBe("2027");
  });

  it("menambahkan hari melewati batas bulan", () => {
    expect(addDaysToKey("2026-10-31", 1)).toBe("2026-11-01");
    expect(addDaysToKey("2026-01-01", -1)).toBe("2025-12-31");
  });

  it("menentukan awal minggu (Senin)", () => {
    // 21 Okt 2026 adalah hari Rabu.
    expect(wibWeekStartKey(new Date("2026-10-21T03:00:00Z"))).toBe("2026-10-19");
  });
});

describe("rentang periode", () => {
  it("membuat rentang satu hari penuh", () => {
    const { start, end } = wibDayRange("2026-10-21");
    expect(start.toISOString()).toBe("2026-10-20T17:00:00.000Z");
    expect(end.toISOString()).toBe("2026-10-21T17:00:00.000Z");
  });

  it("membuat rentang bulan dan menangani pergantian tahun", () => {
    const december = wibMonthRange("2026-12");
    expect(december.start.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(december.end.toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });
});

describe("konversi input datetime-local", () => {
  it("membaca input sebagai WIB", () => {
    expect(fromWibInput("2026-10-21T10:30")?.toISOString()).toBe("2026-10-21T03:30:00.000Z");
    expect(fromWibInput("")).toBeNull();
    expect(fromWibInput("bukan-tanggal")).toBeNull();
  });

  it("menulis Date sebagai WIB untuk input", () => {
    expect(toWibInput(new Date("2026-10-21T03:30:00Z"))).toBe("2026-10-21T10:30");
    expect(toWibInput(null)).toBe("");
  });
});

describe("helper angka", () => {
  it("menghitung persentase tanpa pembagian nol", () => {
    expect(percent(25, 200)).toBe(12.5);
    expect(percent(1, 0)).toBe(0);
  });

  it("menjepit nilai pada rentang", () => {
    expect(clamp(150, 0, 100)).toBe(100);
    expect(clamp(-5, 0, 100)).toBe(0);
  });

  it("memformat kuantitas tanpa nol di belakang", () => {
    expect(formatQty(3)).toBe("3");
    expect(formatQty(2.5)).toBe("2.5");
    expect(formatQty(2.0)).toBe("2");
  });
});
