import { can } from "./domain";
import { computeOrderTotals } from "./pricing";
import { checkoutDiscount } from "./checkout";
import { opsDate } from "./partner-ops-model";
import { toWibInput } from "./format";
export type EditTreatment = { treatmentId: string | null; name: string; price: string; quantity: string };
export type EditItem = { serviceId: string | null; categoryId: string | null; serviceName: string; serviceUnit: string; quantity: string; unitPrice: string; discount: string; weightKg: string; note: string; treatments: EditTreatment[] };
export type EditDraft = { items: EditItem[]; discountType: string; discountValue: string; discountReason: string; pickupFee: string; deliveryFee: string; additionalFee: string; taxRate: string; estimatedDoneAt: string; notes: string; internalNotes: string };
export const emptyEditItem = (): EditItem => ({ serviceId: null, categoryId: null, serviceName: "", serviceUnit: "KG", quantity: "1", unitPrice: "0", discount: "0", weightKg: "", note: "", treatments: [] });
export function orderEditDraft(order: any): EditDraft {
  const items = (order.items || []).map((item: any) => ({ serviceId: item.serviceId || null, categoryId: item.categoryId || null,
    serviceName: item.serviceName, serviceUnit: item.serviceUnit, quantity: String(item.quantity), unitPrice: String(item.unitPrice),
    discount: String(item.discount || 0), weightKg: item.weightKg == null ? "" : String(item.weightKg), note: item.note || "",
    treatments: (item.treatments || []).map((row: any) => ({ treatmentId: row.treatmentId || null, name: row.name, price: String(row.price), quantity: String(row.quantity) })) }));
  return { items, discountType: order.discountType || "", discountValue: String(order.discountValue || 0), discountReason: order.discountReason || "",
    pickupFee: String(order.pickupFee || 0), deliveryFee: String(order.deliveryFee || 0), additionalFee: String(order.additionalFee || 0), taxRate: String(order.taxRate || 0),
    estimatedDoneAt: toWibInput(order.estimatedDoneAt), notes: order.notes || "", internalNotes: order.internalNotes || "" };
}
export function orderEditBlock(order: any, user: { role: string; permissions: string[] }): string | null {
  if (!user.permissions.includes("orders.edit") || !can(user.role, "orders.edit")) return "Anda tidak memiliki izin mengubah pesanan.";
  if (order.status === "CANCELLED") return "Pesanan yang dibatalkan tidak dapat diubah.";
  if (order.status === "COMPLETED") return "Pesanan yang sudah selesai tidak dapat diubah.";
  if (order.invoice && !["OWNER", "ADMIN"].includes(user.role)) return "Pesanan berinvoice hanya dapat diubah oleh Admin/Owner.";
  if ((order.items || []).some((row: any) => !row.serviceId) && !["OWNER", "ADMIN"].includes(user.role)) return "Pesanan memiliki item manual. Perubahan memerlukan Admin/Owner.";
  return null;
}
const moneyInput = (value: string, label: string, max = 2_000_000_000) => {
  if (!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(Number(value)) || Number(value) > max) throw new Error(`${label} harus angka bulat 0–${max}.`);
  return Number(value);
};
function decimal(value: string, label: string, allowBlank: boolean): number | null {
  if (!value.trim() && allowBlank) return null;
  const number = Number(value.trim().replace(",", "."));
  if (!value.trim() || !Number.isFinite(number) || number < 0 || number > 1_000_000) throw new Error(`${label} harus angka 0–1.000.000.`);
  return number;
}
export function orderEditPayload(draft: EditDraft) {
  if (!draft.items.length) throw new Error("Minimal satu item wajib dipertahankan.");
  const items = draft.items.map((row, i) => {
    const quantity = decimal(row.quantity, `Jumlah item ${i + 1}`, false)!;
    if (quantity <= 0) throw new Error(`Jumlah item ${i + 1} harus lebih dari 0.`);
    if (!row.serviceName.trim() || row.serviceName.length > 140) throw new Error(`Nama item ${i + 1} tidak valid.`);
    if (row.note.length > 240) throw new Error(`Catatan item ${i + 1} maksimal 240 karakter.`);
    if (row.treatments.length > 20) throw new Error(`Treatment item ${i + 1} maksimal 20.`);
    return { serviceId: row.serviceId, categoryId: row.categoryId, serviceName: row.serviceName.trim(), serviceUnit: row.serviceUnit,
      quantity, unitPrice: moneyInput(row.unitPrice, "Harga item"), discount: moneyInput(row.discount, "Diskon item"),
      weightKg: decimal(row.weightKg, "Berat item", true), note: row.note.trim(), treatments: row.treatments.map(t => {
        const quantity = moneyInput(t.quantity, "Jumlah treatment", 50); if (quantity < 1) throw new Error("Jumlah treatment minimal 1.");
        if (!t.name.trim() || t.name.length > 140) throw new Error("Nama treatment tidak valid.");
        return { treatmentId: t.treatmentId, name: t.name, price: moneyInput(t.price, "Harga treatment"), quantity };
      }) };
  });
  const discount = checkoutDiscount(draft.discountType, draft.discountValue, draft.discountReason, computeOrderTotals({ items }).subtotal);
  if (discount.error) throw new Error(discount.error);
  if (draft.notes.length > 500 || draft.internalNotes.length > 500) throw new Error("Catatan maksimal 500 karakter.");
  return { items, discountType: discount.value?.type || null, discountValue: discount.value?.value || 0, discountReason: draft.discountReason.trim(),
    pickupFee: moneyInput(draft.pickupFee, "Biaya jemput"), deliveryFee: moneyInput(draft.deliveryFee, "Biaya antar"), additionalFee: moneyInput(draft.additionalFee, "Biaya tambahan"), taxRate: moneyInput(draft.taxRate, "Pajak", 100),
    estimatedDoneAt: draft.estimatedDoneAt ? opsDate(draft.estimatedDoneAt) : null, notes: draft.notes.trim(), internalNotes: draft.internalNotes.trim() };
}
export function orderEditPreview(payload: ReturnType<typeof orderEditPayload>) {
  return computeOrderTotals({ ...payload, discount: payload.discountType ? { type: payload.discountType, value: payload.discountValue } : undefined });
}
export function orderEditFinancialBlock(order: any, next: ReturnType<typeof orderEditPreview>): string | null {
  if (next.total < Number(order.paidAmount || 0)) return "Total baru tidak boleh lebih kecil dari pembayaran yang sudah diterima.";
  if (!(order.invoiceLinks || []).length) return null;
  const fields = ["subtotal", "itemDiscount", "discountAmount", "pickupFee", "deliveryFee", "additionalFee", "taxAmount", "total"] as const;
  if (fields.some(field => Math.round(Number(order[field] || 0)) !== Math.round(next[field]))) return "Pesanan sudah ditagihkan ke invoice mitra. VOID invoice tersebut sebelum mengubah nilai pesanan; catatan dan estimasi tetap dapat diubah.";
  return null;
}
