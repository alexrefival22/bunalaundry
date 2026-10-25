import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppSettings } from "@/lib/settings";
import {
  isValidPhone,
  maskPhone,
  normalizePhone,
  renderTemplate,
  whatsappConfig,
} from "@/lib/whatsapp";

afterEach(() => {
  vi.unstubAllEnvs();
});

function makeSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    whatsappProvider: "meta",
    whatsappFonnteToken: "",
    whatsappWablasToken: "",
    whatsappWablasUrl: "",
    whatsappSender: "",
    ...overrides,
  } as AppSettings;
}

describe("normalizePhone", () => {
  it("mengubah 08xx menjadi 628xx", () => {
    expect(normalizePhone("081234567890")).toBe("6281234567890");
  });

  it("mempertahankan format 62xx", () => {
    expect(normalizePhone("6281234567890")).toBe("6281234567890");
  });

  it("membuang tanda baca", () => {
    expect(normalizePhone("+62 812-3456-7890")).toBe("6281234567890");
  });

  it("mengembalikan string kosong untuk input kosong", () => {
    expect(normalizePhone(null)).toBe("");
    expect(normalizePhone("")).toBe("");
  });
});

describe("isValidPhone", () => {
  it("hanya menerima 62 + 7-15 digit", () => {
    expect(isValidPhone("628123456789")).toBe(true);
    expect(isValidPhone("08123456789")).toBe(false);
    expect(isValidPhone("")).toBe(false);
  });
});

describe("maskPhone", () => {
  it("menyembunyikan sebagian digit", () => {
    expect(maskPhone("6281234567890")).toBe("6281****890");
  });

  it("membiarkan nomor pendek apa adanya", () => {
    expect(maskPhone("6281")).toBe("6281");
  });
});

describe("renderTemplate", () => {
  it("mengganti placeholder yang dikenal dan membiarkan yang tidak dikenal", () => {
    const result = renderTemplate("Halo {nama}, ini {total}. {x}", {
      nama: "Budi",
      total: "Rp 10.000",
    });
    expect(result).toBe("Halo Budi, ini Rp 10.000. {x}");
  });
});

describe("whatsappConfig", () => {
  it("membaca provider dan token dari Pengaturan untuk Fonnte", () => {
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "");
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "");
    vi.stubEnv("FONNTE_TOKEN", "");
    const config = whatsappConfig(makeSettings({ whatsappProvider: "fonnte", whatsappFonnteToken: "token123" }));
    expect(config.provider).toBe("fonnte");
    expect(config.configured).toBe(true);
    expect(config.missing).toEqual([]);
  });

  it("menandai Token Fonnte hilang bila kosong", () => {
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "");
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "");
    vi.stubEnv("FONNTE_TOKEN", "");
    const config = whatsappConfig(makeSettings({ whatsappProvider: "fonnte", whatsappFonnteToken: "" }));
    expect(config.provider).toBe("fonnte");
    expect(config.configured).toBe(false);
    expect(config.missing).toEqual(["Token Fonnte"]);
  });

  it("memakai env FONNTE_TOKEN sebagai fallback token", () => {
    vi.stubEnv("FONNTE_TOKEN", "env-token");
    const config = whatsappConfig(makeSettings({ whatsappProvider: "fonnte", whatsappFonnteToken: "" }));
    expect(config.configured).toBe(true);
  });

  it("membaca provider dan token Wablas dari Pengaturan", () => {
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "");
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "");
    vi.stubEnv("WABLAS_TOKEN", "");
    vi.stubEnv("WABLAS_URL", "");
    const config = whatsappConfig(
      makeSettings({
        whatsappProvider: "wablas",
        whatsappWablasToken: "wab-token",
        whatsappWablasUrl: "https://paris.wablas.com",
      }),
    );
    expect(config.provider).toBe("wablas");
    expect(config.configured).toBe(true);
    expect(config.missing).toEqual([]);
  });

  it("melaporkan Token & URL Wablas hilang bila kosong", () => {
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "");
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "");
    vi.stubEnv("WABLAS_TOKEN", "");
    vi.stubEnv("WABLAS_URL", "");
    const config = whatsappConfig(makeSettings({ whatsappProvider: "wablas", whatsappWablasToken: "", whatsappWablasUrl: "" }));
    expect(config.provider).toBe("wablas");
    expect(config.configured).toBe(false);
    expect(config.missing).toEqual(["Token Wablas", "URL Wablas"]);
  });

  it("memeriksa kredensial Meta untuk provider meta", () => {
    vi.stubEnv("FONNTE_TOKEN", "");
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "12345");
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "token");
    const config = whatsappConfig(makeSettings({ whatsappProvider: "meta" }));
    expect(config.provider).toBe("meta");
    expect(config.configured).toBe(true);
  });

  it("melaporkan kredensial Meta yang hilang", () => {
    vi.stubEnv("FONNTE_TOKEN", "");
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "");
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "");
    const config = whatsappConfig(makeSettings({ whatsappProvider: "meta" }));
    expect(config.missing).toEqual(["WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ACCESS_TOKEN"]);
  });

  it("memakai nomor pengirim dari Pengaturan", () => {
    const config = whatsappConfig(makeSettings({ whatsappSender: "6281234567890" }));
    expect(config.sender).toBe("6281234567890");
  });
});