import { fromWibInput } from "./format";

export type OpsItemDraft = {
  categoryId: string | null; itemName: string; quantity: string; unit: string;
  weightKg: string; condition: string; note: string;
};
export type OpsLine = {
  key: string; categoryId: string | null; itemName: string; unit: string;
  intakeQty: number; dispatchedQty: number; adjustedQty: number; outstandingQty: number; weightKg: number | null;
};
export type IntakeOrderPrefill = {
  partnerId: string; intakeBatchId: string; intakeBatchNo: string;
  items: { itemName: string; unit: string; quantity: number; categoryId: string | null; weightKg: number | null }[];
};
export const emptyOpsItem = (): OpsItemDraft => ({ categoryId: null, itemName: "", quantity: "", unit: "PCS", weightKg: "", condition: "", note: "" });
function numberInput(input: string): number | null {
  if (!input.trim()) return null;
  const value = Number(input.trim().replace(",", "."));
  return Number.isFinite(value) ? value : null;
}
export function opsItemPayload(items: OpsItemDraft[], withWeight: boolean) {
  if (!items.length) throw new Error("Minimal satu item wajib diisi.");
  return items.map((row, i) => {
    const quantity = numberInput(row.quantity), weight = numberInput(row.weightKg);
    if (row.itemName.trim().length < 2 || row.itemName.trim().length > 140)
      throw new Error(`Nama item baris ${i + 1} harus 2–140 karakter.`);
    if (quantity === null || quantity <= 0 || quantity > 1_000_000)
      throw new Error(`Jumlah item baris ${i + 1} harus lebih dari 0, maksimal 1.000.000.`);
    if (!row.unit.trim() || row.unit.length > 16 || row.note.length > 240)
      throw new Error(`Satuan atau catatan item baris ${i + 1} tidak valid.`);
    if (withWeight && row.weightKg.trim() && (weight === null || weight < 0 || weight > 1_000_000))
      throw new Error(`Berat item baris ${i + 1} tidak valid.`);
    if (withWeight && row.condition.length > 80) throw new Error(`Kondisi item baris ${i + 1} maksimal 80 karakter.`);
    return {
      categoryId: row.categoryId, itemName: row.itemName.trim(), quantity, unit: row.unit.trim(), note: row.note.trim(),
      ...(withWeight ? { weightKg: weight, condition: row.condition.trim() || null } : {}),
    };
  });
}
export function opsDate(input: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) throw new Error("Waktu wajib diisi dengan format YYYY-MM-DDTHH:mm (WIB).");
  const date = fromWibInput(input);
  // A strict round trip rejects silently normalized dates such as February 31.
  if (!date || new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 16) !== input)
    throw new Error("Waktu tidak valid. Gunakan kalender WIB.");
  return date.toISOString();
}
export function outstandingDrafts(lines: OpsLine[]): OpsItemDraft[] {
  return lines.filter(row => row.outstandingQty > 0).map(row => ({
    ...emptyOpsItem(), categoryId: row.categoryId, itemName: row.itemName, unit: row.unit, quantity: String(row.outstandingQty),
  }));
}
export function intakeOrderPrefill(batch: { id: string; partnerId: string; receiptNo: string }, lines: OpsLine[]): IntakeOrderPrefill {
  return { partnerId: batch.partnerId, intakeBatchId: batch.id, intakeBatchNo: batch.receiptNo,
    items: lines.filter(line => line.outstandingQty > 0).map(line => ({ itemName: line.itemName, unit: line.unit,
      quantity: line.outstandingQty, categoryId: line.categoryId, weightKg: line.weightKg })) };
}
export function adjustmentPayload(input: { partnerId: string; intakeBatchId: string; line: OpsLine; quantity: string; reason: string }) {
  const quantity = numberInput(input.quantity);
  if (quantity === null || quantity === 0 || Math.abs(quantity) > 1_000_000) throw new Error("Selisih harus berupa angka bukan nol, maksimal ±1.000.000.");
  if (input.reason.trim().length < 3 || input.reason.trim().length > 240) throw new Error("Alasan penyesuaian harus 3–240 karakter.");
  return { partnerId: input.partnerId, intakeBatchId: input.intakeBatchId, categoryId: input.line.categoryId,
    itemName: input.line.itemName, quantity, reason: input.reason.trim() };
}
