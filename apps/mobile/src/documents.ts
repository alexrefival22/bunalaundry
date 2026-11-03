import { fetch as expoFetch } from "expo/fetch";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as SecureStore from "expo-secure-store";
import { BASE, clearExpiredSession } from "./api";


/** Download the web's canonical snapshot PDF; never rebuild financial data locally. */
export async function downloadDocument(path: string, fileName: string, mimeType: string, magic?: string): Promise<string> {
  if (!path.startsWith("/api/") || path.includes("..") || /[\\\r\n]/.test(path)) throw new Error("Alamat dokumen tidak valid.");
  const cookie = await SecureStore.getItemAsync("session");
  if (!cookie) throw new Error("Silakan masuk kembali untuk mengunduh invoice.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    // Explicit expo/fetch supports redirect:error on native Android, unlike the
    // older React Native XHR polyfill. A PDF redirect must never carry the cookie.
    const response = await expoFetch(
      BASE + path,
      {
        method: "GET",
        headers: { Cookie: cookie, Accept: mimeType },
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
    if (!response.headers.get("content-type")?.includes(mimeType))
      throw new Error("Server tidak mengirim file PDF yang valid.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (
      magic && (bytes.length < magic.length ||
      String.fromCharCode(...bytes.subarray(0, magic.length)) !== magic)
    )
      throw new Error("File invoice tidak valid. Silakan coba lagi.");
    const file = new File(
      Paths.cache,
      `buna-${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 120)}`,
    );
    file.create({ overwrite: true });
    await file.write(bytes);
    return file.uri;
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

export const downloadPdf = (path: string, fileName: string) => downloadDocument(path, fileName.endsWith(".pdf") ? fileName : fileName + ".pdf", "application/pdf", "%PDF-");
export async function sharePdf(path: string, fileName: string, dialogTitle = "Simpan atau bagikan PDF") {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Perangkat belum mendukung penyimpanan atau berbagi PDF.");
  const uri = await downloadPdf(path, fileName);
  await Sharing.shareAsync(uri, { dialogTitle, mimeType: "application/pdf", UTI: "com.adobe.pdf" });
}
export async function printPdf(path: string, fileName: string) {
  const uri = await downloadPdf(path, fileName);
  const Print = await import("expo-print");
  await Print.printAsync({ uri });
}
export async function shareSpreadsheet(path: string, fileName: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Perangkat belum mendukung berbagi dokumen.");
  const mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const uri = await downloadDocument(path, fileName + ".xlsx", mimeType, "PK");
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: "Simpan laporan Excel" });
}
