import * as SecureStore from "expo-secure-store";
export const BASE =
  process.env.EXPO_PUBLIC_API_URL || "https://staging.bunalaundry.com";
if (!BASE.startsWith("https://")) throw new Error("Alamat server harus HTTPS");
let expired = () => {};
export function onExpired(fn: () => void) {
  expired = fn;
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
      await SecureStore.deleteItemAsync("session");
      expired();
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
    if (!res.ok)
      throw new Error(
        json.error?.message || "Tindakan belum berhasil. Silakan periksa data.",
      );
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
    const result = await request<T>(path, "POST", body);
    await SecureStore.deleteItemAsync("pending-write");
    return result;
  } finally {
    writing = false;
  }
}
