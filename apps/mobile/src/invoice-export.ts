import { fetch as expoFetch } from "expo/fetch";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as SecureStore from "expo-secure-store";
import { BASE, clearExpiredSession } from "./api";

export function invoiceFileName(invoiceNo: string): string {
  const safe = invoiceNo.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 100);
  return `${safe || "invoice"}.pdf`;
}

/** Download the web's canonical snapshot PDF; never rebuild financial data locally. */
export async function exportInvoicePdf(
  invoiceId: string,
  invoiceNo: string,
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]+$/.test(invoiceId))
    throw new Error("Invoice tidak valid.");
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("Perangkat belum mendukung penyimpanan atau berbagi PDF.");
  const cookie = await SecureStore.getItemAsync("session");
  if (!cookie) throw new Error("Silakan masuk kembali untuk mengunduh invoice.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    // Explicit expo/fetch supports redirect:error on native Android, unlike the
    // older React Native XHR polyfill. A PDF redirect must never carry the cookie.
    const response = await expoFetch(
      `${BASE}/api/invoices/${encodeURIComponent(invoiceId)}/pdf`,
      {
        method: "GET",
        headers: { Cookie: cookie, Accept: "application/pdf" },
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
      },
    );
    if (response.status === 401) {
      await clearExpiredSession();
      throw new Error("Sesi berakhir. Silakan masuk kembali.");
    }
    if (!response.ok) {
      let message = "PDF belum dapat diunduh. Silakan coba lagi.";
      try {
        const body = await response.json();
        if (typeof body?.error?.message === "string")
          message = body.error.message;
      } catch {
        // A hosting error may be HTML; don't show a parser error to the user.
      }
      throw new Error(message);
    }
    if (!response.headers.get("content-type")?.includes("application/pdf"))
      throw new Error("Server tidak mengirim file PDF yang valid.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (
      bytes.length < 5 ||
      String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-"
    )
      throw new Error("File invoice tidak valid. Silakan coba lagi.");
    const file = new File(
      Paths.cache,
      `buna-${Date.now()}-${invoiceFileName(invoiceNo)}`,
    );
    file.create({ overwrite: true });
    await file.write(bytes);
    // Private app cache; Android's share sheet grants access to the selected app.
    // Keep it available after handoff so the chosen app can finish reading it.
    await Sharing.shareAsync(file.uri, {
      dialogTitle: "Simpan atau bagikan invoice PDF",
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
    });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError")
      throw new Error("Unduhan PDF terlalu lama. Periksa koneksi dan coba lagi.");
    if (
      e instanceof Error &&
      (e.message.includes("Network request") || e.message.includes("NetworkError"))
    )
      throw new Error("Tidak ada koneksi internet. PDF belum dapat diunduh.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
