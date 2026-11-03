import type { DiscountType } from "./pricing";

export function checkoutDiscount(type: string, input: string, reason: string, subtotal: number): {
  value?: { type: DiscountType; value: number }; error?: string;
} {
  if (!type) return {};
  if (type !== "PERCENT" && type !== "FIXED") return { error: "Pilih jenis diskon yang tersedia." };
  const value = Number(input);
  if (!input.trim() || !Number.isSafeInteger(value) || value < 0)
    return { error: "Diskon harus berupa angka bulat, minimal 0." };
  if (type === "PERCENT" && value > 100) return { error: "Diskon persentase maksimal 100%." };
  if (type === "FIXED" && value > subtotal) return { error: "Diskon nominal tidak boleh melebihi subtotal." };
  if (reason.trim().length > 200) return { error: "Alasan diskon maksimal 200 karakter." };
  return { value: { type, value } };
}

export function notificationFeedback(result: { status: string; error?: string } | null | undefined, requested: boolean, label = "WhatsApp"): string {
  if (!requested) return "";
  if (!result) return `\n${label}: belum ada konfirmasi notifikasi dari server.`;
  if (result.status === "SENT") return `\n${label}: terkirim.`;
  if (result.status === "SIMULATED") return `\n${label}: simulasi tercatat.`;
  if (["QUEUED", "PENDING"].includes(result.status)) return `\n${label}: masuk antrean pengiriman.`;
  if (result.status === "SKIPPED") return `\n${label}: tidak dikirim. ${result.error || "Periksa pengaturan dan nomor pelanggan."}`;
  return `\n${label}: ${["UNKNOWN", "UNCERTAIN"].includes(result.status) ? "hasil pengiriman belum pasti" : "pengiriman belum berhasil"}. ${result.error || "Periksa riwayat notifikasi di web."}`;
}
