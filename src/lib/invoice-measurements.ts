import { formatQty } from "./format";

/** Display billed KG in Berat; physical units and treatments belong in Qty. */
export function invoiceItemMeasurements(item: { quantity: number; serviceUnit: string; weightKg?: number | null }) {
  const unit = item.serviceUnit.trim().toUpperCase();
  const byWeight = unit === "KG";
  return {
    quantity: byWeight ? "–" : `${formatQty(item.quantity)} ${unit}`.trim(),
    weight: byWeight
      ? `${formatQty(item.quantity)} KG`
      : item.weightKg != null && item.weightKg > 0 ? `${formatQty(item.weightKg)} KG` : "–",
  };
}
