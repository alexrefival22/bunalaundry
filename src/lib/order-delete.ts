import type { Prisma } from "@prisma/client";
import { ApiError } from "./api";
import { prisma } from "./db";

/**
 * Penghapusan pesanan (permanen).
 *
 * Pesanan adalah dokumen operasional dan sumber laporan keuangan, sehingga
 * penghapusan dibatasi ketat dan hanya untuk Owner:
 * - status harus CANCELLED (pesanan aktif dibatalkan dulu, bukan dihapus),
 * - belum ada pembayaran/refund (kuitansi adalah bukti keuangan),
 * - belum pernah diterbitkan invoice (dokumen arsip),
 * - belum masuk invoice rekap partner (total invoice harus tetap cocok).
 *
 * Aturan murni ada di `orderDeletionBlockers` supaya bisa diuji tanpa database.
 * Bila aturan lolos, baris terkait ikut terhapus lewat `onDelete` di skema:
 * `OrderItem`, `OrderItemTreatment`, `OrderStatusHistory`, `Payment` cascade,
 * sedangkan `NotificationLog.orderId` di-null-kan agar riwayat kirim tetap ada.
 */

export type OrderDeletionBlockerCode =
  | "NOT_CANCELLED"
  | "HAS_PAYMENT"
  | "HAS_INVOICE"
  | "HAS_PARTNER_INVOICE";

export type OrderDeletionBlocker = {
  code: OrderDeletionBlockerCode;
  message: string;
};

/** Fakta minimum yang dibutuhkan untuk memutuskan boleh/tidaknya hapus. */
export type OrderDeletionFacts = {
  status: string;
  paymentCount: number;
  invoiceCount: number;
  partnerInvoiceCount: number;
};

export const ORDER_DELETION_MESSAGES: Record<OrderDeletionBlockerCode, string> = {
  NOT_CANCELLED: "Hanya pesanan berstatus CANCELLED yang boleh dihapus permanen.",
  HAS_PAYMENT: "Pesanan sudah memiliki pembayaran/refund. Kuitansi tidak boleh hilang.",
  HAS_INVOICE: "Pesanan sudah memiliki invoice. Dokumen invoice bersifat arsip.",
  HAS_PARTNER_INVOICE: "Pesanan sudah masuk invoice partner. Void invoice tersebut lebih dulu.",
};

/** Daftar alasan pesanan tidak boleh dihapus; array kosong berarti boleh. */
export function orderDeletionBlockers(facts: OrderDeletionFacts): OrderDeletionBlocker[] {
  const blockers: OrderDeletionBlocker[] = [];
  const add = (code: OrderDeletionBlockerCode) =>
    blockers.push({ code, message: ORDER_DELETION_MESSAGES[code] });

  if (facts.status !== "CANCELLED") add("NOT_CANCELLED");
  if (facts.paymentCount > 0) add("HAS_PAYMENT");
  if (facts.invoiceCount > 0) add("HAS_INVOICE");
  if (facts.partnerInvoiceCount > 0) add("HAS_PARTNER_INVOICE");

  return blockers;
}

/** Pesan gabungan untuk ditampilkan di UI/toast. */
export function orderDeletionMessage(blockers: OrderDeletionBlocker[]): string {
  return blockers.map((blocker) => blocker.message).join(" ");
}

const deletionSelect = {
  orderNo: true,
  status: true,
  _count: { select: { payments: true, invoiceLinks: true } },
  invoice: { select: { id: true } },
} satisfies Prisma.OrderSelect;

/**
 * Menghapus pesanan bila semua aturan terpenuhi.
 * Baris pesanan dikunci (`FOR UPDATE`) agar pembayaran yang dibuat bersamaan
 * tidak lolos dari pemeriksaan lalu ikut terhapus oleh cascade.
 */
export async function deleteOrder(orderId: string): Promise<{ orderNo: string }> {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE
    `;
    if (locked.length === 0) throw new ApiError(404, "Pesanan tidak ditemukan.");

    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: deletionSelect,
    });

    const blockers = orderDeletionBlockers({
      status: order.status,
      paymentCount: order._count.payments,
      invoiceCount: order.invoice ? 1 : 0,
      partnerInvoiceCount: order._count.invoiceLinks,
    });
    if (blockers.length > 0) {
      throw new ApiError(409, orderDeletionMessage(blockers), { blockers });
    }

    await tx.order.delete({ where: { id: orderId } });
    return { orderNo: order.orderNo };
  });
}
