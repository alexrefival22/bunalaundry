/**
 * Guard perubahan pesanan yang sudah ditagihkan ke invoice partner.
 *
 * Invoice partner membagi diskonnya secara proporsional ke pesanan dan
 * menyimpan nominal tiap baris (`PartnerInvoiceOrder.amount`). Kalau nilai
 * pesanan diubah setelah invoice terbit, total invoice tidak lagi cocok dengan
 * pesanannya dan sisa tagihan bisa menggantung. Karena itu perubahan yang
 * menyentuh nominal ditolak sampai invoice tersebut di-VOID.
 *
 * Perubahan non-nominal (catatan, estimasi selesai) tetap diizinkan. Aturan
 * murni di sini supaya bisa diuji tanpa database.
 */

export type OrderFinancials = {
  subtotal: number;
  itemDiscount: number;
  discountAmount: number;
  pickupFee: number;
  deliveryFee: number;
  additionalFee: number;
  taxAmount: number;
  total: number;
};

export type OrderEditFacts = {
  invoiceNumbers: string[];
  current: OrderFinancials;
  next: OrderFinancials;
};

const FINANCIAL_FIELDS = [
  "subtotal",
  "itemDiscount",
  "discountAmount",
  "pickupFee",
  "deliveryFee",
  "additionalFee",
  "taxAmount",
  "total",
] as const;

/** True bila ada komponen nominal yang berubah (dibulatkan ke rupiah). */
export function orderFinancialsChanged(current: OrderFinancials, next: OrderFinancials): boolean {
  return FINANCIAL_FIELDS.some((field) => Math.round(current[field]) !== Math.round(next[field]));
}

/**
 * Pesan penolakan untuk perubahan pesanan yang sudah ditagihkan, atau `null`
 * bila perubahan boleh dilanjutkan.
 */
export function billedOrderEditBlocker(facts: OrderEditFacts): string | null {
  if (facts.invoiceNumbers.length === 0) return null;
  if (!orderFinancialsChanged(facts.current, facts.next)) return null;

  const list = facts.invoiceNumbers.join(", ");
  return `Pesanan sudah ditagihkan pada invoice partner ${list}. Batalkan (VOID) invoice tersebut sebelum mengubah nilai pesanan.`;
}
