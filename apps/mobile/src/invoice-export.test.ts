import { beforeEach, describe, expect, it, vi } from "vitest";
import { exportInvoicePdf, invoiceFileName, printInvoicePdf } from "./invoice-export";
import { onExpired } from "./api";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  share: vi.fn(),
  available: vi.fn(),
  create: vi.fn(),
  write: vi.fn(),
  print: vi.fn(),
  store: new Map<string, string>(),
}));
vi.mock("expo/fetch", () => ({ fetch: mocks.fetch }));
vi.mock("expo-print", () => ({ printAsync: mocks.print }));
vi.mock("expo-sharing", () => ({
  isAvailableAsync: mocks.available,
  shareAsync: mocks.share,
}));
vi.mock("expo-file-system", () => ({
  Paths: { cache: "file:///private/cache" },
  File: class {
    uri: string;
    create = mocks.create;
    write = mocks.write;
    constructor(parent: string, fileName: string) {
      this.uri = `${parent}/${fileName}`;
    }
  },
}));
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => mocks.store.get(key) ?? null,
  deleteItemAsync: async (key: string) => {
    mocks.store.delete(key);
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.store.clear();
  mocks.store.set("session", "buna_session=test-only");
  mocks.available.mockResolvedValue(true);
});

describe("canonical invoice PDF export", () => {
  it("opens Android printing with the authenticated local PDF, never a private remote URL", async()=>{
    mocks.fetch.mockResolvedValue(new Response("%PDF-1.7\ncanonical",{headers:{"Content-Type":"application/pdf"}}));
    await printInvoicePdf("invoice_123","INV123");
    expect(mocks.print).toHaveBeenCalledWith({uri:expect.stringMatching(/^file:\/\/\/private\/cache\/buna-\d+-INV123.pdf$/)});
    expect(mocks.share).not.toHaveBeenCalled();
  });
  it("shares the unchanged server PDF, with cookie only to the API and redirects disabled", async () => {
    const pdf = "%PDF-1.7\nserver snapshot and live balance\n%%EOF";
    mocks.fetch.mockResolvedValue(
      new Response(pdf, { headers: { "Content-Type": "application/pdf" } }),
    );
    await exportInvoicePdf("invoice_123", "INV/2026/001");
    expect(mocks.fetch).toHaveBeenCalledWith(
      "https://staging.bunalaundry.com/api/invoices/invoice_123/pdf",
      expect.objectContaining({
        method: "GET",
        headers: { Cookie: "buna_session=test-only", Accept: "application/pdf" },
        redirect: "error",
        credentials: "omit",
      }),
    );
    expect(mocks.write).toHaveBeenCalledWith(new TextEncoder().encode(pdf));
    expect(mocks.share).toHaveBeenCalledWith(
      expect.stringMatching(/^file:\/\/\/private\/cache\/buna-\d+-INV-2026-001\.pdf$/),
      expect.objectContaining({ mimeType: "application/pdf" }),
    );
  });

  it("rejects HTML or corrupt PDF instead of exporting it", async () => {
    mocks.fetch.mockResolvedValueOnce(
      new Response("<html>Login</html>", { headers: { "Content-Type": "text/html" } }),
    );
    await expect(exportInvoicePdf("inv1", "INV1")).rejects.toThrow("valid");
    mocks.fetch.mockResolvedValueOnce(
      new Response("not a PDF", { headers: { "Content-Type": "application/pdf" } }),
    );
    await expect(exportInvoicePdf("inv1", "INV1")).rejects.toThrow("valid");
    expect(mocks.write).not.toHaveBeenCalled();
    expect(mocks.share).not.toHaveBeenCalled();
  });

  it("expires the session on 401 without writing or sharing", async () => {
    const expired = vi.fn();
    onExpired(expired);
    mocks.fetch.mockResolvedValue(new Response("Unauthorized", { status: 401 }));
    await expect(exportInvoicePdf("inv1", "INV1")).rejects.toThrow("Sesi berakhir");
    expect(mocks.store.has("session")).toBe(false);
    expect(expired).toHaveBeenCalledOnce();
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("reports server permission errors and does not fabricate a PDF", async () => {
    mocks.fetch.mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "Akses ditolak" } }), { status: 403 }),
    );
    await expect(exportInvoicePdf("inv1", "INV1")).rejects.toThrow("Akses ditolak");
    expect(mocks.share).not.toHaveBeenCalled();
  });

  it("does not send credentials for invalid IDs or unsupported sharing", async () => {
    await expect(exportInvoicePdf("../../other", "INV1")).rejects.toThrow("valid");
    await expect(exportInvoicePdf("..", "INV1")).rejects.toThrow("valid");
    mocks.available.mockResolvedValue(false);
    await expect(exportInvoicePdf("inv1", "INV1")).rejects.toThrow("mendukung");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("sanitizes invoice file names to prevent paths or executable extensions", () => {
    expect(invoiceFileName("../../INV<script>\"&.html")).toBe("..-..-INV-script---.html.pdf");
    expect(invoiceFileName("")).toBe("invoice.pdf");
    expect(invoiceFileName("a".repeat(200))).toHaveLength(104);
  });
});
