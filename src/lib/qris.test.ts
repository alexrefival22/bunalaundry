import { describe, expect, it } from "vitest";
import {
  buildQrisWhatsappHref,
  buildQrisWhatsappMessage,
  evaluateQrisEligibility,
  normalizeWhatsappNumber,
} from "@/lib/qris";

describe("evaluateQrisEligibility", () => {
  it("menandai bisa dibayar untuk order belum lunas dengan QRIS aktif + gambar", () => {
    const result = evaluateQrisEligibility({ enabled: true, hasImage: true, total: 50000, paid: 0 });
    expect(result.payable).toBe(true);
    expect(result.outstanding).toBe(50000);
    expect(result.paymentStatus).toBe("UNPAID");
    expect(result.reason).toBeNull();
  });

  it("mendukung pembayaran sebagian (sisa tagihan)", () => {
    const result = evaluateQrisEligibility({ enabled: true, hasImage: true, total: 100000, paid: 40000 });
    expect(result.payable).toBe(true);
    expect(result.outstanding).toBe(60000);
    expect(result.paymentStatus).toBe("PARTIAL");
  });

  it("menyembunyikan aksi bayar untuk order lunas", () => {
    const result = evaluateQrisEligibility({ enabled: true, hasImage: true, total: 75000, paid: 75000 });
    expect(result.payable).toBe(false);
    expect(result.outstanding).toBe(0);
    expect(result.paymentStatus).toBe("PAID");
    expect(result.reason).toBeNull();
  });

  it("tidak menampilkan aksi saat QRIS dinonaktifkan", () => {
    const result = evaluateQrisEligibility({ enabled: false, hasImage: true, total: 50000, paid: 0 });
    expect(result.payable).toBe(false);
    expect(result.reason).toMatch(/belum diaktifkan/i);
  });

  it("tidak menampilkan aksi saat gambar QRIS belum ada", () => {
    const result = evaluateQrisEligibility({ enabled: true, hasImage: false, total: 50000, paid: 0 });
    expect(result.payable).toBe(false);
    expect(result.reason).toMatch(/belum dikonfigurasi/i);
  });

  it("tidak pernah menghasilkan sisa tagihan negatif", () => {
    const result = evaluateQrisEligibility({ enabled: true, hasImage: true, total: 50000, paid: 90000 });
    expect(result.outstanding).toBe(0);
    expect(result.paymentStatus).toBe("PAID");
  });
});

describe("normalizeWhatsappNumber", () => {
  it("menerima format lokal dan internasional", () => {
    expect(normalizeWhatsappNumber("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeWhatsappNumber("+62 812 3456 7890")).toBe("6281234567890");
  });

  it("menolak nomor kosong, terlalu pendek, atau terlalu panjang", () => {
    expect(normalizeWhatsappNumber("")).toBeNull();
    expect(normalizeWhatsappNumber("0812")).toBeNull();
    expect(normalizeWhatsappNumber("12345678901234567890")).toBeNull();
  });
});

describe("buildQrisWhatsappHref", () => {
  it("membentuk URL click-to-chat resmi dengan pesan ter-encode", () => {
    const href = buildQrisWhatsappHref("081234567890", "Halo & total Rp 50.000");
    expect(href).not.toBeNull();
    expect(href!.startsWith("https://wa.me/6281234567890?text=")).toBe(true);
    expect(href).toContain(encodeURIComponent("Halo & total Rp 50.000"));
  });

  it("mengembalikan null untuk nomor admin tidak valid", () => {
    expect(buildQrisWhatsappHref("", "x")).toBeNull();
    expect(buildQrisWhatsappHref("abc", "x")).toBeNull();
    expect(buildQrisWhatsappHref(null, "x")).toBeNull();
  });
});

describe("buildQrisWhatsappMessage", () => {
  it("memuat nomor pesanan dan nominal dari data server", () => {
    const message = buildQrisWhatsappMessage({
      businessName: "Buna Laundry",
      orderNo: "BL-ORD-20261024-0004",
      total: 75000,
      outstanding: 25000,
    });
    expect(message).toContain("BL-ORD-20261024-0004");
    expect(message).toContain("Rp 75.000");
    expect(message).toContain("Rp 25.000");
    expect(message).toMatch(/melampirkan bukti pembayaran/i);
    expect(message).toMatch(/verifikasi/i);
  });

  it("tidak menyiratkan pembayaran otomatis", () => {
    const message = buildQrisWhatsappMessage({
      businessName: "Buna Laundry",
      orderNo: "X",
      total: 1000,
      outstanding: 1000,
    });
    expect(message).not.toMatch(/otomatis lunas|sudah lunas/i);
  });
});

describe("normalizeWhatsappNumber", () => {
  it("converts local Indonesian formats to wa.me E.164", () => {
    expect(normalizeWhatsappNumber("089653571400")).toBe("6289653571400");
    expect(normalizeWhatsappNumber("0812-3456-789")).toBe("628123456789");
    expect(normalizeWhatsappNumber("89653571400")).toBe("6289653571400");
    expect(normalizeWhatsappNumber("6289653571400")).toBe("6289653571400");
    expect(normalizeWhatsappNumber("+62 812 3456 789")).toBe("628123456789");
  });
  it("still rejects too-short or too-long input", () => {
    expect(normalizeWhatsappNumber("081")).toBeNull();
    expect(normalizeWhatsappNumber("")).toBeNull();
  });
});
