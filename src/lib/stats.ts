import { prisma } from "./db";
import { ACTIVE_ORDER_STATUSES, type OrderStatus } from "./constants";
import { wibDateKey, wibDayRange, wibMonthKey, wibMonthRange } from "./format";

/**
 * Dashboard aggregates. Kept in one place so the dashboard page stays a pure
 * presentational component and the numbers can be reused by reports/tests.
 */
export type DashboardStats = {
  today: { dateKey: string; orders: number; completed: number; revenue: number; refunds: number };
  month: { monthKey: string; orders: number; revenue: number; refunds: number };
  activeOrders: number;
  readyCount: number;
  onHoldCount: number;
  pipeline: { status: OrderStatus; count: number }[];
  outstanding: { total: number; retail: number; partner: number; orders: number };
  partner: { active: number; total: number };
  customers: { total: number; newThisMonth: number };
};

async function paymentTotals(range: { start: Date; end: Date }): Promise<{ revenue: number; refunds: number }> {
  const [payments, refunds] = await Promise.all([
    prisma.payment.aggregate({
      where: { type: "PAYMENT", paidAt: { gte: range.start, lt: range.end } },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: { type: "REFUND", paidAt: { gte: range.start, lt: range.end } },
      _sum: { amount: true },
    }),
  ]);
  return { revenue: payments._sum.amount ?? 0, refunds: refunds._sum.amount ?? 0 };
}

export async function dashboardStats(): Promise<DashboardStats> {
  const dateKey = wibDateKey();
  const monthKey = wibMonthKey();
  const todayRange = wibDayRange(dateKey);
  const monthRange = wibMonthRange(monthKey);

  const [
    ordersToday,
    completedToday,
    ordersMonth,
    todayPayments,
    monthPayments,
    activeOrders,
    pipelineRows,
    outstandingRows,
    readyCount,
    onHoldCount,
    partnerCount,
    activePartnerCount,
    customerCount,
    newCustomers,
  ] = await Promise.all([
    prisma.order.count({ where: { receivedAt: { gte: todayRange.start, lt: todayRange.end } } }),
    prisma.order.count({
      where: { status: "COMPLETED", completedAt: { gte: todayRange.start, lt: todayRange.end } },
    }),
    prisma.order.count({ where: { receivedAt: { gte: monthRange.start, lt: monthRange.end } } }),
    paymentTotals(todayRange),
    paymentTotals(monthRange),
    prisma.order.count({ where: { status: { in: [...ACTIVE_ORDER_STATUSES] } } }),
    prisma.order.groupBy({
      by: ["status"],
      where: { status: { in: [...ACTIVE_ORDER_STATUSES] } },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["type"],
      where: { status: { not: "CANCELLED" }, paymentStatus: { notIn: ["PAID", "REFUNDED"] } },
      _sum: { dueAmount: true },
      _count: { _all: true },
    }),
    prisma.order.count({ where: { status: "READY" } }),
    prisma.order.count({ where: { status: "ON_HOLD" } }),
    prisma.partner.count(),
    prisma.partner.count({ where: { status: "ACTIVE" } }),
    prisma.customer.count(),
    prisma.customer.count({ where: { createdAt: { gte: monthRange.start, lt: monthRange.end } } }),
  ]);

  const pipelineCounts = new Map<string, number>();
  for (const row of pipelineRows) {
    pipelineCounts.set(row.status, row._count._all);
  }

  let retailOutstanding = 0;
  let partnerOutstanding = 0;
  let outstandingOrders = 0;
  for (const row of outstandingRows) {
    const sum = row._sum.dueAmount ?? 0;
    outstandingOrders += row._count._all;
    if (row.type === "PARTNER") partnerOutstanding += sum;
    else retailOutstanding += sum;
  }

  return {
    today: {
      dateKey,
      orders: ordersToday,
      completed: completedToday,
      revenue: todayPayments.revenue,
      refunds: todayPayments.refunds,
    },
    month: { monthKey, orders: ordersMonth, revenue: monthPayments.revenue, refunds: monthPayments.refunds },
    activeOrders,
    readyCount,
    onHoldCount,
    pipeline: ACTIVE_ORDER_STATUSES.map((status) => ({ status, count: pipelineCounts.get(status) ?? 0 })),
    outstanding: {
      total: retailOutstanding + partnerOutstanding,
      retail: retailOutstanding,
      partner: partnerOutstanding,
      orders: outstandingOrders,
    },
    partner: { active: activePartnerCount, total: partnerCount },
    customers: { total: customerCount, newThisMonth: newCustomers },
  };
}

export type RecentOrder = {
  id: string;
  orderNo: string;
  type: string;
  status: string;
  paymentStatus: string;
  total: number;
  dueAmount: number;
  receivedAt: Date;
  estimatedDoneAt: Date | null;
  customerName: string | null;
  partnerName: string | null;
};

/** Latest orders, used by the dashboard and the partner portal. */
export async function recentOrders(where: { partnerId?: string } = {}, take = 6): Promise<RecentOrder[]> {
  const rows = await prisma.order.findMany({
    where,
    orderBy: { receivedAt: "desc" },
    take,
    select: {
      id: true,
      orderNo: true,
      type: true,
      status: true,
      paymentStatus: true,
      total: true,
      dueAmount: true,
      receivedAt: true,
      estimatedDoneAt: true,
      customer: { select: { name: true } },
      partner: { select: { name: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    orderNo: row.orderNo,
    type: row.type,
    status: row.status,
    paymentStatus: row.paymentStatus,
    total: row.total,
    dueAmount: row.dueAmount,
    receivedAt: row.receivedAt,
    estimatedDoneAt: row.estimatedDoneAt,
    customerName: row.customer?.name ?? null,
    partnerName: row.partner?.name ?? null,
  }));
}

// ---------------------------------------------------------------- partner portal

export type PartnerPortalStats = {
  month: { monthKey: string; orders: number; billed: number; paid: number };
  activeOrders: number;
  outstandingAmount: number;
  creditLimit: number;
  creditUsed: number;
  invoices: { unpaid: number; unpaidAmount: number; paid: number };
  latestInvoices: {
    id: string;
    invoiceNo: string;
    periodStart: Date;
    periodEnd: Date;
    total: number;
    paidAmount: number;
    status: string;
    dueAt: Date;
  }[];
  profile: {
    code: string;
    name: string;
    category: string | null;
    picName: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    paymentTermDays: number;
    billingCycle: string;
    status: string;
  } | null;
};

/** Everything the partner portal summary needs, already scoped to one partner. */
export async function partnerPortalStats(partnerId: string): Promise<PartnerPortalStats> {
  const monthKey = wibMonthKey();
  const { start, end } = wibMonthRange(monthKey);

  const [partner, monthOrders, activeOrders, outstanding, invoiceRows, latestInvoices] = await Promise.all([
    prisma.partner.findUnique({ where: { id: partnerId } }),
    prisma.order.aggregate({
      where: { partnerId, receivedAt: { gte: start, lt: end }, status: { not: "CANCELLED" } },
      _count: { _all: true },
      _sum: { total: true, paidAmount: true },
    }),
    prisma.order.count({ where: { partnerId, status: { in: [...ACTIVE_ORDER_STATUSES] } } }),
    prisma.order.aggregate({
      where: { partnerId, status: { not: "CANCELLED" }, paymentStatus: { notIn: ["PAID", "REFUNDED"] } },
      _sum: { dueAmount: true },
    }),
    prisma.partnerInvoice.groupBy({
      by: ["status"],
      where: { partnerId },
      _count: { _all: true },
      _sum: { total: true, paidAmount: true },
    }),
    prisma.partnerInvoice.findMany({
      where: { partnerId },
      orderBy: { issuedAt: "desc" },
      take: 5,
      select: {
        id: true,
        invoiceNo: true,
        periodStart: true,
        periodEnd: true,
        total: true,
        paidAmount: true,
        status: true,
        dueAt: true,
      },
    }),
  ]);

  let unpaid = 0;
  let unpaidAmount = 0;
  let paid = 0;
  for (const row of invoiceRows) {
    if (row.status === "PAID") {
      paid += row._count._all;
      continue;
    }
    if (row.status === "VOID") continue;
    unpaid += row._count._all;
    unpaidAmount += (row._sum.total ?? 0) - (row._sum.paidAmount ?? 0);
  }

  const outstandingAmount = outstanding._sum.dueAmount ?? 0;

  return {
    month: {
      monthKey,
      orders: monthOrders._count._all,
      billed: monthOrders._sum.total ?? 0,
      paid: monthOrders._sum.paidAmount ?? 0,
    },
    activeOrders,
    outstandingAmount,
    creditLimit: partner?.creditLimit ?? 0,
    creditUsed: outstandingAmount,
    invoices: { unpaid, unpaidAmount, paid },
    latestInvoices,
    profile: partner
      ? {
          code: partner.code,
          name: partner.name,
          category: partner.category,
          picName: partner.picName,
          phone: partner.phone,
          email: partner.email,
          address: partner.address,
          paymentTermDays: partner.paymentTermDays,
          billingCycle: partner.billingCycle,
          status: partner.status,
        }
      : null,
  };
}