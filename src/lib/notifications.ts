/**
 * Riwayat notifikasi WhatsApp (NotificationLog).
 *
 * Pesan yang dikirim saat mode simulasi tetap dicatat dengan status SIMULATED
 * supaya isi pesan bisa diaudit tanpa benar-benar mengirim data keluar.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { wibDateKey, wibDayRange } from "./format";

export type NotificationRow = {
  id: string;
  createdAt: Date;
  event: string;
  recipient: string;
  message: string;
  status: string;
  error: string | null;
  attempts: number;
  sentAt: Date | null;
  orderNo: string | null;
  orderId: string | null;
  partnerName: string | null;
};

export type NotificationListResult = {
  rows: NotificationRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type NotificationFilters = {
  q?: string | null;
  status?: string | null;
  event?: string | null;
  page?: number;
  pageSize?: number;
};

export type NotificationSummary = {
  total: number;
  sent: number;
  simulated: number;
  failed: number;
  pending: number;
  today: number;
};

const STATUSES = ["QUEUED", "UNKNOWN", "UNCERTAIN", "PENDING", "SENT", "FAILED", "SIMULATED"];

export function notificationWhere(
  filters: Pick<NotificationFilters, "q" | "status" | "event">,
): Prisma.NotificationLogWhereInput {
  const where: Prisma.NotificationLogWhereInput = {};
  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { recipient: { contains: term, mode: "insensitive" } },
      { message: { contains: term, mode: "insensitive" } },
      { order: { orderNo: { contains: term, mode: "insensitive" } } },
    ];
  }
  if (filters.status && STATUSES.includes(filters.status)) where.status = filters.status;
  if (filters.event?.trim()) where.event = filters.event.trim();
  return where;
}

export async function listNotifications(filters: NotificationFilters = {}): Promise<NotificationListResult> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 20, 1), 100);
  const where = notificationWhere(filters);

  const [rows, total] = await Promise.all([
    prisma.notificationLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        order: { select: { id: true, orderNo: true } },
        partner: { select: { name: true } },
      },
    }),
    prisma.notificationLog.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      event: row.event,
      recipient: row.recipient,
      message: row.message,
      status: row.status,
      error: row.error,
      attempts: row.attempts,
      sentAt: row.sentAt,
      orderNo: row.order?.orderNo ?? null,
      orderId: row.order?.id ?? null,
      partnerName: row.partner?.name ?? null,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function notificationSummary(): Promise<NotificationSummary> {
  const startOfDay = wibDayRange(wibDateKey()).start;
  const [grouped, today] = await Promise.all([
    prisma.notificationLog.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.notificationLog.count({ where: { createdAt: { gte: startOfDay } } }),
  ]);

  const counts = new Map(grouped.map((row) => [row.status, row._count._all]));
  const total = grouped.reduce((sum, row) => sum + row._count._all, 0);
  return {
    total,
    sent: counts.get("SENT") ?? 0,
    simulated: counts.get("SIMULATED") ?? 0,
    failed: counts.get("FAILED") ?? 0,
    pending: ["PENDING", "QUEUED", "UNKNOWN", "UNCERTAIN"].reduce((sum, status) => sum + (counts.get(status) ?? 0), 0),
    today,
  };
}
