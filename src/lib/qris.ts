import { dueAmountFor, paymentStatusFor } from "./pricing";

/**
 * QRIS helper domain logic — pure functions only (no DB, no Next imports) so the
 * payment eligibility rules and WhatsApp message can be unit tested.
 */

/** Only digits, 8-15 chars is a usable wa.me target (same rule as the app). */
export function normalizeWhatsappNumber(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  // Convert local Indonesian formats to the E.164 form wa.me requires:
  // 08xx / 8xx -> 628xx. Numbers already in 62xx form pass through.
  const normalized = digits.startsWith("62")
    ? digits
    : digits.startsWith("0")
      ? `62${digits.slice(1)}`
      : digits.startsWith("8")
        ? `62${digits}`
        : digits;
  if (normalized.length < 8 || normalized.length > 15) return null;
  return normalized;
}

export type QrisEligibilityInput = {
  enabled: boolean;
  hasImage: boolean;
  total: number;
  paid: number;
};

export type QrisEligibility = {
  /** Whether the customer may see / open the QRIS payment panel. */
  payable: boolean;
  outstanding: number;
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  /** Human-readable reason when not payable (null when payable). */
  reason: string | null;
};

/**
 * Single source of truth for "can this order be paid via QRIS?".
 * Amounts are always derived from server-side order values.
 */
export function evaluateQrisEligibility(input: QrisEligibilityInput): QrisEligibility {
  const outstanding = dueAmountFor(input.total, input.paid);
  const paymentStatus = paymentStatusFor(input.total, input.paid);

  if (!input.enabled) {
    return { payable: false, outstanding, paymentStatus, reason: "Pembayaran QRIS belum diaktifkan." };
  }
  if (!input.hasImage) {
    return { payable: false, outstanding, paymentStatus, reason: "QRIS belum dikonfigurasi oleh admin." };
  }
  if (outstanding <= 0) {
    return { payable: false, outstanding, paymentStatus, reason: null };
  }
  return { payable: true, outstanding, paymentStatus, reason: null };
}

export type QrisMessageInput = {
  businessName: string;
  orderNo: string;
  total: number;
  outstanding: number;
};

/**
 * Prefilled WhatsApp confirmation message. Amounts come from trusted server data.
 * Deliberately states the proof must be attached manually and that it is not an
 * automatic payment confirmation.
 */
export function buildQrisWhatsappMessage(input: QrisMessageInput): string {
  const fmt = (value: number) => `Rp ${Math.max(0, Math.round(value)).toLocaleString("id-ID")}`;
  return [
    `Halo Admin ${input.businessName} 👋`,
    "",
    "Saya sudah melakukan pembayaran laundry melalui QRIS.",
    "",
    `🧾 No. Pesanan: ${input.orderNo}`,
    `💰 Total Tagihan: ${fmt(input.total)}`,
    `💳 Nominal yang Harus Dibayar: ${fmt(input.outstanding)}`,
    "🏦 Metode: QRIS GoPay Merchant",
    "",
    "Saya akan melampirkan bukti pembayaran di chat ini.",
    "",
    "Mohon bantu verifikasi pembayaran saya. Terima kasih!",
  ].join("\n");
}

/**
 * Builds the official click-to-chat URL. Returns null when the admin number is
 * missing/invalid so the UI can hide the action instead of producing a dead link.
 */
export function buildQrisWhatsappHref(number: string | null | undefined, message: string): string | null {
  const normalized = normalizeWhatsappNumber(number);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}