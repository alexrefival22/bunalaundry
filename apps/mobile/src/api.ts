import * as SecureStore from "expo-secure-store";
export const BASE =
  process.env.EXPO_PUBLIC_API_URL || "https://staging.bunalaundry.com";
if (!BASE.startsWith("https://")) throw new Error("Alamat server harus HTTPS");
export class ApiRejection extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    const fieldMessages: string[] = [];
    if (details && typeof details === "object") {
      const fields = (details as { fieldErrors?: unknown }).fieldErrors;
      if (fields && typeof fields === "object")
        for (const [field, errors] of Object.entries(fields))
          if (Array.isArray(errors))
            for (const error of errors)
              if (typeof error === "string")
                fieldMessages.push(`${field}: ${error}`);
    }
    super([message, ...fieldMessages].join("\n"));
    this.name = "ApiRejection";
  }
}
let expired = () => {};
export function onExpired(fn: () => void) {
  expired = fn;
}
export async function clearExpiredSession() {
  await SecureStore.deleteItemAsync("session");
  expired();
}
export async function request<T = any>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  if (!path.startsWith("/api/")) throw new Error("Alamat tidak diizinkan");
  const cookie = await SecureStore.getItemAsync("session");
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20000);
  try {
    const res = await fetch(BASE + path, {
      method,
      credentials: "omit",
      signal: abort.signal,
      headers: {
        "Content-Type": "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (path === "/api/auth/login" && res.ok) {
      const token = res.headers
        .get("set-cookie")
        ?.match(/buna_session=([^;]+)/)?.[1];
      if (!token)
        throw new Error("Sesi perangkat belum didukung. Hubungi pengelola.");
      await SecureStore.setItemAsync("session", "buna_session=" + token);
    }
    if (res.status === 401 && path !== "/api/auth/login") {
      await clearExpiredSession();
    }
    let json;
    try {
      json = await res.json();
    } catch {
      throw new Error(
        res.status === 401
          ? "Sesi berakhir. Silakan masuk kembali."
          : "Server belum dapat melayani permintaan. Silakan hubungi pengelola.",
      );
    }
    if (!res.ok) {
      if (typeof json?.error?.message === "string")
        throw new ApiRejection(res.status, json.error.message, json.error.details);
      throw new Error("Tindakan belum berhasil. Silakan periksa data.");
    }
    return json.data as T;
  } catch (e) {
    if (
      e instanceof Error &&
      (e.name === "AbortError" || e.message.includes("Network request"))
    ) {
      throw new Error(
        method === "GET"
          ? "Tidak ada koneksi internet. Coba lagi."
          : "Hasil belum dapat dipastikan. Periksa pesanan sebelum mengulang.",
      );
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
export async function logout() {
  await request("/api/auth/logout", "POST", {});
  await SecureStore.deleteItemAsync("session");
}
let writing = false;
// Durable fence: an ambiguous financial write must be reconciled, never retried automatically.
export async function writeOnce<T = any>(
  path: string,
  body: unknown,
  method: "POST" | "PATCH" = "POST",
): Promise<T> {
  if (writing) throw new Error("Penyimpanan masih berjalan.");
  writing = true;
  try {
    if (await SecureStore.getItemAsync("pending-write"))
      throw new Error(
        "Ada transaksi yang belum dipastikan. Periksa pesanan dan hubungi pengelola sebelum transaksi berikutnya.",
      );
    await SecureStore.setItemAsync(
      "pending-write",
      JSON.stringify({ path, at: new Date().toISOString() }),
    );
    let result: T;
    try {
      result = await request<T>(path, method, body);
    } catch (e) {
      // A structured client rejection is definitive. Timeouts, hosting HTML and
      // server failures remain fenced because they may follow a committed write.
      if (
        e instanceof ApiRejection &&
        e.status >= 400 &&
        e.status < 500 &&
        e.status !== 408
      )
        await SecureStore.deleteItemAsync("pending-write");
      throw e;
    }
    await SecureStore.deleteItemAsync("pending-write");
    return result;
  } finally {
    writing = false;
  }
}
