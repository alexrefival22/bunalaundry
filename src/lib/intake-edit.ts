import { createHash } from "node:crypto";

export type IntakeEditState = {
  status: string;
  orders: unknown[];
  dispatches: unknown[];
  adjustments: unknown[];
  items: { orderId?: string | null; legacyReserved?: boolean }[];
};

export function intakeEditPolicy(batch: IntakeEditState) {
  const linked = batch.orders.length > 0 || batch.dispatches.length > 0 || batch.adjustments.length > 0 ||
    batch.items.some((item) => item.orderId || item.legacyReserved);
  return {
    canEditItems: !linked && batch.status === "RECEIVED",
    canDelete: !linked && batch.status === "RECEIVED",
    reason: linked
      ? "Batch sudah terhubung dengan pesanan, pengiriman, atau rekonsiliasi. Hanya referensi dan catatan yang dapat diubah."
      : batch.status !== "RECEIVED"
        ? "Batch sudah diproses. Hanya referensi dan catatan yang dapat diubah."
        : null,
  };
}

/** Includes item IDs and downstream records to reject stale edit/delete dialogs. */
export function intakeRevision(batch: object): string {
  return createHash("sha256").update(JSON.stringify(batch)).digest("hex");
}
