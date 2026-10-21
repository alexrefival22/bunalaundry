/**
 * Query helpers untuk daftar & ringkasan pesanan.
 * Dipisah dari `orders.ts` (mutasi) agar halaman server dan API berbagi filter
 * yang sama tanpa memuat logika transaksi.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ACTIVE_ORDER_STATUSES } from "./constants";
import { wibDateKey, wibDayRange, wibMonthRange } from "./format";

export type OrderFilters = {
  q?: string | null;
  status?: string | null;
  paymentStatus?: string | null;
  type?: string | null;
  page?: number;
  pageSize?: number;
  partnerId?: string | null;
};

export function orderWhere(filters: OrderFilters): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {};

  if (filters.partnerId) where.partnerId = filters.partnerId;

  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { orderNo: { contains: term } },
      { customer: { name: { contains: term } } },
      { customer: { phone: { contains: term } } },
      { partner: { name: { contains: term } } },
    ];
  }

  const status = filters.status?.trim();
  if (status === "active") where.status = { in: [...ACTIVE_ORDER_STATUSES] };
  else if (status === "unpaid") where.paymentStatus = { in: ["UNPAID", "PARTIAL"] };
  else if (status) where.status = status;

  if (filters.paymentStatus) where.paymentStatus = filters.paymentStatus;
  if (filters.type === "RETAIL" || filters.type === "PARTNER") where.type = filters.type;

  return where;
}

export type OrderSummary = {
  active: number;
  ready: number;
  today: number;
  monthRevenue: number;
  outstanding: number;
};

export async function orderSummary(partnerId?: string | null): Promise<OrderSummary> {
  const scope: Prisma.OrderWhereInput = partnerId ? { partnerId } : {};
  const today = wibDayRange(wibDateKey());
  const month = wibMonthRange(wibDateKey().slice(0, 7));

  const [active, ready, todayCount, revenue, outstanding] = await Promise.all([
    prisma.order.count({ where: { ...scope, status: { in: [...ACTIVE_ORDER_STATUSES] } } }),
    prisma.order.count({ where: { ...scope, status: "READY" } }),
    prisma.order.count({ where: { ...scope, receivedAt: { gte: today.start, lt: today.end } } }),
    prisma.order.aggregate({
      where: { ...scope, status: { not: "CANCELLED" }, receivedAt: { gte: month.start, lt: month.end } },
      _sum: { total: true },
    }),
    prisma.order.aggregate({
      where: { ...scope, status: { not: "CANCELLED" }, dueAmount: { gt: 0 } },
      _sum: { dueAmount: true },
    }),
  ]);

  return {
    active,
    ready,
    today: todayCount,
    monthRevenue: revenue._sum.total ?? 0,
    outstanding: outstanding._sum.dueAmount ?? 0,
  };
}
