/**
 * Laporan operasional & keuangan.
 *
 * Sumber angka:
 * - Pendapatan  = pembayaran bertipe PAYMENT pada `paidAt` (uang benar-benar masuk).
 * - Refund      = pembayaran bertipe REFUND pada `paidAt`.
 * - Pesanan     = Order pada `receivedAt`, tidak termasuk yang CANCELLED.
 * - Pengeluaran = Expense pada `date`.
 *
 * Semua tanggal memakai kalender WIB agar konsisten dengan halaman lain.
 */
import { prisma } from "./db";
import { ACTIVE_ORDER_STATUSES, ORDER_STATUSES } from "./constants";
import { addDaysToKey, percent, wibDateKey, wibDayRange, wibMonthKey } from "./format";

export type ReportRange = { from: string; to: string; start: Date; end: Date; days: number };

export type DailyPoint = { dateKey: string; revenue: number; refunds: number; orders: number };

export type ReportData = {
  range: { from: string; to: string; days: number };
  kpi: {
    revenue: number;
    refunds: number;
    netRevenue: number;
    expenses: number;
    profit: number;
    orders: number;
    completedOrders: number;
    activeOrders: number;
    cancelledOrders: number;
    averageOrderValue: number;
    newCustomers: number;
    paymentsCount: number;
    partnerRevenue: number;
    retailRevenue: number;
  };
  daily: DailyPoint[];
  byService: { name: string; quantity: number; revenue: number; share: number }[];
  byPartner: { partnerId: string | null; name: string; orders: number; revenue: number; outstanding: number }[];
  byPaymentMethod: { method: string; amount: number; count: number }[];
  byStatus: { status: string; label: string; count: number }[];
};

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Rentang default: awal bulan berjalan s/d hari ini. Maksimum 366 hari. */
export function resolveRange(from?: string | null, to?: string | null): ReportRange {
  const todayKey = wibDateKey();
  const monthKey = wibMonthKey();
  let fromKey = from && DATE_KEY.test(from) ? from : `${monthKey}-01`;
  let toKey = to && DATE_KEY.test(to) ? to : todayKey;

  if (fromKey > toKey) [fromKey, toKey] = [toKey, fromKey];

  const maxDays = 366;
  const startMs = wibDayRange(fromKey).start.getTime();
  const endMs = wibDayRange(toKey).end.getTime();
  let days = Math.round((endMs - startMs) / 86_400_000);
  if (days > maxDays) {
    fromKey = addDaysToKey(toKey, -(maxDays - 1));
    days = maxDays;
  }
  if (days < 1) days = 1;

  return {
    from: fromKey,
    to: toKey,
    start: wibDayRange(fromKey).start,
    end: wibDayRange(toKey).end,
    days,
  };
}

export function rangeLabel(range: ReportRange): string {
  return range.from === range.to ? range.from : `${range.from} – ${range.to}`;
}

export async function buildReport(from?: string | null, to?: string | null): Promise<ReportData> {
  const range = resolveRange(from, to);

  const [payments, orders, expenseRows, newCustomers] = await Promise.all([
    prisma.payment.findMany({
      where: { paidAt: { gte: range.start, lt: range.end } },
      select: { type: true, method: true, amount: true, paidAt: true },
    }),
    prisma.order.findMany({
      where: { receivedAt: { gte: range.start, lt: range.end } },
      select: {
        id: true,
        status: true,
        type: true,
        total: true,
        dueAmount: true,
        partnerId: true,
        receivedAt: true,
        partner: { select: { name: true } },
        items: { select: { serviceName: true, quantity: true, lineTotal: true } },
      },
    }),
    prisma.expense.findMany({
      where: { date: { gte: range.start, lt: range.end } },
      select: { amount: true },
    }),
    prisma.customer.count({ where: { createdAt: { gte: range.start, lt: range.end } } }),
  ]);

  let revenue = 0;
  let refunds = 0;
  let paymentsCount = 0;
  const methodTotals = new Map<string, { amount: number; count: number }>();
  const dailyMap = new Map<string, DailyPoint>();

  for (let index = 0; index < range.days; index += 1) {
    const key = addDaysToKey(range.from, index);
    dailyMap.set(key, { dateKey: key, revenue: 0, refunds: 0, orders: 0 });
  }

  for (const payment of payments) {
    const key = wibDateKey(payment.paidAt);
    const point = dailyMap.get(key);
    if (payment.type === "REFUND") {
      refunds += payment.amount;
      if (point) point.refunds += payment.amount;
      continue;
    }
    revenue += payment.amount;
    paymentsCount += 1;
    if (point) point.revenue += payment.amount;
    const method = methodTotals.get(payment.method) ?? { amount: 0, count: 0 };
    methodTotals.set(payment.method, { amount: method.amount + payment.amount, count: method.count + 1 });
  }

  let completedOrders = 0;
  let cancelledOrders = 0;
  let activeOrders = 0;
  let partnerRevenue = 0;
  let retailRevenue = 0;
  const statusCounts = new Map<string, number>();
  const serviceTotals = new Map<string, { quantity: number; revenue: number }>();
  const partnerTotals = new Map<
    string,
    { partnerId: string | null; name: string; orders: number; revenue: number; outstanding: number }
  >();

  for (const order of orders) {
    const point = dailyMap.get(wibDateKey(order.receivedAt));
    if (point) point.orders += 1;

    if (order.status === "CANCELLED") {
      cancelledOrders += 1;
    } else {
      if (order.status === "COMPLETED") completedOrders += 1;
      if (ACTIVE_ORDER_STATUSES.includes(order.status as (typeof ACTIVE_ORDER_STATUSES)[number])) activeOrders += 1;
      if (order.type === "PARTNER") partnerRevenue += order.total;
      else retailRevenue += order.total;

      for (const item of order.items) {
        const entry = serviceTotals.get(item.serviceName) ?? { quantity: 0, revenue: 0 };
        serviceTotals.set(item.serviceName, {
          quantity: entry.quantity + item.quantity,
          revenue: entry.revenue + item.lineTotal,
        });
      }

      const key = order.partnerId ?? "RETAIL";
      const entry = partnerTotals.get(key) ?? {
        partnerId: order.partnerId,
        name: order.partner?.name ?? "Pelanggan retail",
        orders: 0,
        revenue: 0,
        outstanding: 0,
      };
      partnerTotals.set(key, {
        ...entry,
        orders: entry.orders + 1,
        revenue: entry.revenue + order.total,
        outstanding: entry.outstanding + order.dueAmount,
      });
    }
    statusCounts.set(order.status, (statusCounts.get(order.status) ?? 0) + 1);
  }

  const expenses = expenseRows.reduce((sum, row) => sum + row.amount, 0);
  const netRevenue = revenue - refunds;
  const serviceTotal = [...serviceTotals.values()].reduce((sum, row) => sum + row.revenue, 0);
  const billableOrders = orders.filter((order) => order.status !== "CANCELLED").length;

  return {
    range: { from: range.from, to: range.to, days: range.days },
    kpi: {
      revenue,
      refunds,
      netRevenue,
      expenses,
      profit: netRevenue - expenses,
      orders: billableOrders,
      completedOrders,
      activeOrders,
      cancelledOrders,
      averageOrderValue: billableOrders ? Math.round(revenue / billableOrders) : 0,
      newCustomers,
      paymentsCount,
      partnerRevenue,
      retailRevenue,
    },
    daily: [...dailyMap.values()],
    byService: [...serviceTotals.entries()]
      .map(([name, row]) => ({
        name,
        quantity: Math.round(row.quantity * 100) / 100,
        revenue: row.revenue,
        share: percent(row.revenue, serviceTotal),
      }))
      .sort((a, b) => b.revenue - a.revenue),
    byPartner: [...partnerTotals.values()].sort((a, b) => b.revenue - a.revenue),
    byPaymentMethod: [...methodTotals.entries()]
      .map(([method, row]) => ({ method, amount: row.amount, count: row.count }))
      .sort((a, b) => b.amount - a.amount),
    byStatus: ORDER_STATUSES.map((status) => ({
      status,
      label: status,
      count: statusCounts.get(status) ?? 0,
    })).filter((row) => row.count > 0),
  };
}

/** Angka pembanding periode sebelumnya dengan panjang yang sama. */
export async function previousPeriodTotals(range: ReportRange): Promise<{ revenue: number; orders: number }> {
  const prevEnd = new Date(range.start.getTime() - 1);
  const prevStart = new Date(range.start.getTime() - range.days * 86_400_000);
  const [payments, orders] = await Promise.all([
    prisma.payment.aggregate({
      where: { type: "PAYMENT", paidAt: { gte: prevStart, lt: prevEnd } },
      _sum: { amount: true },
    }),
    prisma.order.count({
      where: { receivedAt: { gte: prevStart, lt: prevEnd }, status: { not: "CANCELLED" } },
    }),
  ]);
  return { revenue: payments._sum.amount ?? 0, orders };
}
