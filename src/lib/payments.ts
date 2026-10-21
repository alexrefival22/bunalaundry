/**
 * Pembayaran (Payment) — query daftar, ringkasan, dan detail.
 * Refund disimpan sebagai nominal positif dengan type REFUND sehingga kas bersih
 * dihitung dengan `netPaid`.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { netPaid } from "./pricing";
import { wibDateKey, wibDayRange, wibMonthRange } from "./format";

export type PaymentFilters = {
  q?: string | null;
  method?: string | null;
  type?: string | null;
  page?: number;
  pageSize?: number;
  partnerId?: string | null;
};

export function paymentWhere(filters: PaymentFilters): Prisma.PaymentWhereInput {
  const where: Prisma.PaymentWhereInput = {};

  if (filters.partnerId) where.order = { partnerId: filters.partnerId };

  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { receiptNo: { contains: term } },
      { reference: { contains: term } },
      { order: { orderNo: { contains: term } } },
      { order: { customer: { name: { contains: term } } } },
      { partnerInvoice: { invoiceNo: { contains: term } } },
    ];
  }

  if (filters.method) where.method = filters.method;
  if (filters.type === "PAYMENT" || filters.type === "REFUND") where.type = filters.type;

  return where;
}

export async function listPayments(filters: PaymentFilters = {}) {
  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const pageSize = Math.min(Math.max(Math.trunc(filters.pageSize ?? 20), 1), 100);
  const where = paymentWhere(filters);

  const [rows, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        order: { select: { id: true, orderNo: true, customer: { select: { name: true } } } },
        partnerInvoice: { select: { id: true, invoiceNo: true } },
        receivedBy: { select: { id: true, name: true } },
      },
      orderBy: { paidAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.payment.count({ where }),
  ]);

  return { rows, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export type PaymentSummary = {
  todayNet: number;
  monthNet: number;
  todayCount: number;
  outstanding: number;
};

export async function paymentSummary(partnerId?: string | null): Promise<PaymentSummary> {
  const today = wibDayRange(wibDateKey());
  const month = wibMonthRange(wibDateKey().slice(0, 7));
  const scope: Prisma.PaymentWhereInput = partnerId ? { order: { partnerId } } : {};

  const [todayRows, monthRows, outstanding] = await Promise.all([
    prisma.payment.findMany({
      where: { ...scope, paidAt: { gte: today.start, lt: today.end } },
      select: { amount: true, type: true },
    }),
    prisma.payment.findMany({
      where: { ...scope, paidAt: { gte: month.start, lt: month.end } },
      select: { amount: true, type: true },
    }),
    prisma.order.aggregate({
      where: { status: { not: "CANCELLED" }, dueAmount: { gt: 0 }, ...(partnerId ? { partnerId } : {}) },
      _sum: { dueAmount: true },
    }),
  ]);

  return {
    todayNet: netPaid(todayRows),
    monthNet: netPaid(monthRows),
    todayCount: todayRows.length,
    outstanding: outstanding._sum.dueAmount ?? 0,
  };
}
