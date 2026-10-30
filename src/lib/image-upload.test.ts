import { describe, expect, it } from "vitest";
import { extensionForMime, sniffImageExtension } from "@/lib/image-upload";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);

describe("extensionForMime", () => {
  it("menerima hanya PNG, JPEG, dan WebP", () => {
    expect(extensionForMime("image/png")).toBe("png");
    expect(extensionForMime("image/jpeg")).toBe("jpg");
    expect(extensionForMime("image/webp")).toBe("webp");
  });

  it("menolak tipe lain (termasuk SVG yang berbahaya)", () => {
    expect(extensionForMime("image/svg+xml")).toBeNull();
    expect(extensionForMime("image/gif")).toBeNull();
    expect(extensionForMime("application/pdf")).toBeNull();
    expect(extensionForMime("text/html")).toBeNull();
  });
});

describe("sniffImageExtension", () => {
  it("mengenali signature gambar yang sah", () => {
    expect(sniffImageExtension(PNG)).toBe("png");
    expect(sniffImageExtension(JPEG)).toBe("jpg");
    expect(sniffImageExtension(WEBP)).toBe("webp");
  });

  it("menolak file yang bukan gambar walau dinamai .png", () => {
    expect(sniffImageExtension(GIF)).toBeNull();
    expect(sniffImageExtension(new Uint8Array([0x3c, 0x73, 0x76, 0x67]))).toBeNull();
    expect(sniffImageExtension(new Uint8Array([]))).toBeNull();
  });

  it("menolak data yang terpotong", () => {
    expect(sniffImageExtension(new Uint8Array([0x89, 0x50]))).toBeNull();
    expect(sniffImageExtension(new Uint8Array([0xff]))).toBeNull();
  });
});
