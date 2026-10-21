/**
 * Query khusus portal partner. Semua fungsi WAJIB menerima partnerId dari sesi
 * sehingga partner tidak pernah bisa melihat data partner lain.
 */
import { prisma } from "./db";
import { addDaysToKey, wibDateKey, wibDayRange, wibMonthKey, wibMonthRange } from "./format";
import { getPartnerInvoice, invoiceOutstanding, type PartnerInvoiceDetail } from "./partner-invoices";

export type PortalOrderRow = {
  id: string;
  orderNo: string;
  receivedAt: Date;
  completedAt: Date | null;
  status: string;
  paymentStatus: string;
  total: number;
  paidAmount: number;
  dueAmount: number;
  items: { name: string; quantity: number; unit: string; lineTotal: number }[];
  invoiceNo: string | null;
};

export type PortalOrderFilters = {
  status?: string | null;
  page?: number;
  pageSize?: number;
};

export async function portalOrders(
  partnerId: string,
  filters: PortalOrderFilters = {},
): Promise<{ rows: PortalOrderRow[]; total: number; page: number; pageSize: number; pageCount: number }> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 20, 1), 100);
  const where = {
    partnerId,
    ...(filters.status ? { status: filters.status } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { receivedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        orderNo: true,
        receivedAt: true,
        completedAt: true,
        status: true,
        paymentStatus: true,
        total: true,
        paidAmount: true,
        dueAmount: true,
        items: { select: { serviceName: true, quantity: true, serviceUnit: true, lineTotal: true } },
        invoice: { select: { invoiceNo: true } },
      },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      orderNo: row.orderNo,
      receivedAt: row.receivedAt,
      completedAt: row.completedAt,
      status: row.status,
      paymentStatus: row.paymentStatus,
      total: row.total,
      paidAmount: row.paidAmount,
      dueAmount: row.dueAmount,
      items: row.items.map((item) => ({
        name: item.serviceName,
        quantity: item.quantity,
        unit: item.serviceUnit,
        lineTotal: item.lineTotal,
      })),
      invoiceNo: row.invoice?.invoiceNo ?? null,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export type PortalInvoiceRow = {
  id: string;
  invoiceNo: string;
  periodStart: Date;
  periodEnd: Date;
  issuedAt: Date;
  dueAt: Date;
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  dueAmount: number;
  status: string;
  notes: string | null;
};

export async function portalInvoices(
  partnerId: string,
  filters: { status?: string | null; page?: number; pageSize?: number } = {},
): Promise<{ rows: PortalInvoiceRow[]; total: number; page: number; pageSize: number; pageCount: number }> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(Math.max(filters.pageSize ?? 20, 1), 100);
  const where = {
    partnerId,
    ...(filters.status ? { status: filters.status } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.partnerInvoice.findMany({
      where,
      orderBy: { issuedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.partnerInvoice.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      invoiceNo: row.invoiceNo,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      issuedAt: row.issuedAt,
      dueAt: row.dueAt,
      subtotal: row.subtotal,
      discount: row.discount,
      total: row.total,
      paidAmount: row.paidAmount,
      // Invoice VOID sudah dibatalkan sehingga sisanya bukan kewajiban partner;
      // menampilkannya sebagai sisa tagihan akan menggelembungkan total portal.
      dueAmount: invoiceOutstanding(row),
      status: row.status,
      notes: row.notes,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/**
 * Detail invoice partner untuk portal.
 *
 * `partnerId` wajib berasal dari sesi; invoice milik partner lain diperlakukan
 * seperti tidak ada (404) supaya id tidak bisa ditebak untuk melihat data orang
 * lain.
 */
export async function portalInvoiceDetail(
  partnerId: string,
  invoiceId: string,
): Promise<PartnerInvoiceDetail | null> {
  const detail = await getPartnerInvoice(invoiceId);
  if (!detail || detail.partner.id !== partnerId) return null;
  return detail;
}

export type PortalMonthRow = {
  monthKey: string;
  orders: number;
  billed: number;
  paid: number;
  outstanding: number;
};

/** Rekap N bulan terakhir (termasuk bulan berjalan) untuk portal partner. */
export async function portalMonthlyReport(partnerId: string, months = 6): Promise<PortalMonthRow[]> {
  const count = Math.min(Math.max(months, 1), 24);
  const currentKey = wibMonthKey();
  const keys: string[] = [];
  const [currentYear, currentMonth] = currentKey.split("-").map(Number);
  for (let index = count - 1; index >= 0; index -= 1) {
    const date = new Date(Date.UTC(currentYear, currentMonth - 1 - index, 1));
    keys.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }

  const start = wibMonthRange(keys[0]).start;
  const end = wibMonthRange(currentKey).end;

  const orders = await prisma.order.findMany({
    where: { partnerId, receivedAt: { gte: start, lt: end }, status: { not: "CANCELLED" } },
    select: { receivedAt: true, total: true, paidAmount: true, dueAmount: true },
  });

  const map = new Map<string, PortalMonthRow>(
    keys.map((monthKey) => [monthKey, { monthKey, orders: 0, billed: 0, paid: 0, outstanding: 0 }]),
  );

  for (const order of orders) {
    const entry = map.get(wibMonthKey(order.receivedAt));
    if (!entry) continue;
    entry.orders += 1;
    entry.billed += order.total;
    entry.paid += order.paidAmount;
    entry.outstanding += order.dueAmount;
  }

  return keys.map((key) => map.get(key)!);
}

/** Nilai pesanan harian untuk grafik ringkas di portal. */
export async function portalDailyRevenue(partnerId: string, days = 30): Promise<{ dateKey: string; total: number }[]> {
  const count = Math.min(Math.max(days, 1), 90);
  const todayKey = wibDateKey();
  const startKey = addDaysToKey(todayKey, -(count - 1));

  const orders = await prisma.order.findMany({
    where: {
      partnerId,
      status: { not: "CANCELLED" },
      receivedAt: { gte: wibDayRange(startKey).start, lt: wibDayRange(todayKey).end },
    },
    select: { receivedAt: true, total: true },
  });

  const map = new Map<string, number>();
  for (let index = 0; index < count; index += 1) map.set(addDaysToKey(startKey, index), 0);
  for (const order of orders) {
    const key = wibDateKey(order.receivedAt);
    if (map.has(key)) map.set(key, (map.get(key) ?? 0) + order.total);
  }

  return [...map.entries()].map(([dateKey, total]) => ({ dateKey, total }));
}
