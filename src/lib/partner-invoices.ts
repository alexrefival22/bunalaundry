/**
 * Invoice rekap partner (satu dokumen untuk banyak pesanan partner).
 *
 * Nominal invoice dihitung dari sisa tagihan pesanan yang belum pernah
 * ditagihkan (`computePartnerInvoiceTotals`), lalu pembayaran invoice
 * dialokasikan kembali ke pesanan-pesanan tersebut secara FIFO sehingga
 * laporan penjualan per pesanan tetap akurat dan tidak dihitung dua kali.
 *
 * Setiap invoice juga menyimpan *snapshot* dokumen (JSON) saat diterbitkan:
 * identitas bisnis, data partner, dan baris pesanan dibekukan sehingga unduhan
 * ulang tetap sama walau partner/pengaturan berubah — termasuk setelah VOID
 * melepas baris pesanan. Status dan riwayat pembayaran tetap dibaca langsung
 * karena bertambah setelah invoice terbit.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";
import { writeAudit } from "./audit";
import { nextDocNumber, type DocPrefixes } from "./numbering";
import { getSettings, type AppSettings } from "./settings";
import { docPrefixes } from "./orders";
import { sendPartnerInvoiceNotification, type SendResult } from "./whatsapp";
import { computePartnerInvoiceTotals, dueAmountFor, netPaid, paymentStatusFor } from "./pricing";
import { formatIDR, wibMonthKey, wibMonthRange } from "./format";
import { PARTNER_INVOICE_STATUSES } from "./constants";
import type { SessionUser } from "./auth";
import type { partnerInvoiceSchema, partnerPaymentSchema } from "./validation";
import type { z } from "zod";

export type PartnerInvoiceInput = Omit<z.infer<typeof partnerInvoiceSchema>, "sendNotification"> & { sendNotification?: boolean };
export type PartnerPaymentInput = Omit<z.infer<typeof partnerPaymentSchema>, "sendNotification"> & { sendNotification?: boolean };

const DAY_MS = 86_400_000;

function isStatus(value: string | null | undefined): boolean {
  return Boolean(value) && PARTNER_INVOICE_STATUSES.includes(value as (typeof PARTNER_INVOICE_STATUSES)[number]);
}

export function isOverdue(invoice: { status: string; dueAt: Date }, now: Date = new Date()): boolean {
  return (invoice.status === "UNPAID" || invoice.status === "PARTIAL") && invoice.dueAt.getTime() < now.getTime();
}

/** Sisa tagihan sebuah invoice (tidak pernah negatif). */
export function invoiceDueAmount(invoice: { total: number; paidAmount: number }): number {
  return Math.max(0, invoice.total - invoice.paidAmount);
}

/**
 * Sisa tagihan yang masih menjadi kewajiban partner. Invoice VOID sudah
 * dibatalkan sehingga tidak boleh menambah outstanding walau `total` masih
 * tersimpan sebagai arsip dokumen.
 */
export function invoiceOutstanding(invoice: { status: string; total: number; paidAmount: number }): number {
  return invoice.status === "VOID" ? 0 : invoiceDueAmount(invoice);
}

/** Jatuh tempo = tanggal terbit + termin pembayaran partner (hari). */
export function dueDateFor(issuedAt: Date, paymentTermDays: number): Date {
  return new Date(issuedAt.getTime() + Math.max(0, paymentTermDays) * DAY_MS);
}

/** Nominal tiap pesanan yang ditagihkan: total dikurangi yang sudah dibayar. */
export function billableAmountFor(order: { total: number; paidAmount: number }): number {
  return Math.max(0, Math.round(order.total) - Math.max(0, Math.round(order.paidAmount)));
}

/**
 * Membagi diskon invoice ke tiap pesanan secara proporsional terhadap nominal
 * yang ditagihkan (sisa pembulatan dibebankan ke pesanan terakhir).
 *
 * Diskon dikurangkan dari total pesanan supaya sisa tagihan pesanan tetap
 * konsisten dengan invoice — kalau tidak, pesanan akan selamanya terlihat
 * "belum lunas" walau invoice-nya sudah dibayar.
 */
export function distributeDiscount(discount: number, weights: number[]): number[] {
  const amount = Math.max(0, Math.round(discount));
  const safeWeights = weights.map((weight) => Math.max(0, Math.round(weight)));
  const total = safeWeights.reduce((sum, weight) => sum + weight, 0);
  if (amount === 0 || total <= 0) return safeWeights.map(() => 0);

  const shares = safeWeights.map((weight) => Math.floor((amount * weight) / total));
  let remainder = amount - shares.reduce((sum, share) => sum + share, 0);
  for (let index = shares.length - 1; index >= 0 && remainder > 0; index -= 1) {
    shares[index] += 1;
    remainder -= 1;
  }
  return shares;
}

// ---------------------------------------------------------------- snapshot

/** Kop dokumen yang dibekukan saat invoice terbit. */
export type PartnerInvoiceBusinessSnapshot = {
  name: string;
  address: string;
  phone: string;
  email: string;
  accentColor: string;
  paymentInfo: string;
  terms: string;
  footer: string;
};

/** Identitas partner yang dibekukan (tanpa `id`; id tetap dipakai dari relasi). */
export type PartnerInvoicePartnerSnapshot = {
  code: string;
  name: string;
  picName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  paymentTermDays: number;
  billingCycle: string;
};

/**
 * Satu baris item pada dokumen invoice partner. Field detail (harga satuan,
 * diskon, berat, treatment) opsional supaya snapshot lama tetap terbaca.
 */
export type PartnerInvoiceLineItem = {
  serviceName: string;
  quantity: number;
  serviceUnit: string;
  lineTotal: number;
  unitPrice?: number;
  discount?: number;
  weightKg?: number | null;
  note?: string | null;
  treatments?: { name: string; quantity: number; price: number; total: number }[];
};

/** Satu baris pesanan pada dokumen invoice partner. */
export type PartnerInvoiceSnapshotOrder = {
  orderId: string;
  orderNo: string;
  receivedAt: string;
  status: string;
  paymentStatus: string;
  total: number;
  paidAmount: number;
  dueAmount: number;
  amount: number;
  items: PartnerInvoiceLineItem[];
};

export type PartnerInvoiceSnapshot = {
  version: 1;
  invoiceNo: string;
  issuedAt: string;
  periodStart: string;
  periodEnd: string;
  dueAt: string;
  notes: string | null;
  createdByName: string;
  business: PartnerInvoiceBusinessSnapshot;
  partner: PartnerInvoicePartnerSnapshot;
  totals: {
    subtotal: number;
    discount: number;
    total: number;
    /** Jenis diskon saat terbit (null untuk invoice lama yang selalu nominal). */
    discountType?: "PERCENT" | "FIXED" | null;
    /** Nilai mentah diskon: persen atau rupiah. */
    discountValue?: number;
  };
  orders: PartnerInvoiceSnapshotOrder[];
};

/** Kop dokumen dari pengaturan aplikasi (dipakai saat menerbitkan / fallback). */
export function partnerInvoiceBusinessFromSettings(settings: AppSettings): PartnerInvoiceBusinessSnapshot {
  return {
    name: settings.businessName,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    accentColor: settings.invoiceAccent || "#1d68d8",
    paymentInfo: settings.paymentInfo,
    terms: settings.invoiceTerms,
    footer: settings.invoiceFooter,
  };
}

/** Membekukan isi dokumen invoice partner pada saat diterbitkan. */
export function buildPartnerInvoiceSnapshot(params: {
  invoiceNo: string;
  issuedAt: Date;
  periodStart: Date;
  periodEnd: Date;
  dueAt: Date;
  notes: string | null;
  createdByName: string;
  business: PartnerInvoiceBusinessSnapshot;
  partner: PartnerInvoicePartnerSnapshot;
  totals: PartnerInvoiceSnapshot["totals"];
  orders: PartnerInvoiceSnapshotOrder[];
}): PartnerInvoiceSnapshot {
  return {
    version: 1,
    invoiceNo: params.invoiceNo,
    issuedAt: params.issuedAt.toISOString(),
    periodStart: params.periodStart.toISOString(),
    periodEnd: params.periodEnd.toISOString(),
    dueAt: params.dueAt.toISOString(),
    notes: params.notes,
    createdByName: params.createdByName,
    business: { ...params.business },
    partner: { ...params.partner },
    totals: {
      subtotal: params.totals.subtotal,
      discount: params.totals.discount,
      total: params.totals.total,
      discountType: params.totals.discountType ?? null,
      discountValue: params.totals.discountValue ?? params.totals.discount,
    },
    orders: params.orders.map((order) => ({
      orderId: order.orderId,
      orderNo: order.orderNo,
      receivedAt: order.receivedAt,
      status: order.status,
      paymentStatus: order.paymentStatus,
      total: order.total,
      paidAmount: order.paidAmount,
      dueAmount: order.dueAmount,
      amount: order.amount,
      items: order.items.map((item) => ({
        serviceName: item.serviceName,
        quantity: item.quantity,
        serviceUnit: item.serviceUnit,
        lineTotal: item.lineTotal,
        unitPrice: item.unitPrice ?? 0,
        discount: item.discount ?? 0,
        weightKg: item.weightKg ?? null,
        note: item.note ?? null,
        treatments: (item.treatments ?? []).map((treatment) => ({
          name: treatment.name,
          quantity: treatment.quantity,
          price: treatment.price,
          total: treatment.total,
        })),
      })),
    })),
  };
}

/**
 * Toleran terhadap data lama/rusak: mengembalikan null alih-alih melempar.
 * Invoice yang belum punya snapshot (diterbitkan sebelum kolom ini ada) tetap
 * dirender dari relasi live.
 */
export function parsePartnerInvoiceSnapshot(raw: string | null | undefined): PartnerInvoiceSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PartnerInvoiceSnapshot;
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.business || !parsed.partner || !parsed.totals) return null;
    if (!Array.isArray(parsed.orders)) return null;
    return {
      ...parsed,
      version: 1,
      notes: parsed.notes ?? null,
      orders: parsed.orders.map((order) => ({
        ...order,
        status: order.status ?? "COMPLETED",
        paymentStatus: order.paymentStatus ?? "UNPAID",
        items: Array.isArray(order.items) ? order.items : [],
      })),
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- queries

export type PartnerInvoiceFilters = {
  q?: string | null;
  status?: string | null;
  partnerId?: string | null;
  month?: string | null;
  page?: number;
  pageSize?: number;
};

export type PartnerInvoiceRow = {
  id: string;
  invoiceNo: string;
  partnerId: string;
  partnerName: string;
  partnerCode: string;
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
  orderCount: number;
  overdue: boolean;
  notes: string | null;
  createdByName: string;
};

export type PartnerInvoiceListResult = {
  rows: PartnerInvoiceRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export function partnerInvoiceWhere(
  filters: Pick<PartnerInvoiceFilters, "q" | "status" | "partnerId" | "month">,
): Prisma.PartnerInvoiceWhereInput {
  const where: Prisma.PartnerInvoiceWhereInput = {};
  if (filters.partnerId) where.partnerId = filters.partnerId;
  if (isStatus(filters.status)) where.status = filters.status as string;
  if (filters.month && /^\d{4}-\d{2}$/.test(filters.month)) {
    const range = wibMonthRange(filters.month);
    where.issuedAt = { gte: range.start, lt: range.end };
  }
  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { invoiceNo: { contains: term, mode: "insensitive" } },
      { notes: { contains: term, mode: "insensitive" } },
      { partner: { name: { contains: term, mode: "insensitive" } } },
    ];
  }
  return where;
}

export async function listPartnerInvoices(
  filters: PartnerInvoiceFilters = {},
): Promise<PartnerInvoiceListResult> {
  const page = Math.max(1, Math.trunc(filters.page ?? 1));
  const pageSize = Math.min(Math.max(Math.trunc(filters.pageSize ?? 20), 1), 100);
  const where = partnerInvoiceWhere(filters);

  const [rows, total] = await Promise.all([
    prisma.partnerInvoice.findMany({
      where,
      orderBy: { issuedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        partner: { select: { id: true, name: true, code: true } },
        createdBy: { select: { name: true } },
        _count: { select: { orders: true } },
      },
    }),
    prisma.partnerInvoice.count({ where }),
  ]);

  return {
    rows: rows.map((row) => ({
      id: row.id,
      invoiceNo: row.invoiceNo,
      partnerId: row.partnerId,
      partnerName: row.partner.name,
      partnerCode: row.partner.code,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      issuedAt: row.issuedAt,
      dueAt: row.dueAt,
      subtotal: row.subtotal,
      discount: row.discount,
      total: row.total,
      paidAmount: row.paidAmount,
      // Invoice VOID tidak menambah sisa tagihan, baik di tabel maupun di kartu
      // ringkasan (lihat partnerInvoiceSummary).
      dueAmount: invoiceOutstanding(row),
      status: row.status,
      orderCount: row._count.orders,
      overdue: isOverdue(row),
      notes: row.notes,
      createdByName: row.createdBy.name,
    })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export type PartnerInvoiceSummary = {
  total: number;
  unpaid: number;
  partial: number;
  paid: number;
  voided: number;
  outstanding: number;
  overdueCount: number;
  overdueAmount: number;
  paidThisMonth: number;
};

export async function partnerInvoiceSummary(): Promise<PartnerInvoiceSummary> {
  const month = wibMonthRange(wibMonthKey());
  const now = new Date();

  const [invoices, payments] = await Promise.all([
    prisma.partnerInvoice.findMany({ select: { status: true, total: true, paidAmount: true, dueAt: true } }),
    prisma.payment.findMany({
      where: { partnerInvoiceId: { not: null }, paidAt: { gte: month.start, lt: month.end } },
      select: { amount: true, type: true },
    }),
  ]);

  let outstanding = 0;
  let overdueCount = 0;
  let overdueAmount = 0;
  const counts: Record<string, number> = { UNPAID: 0, PARTIAL: 0, PAID: 0, VOID: 0 };

  for (const invoice of invoices) {
    counts[invoice.status] = (counts[invoice.status] ?? 0) + 1;
    // Invoice VOID dibatalkan: sisa tagihannya bukan kewajiban partner lagi,
    // jadi tidak boleh ikut menambah outstanding maupun tunggakan.
    if (invoice.status === "VOID") continue;
    const due = invoiceDueAmount(invoice);
    outstanding += due;
    if (isOverdue(invoice, now)) {
      overdueCount += 1;
      overdueAmount += due;
    }
  }

  return {
    total: invoices.length,
    unpaid: counts.UNPAID ?? 0,
    partial: counts.PARTIAL ?? 0,
    paid: counts.PAID ?? 0,
    voided: counts.VOID ?? 0,
    outstanding,
    overdueCount,
    overdueAmount,
    paidThisMonth: netPaid(payments),
  };
}

export type BillableOrder = {
  id: string;
  orderNo: string;
  receivedAt: Date;
  status: string;
  paymentStatus: string;
  total: number;
  paidAmount: number;
  dueAmount: number;
  itemCount: number;
};

/** Pesanan partner yang belum lunas dan belum pernah masuk invoice mana pun. */
export async function billableOrders(partnerId: string, from: Date, to: Date): Promise<BillableOrder[]> {
  const orders = await prisma.order.findMany({
    where: {
      partnerId,
      status: { not: "CANCELLED" },
      dueAmount: { gt: 0 },
      invoiceLinks: { none: {} },
      receivedAt: { gte: from, lte: to },
    },
    orderBy: { receivedAt: "asc" },
    select: {
      id: true,
      orderNo: true,
      receivedAt: true,
      status: true,
      paymentStatus: true,
      total: true,
      paidAmount: true,
      dueAmount: true,
      _count: { select: { items: true } },
    },
  });

  return orders.map((order) => ({
    id: order.id,
    orderNo: order.orderNo,
    receivedAt: order.receivedAt,
    status: order.status,
    paymentStatus: order.paymentStatus,
    total: order.total,
    paidAmount: order.paidAmount,
    dueAmount: order.dueAmount,
    itemCount: order._count.items,
  }));
}
// ---------------------------------------------------------------- mutations

/**
 * Menerbitkan invoice rekap untuk pesanan partner yang belum ditagihkan.
 * Bila `orderIds` dikirim, hanya pesanan itu yang dipakai (periode tetap
 * dicatat sebagai rentang dokumen).
 */
export async function createPartnerInvoice(
  input: PartnerInvoiceInput,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{
  id: string;
  invoiceNo: string;
  total: number;
  orderCount: number;
  notification: SendResult | null;
}> {
  const partner = await prisma.partner.findUnique({
    where: { id: input.partnerId },
    select: {
      id: true,
      code: true,
      name: true,
      picName: true,
      phone: true,
      email: true,
      address: true,
      status: true,
      paymentTermDays: true,
      billingCycle: true,
    },
  });
  if (!partner) throw new ApiError(404, "Partner tidak ditemukan.");
  if (partner.status !== "ACTIVE") {
    throw new ApiError(409, `Partner ${partner.name} sedang nonaktif sehingga invoice baru tidak dapat diterbitkan.`);
  }

  const { periodStart, periodEnd } = input;
  if (periodEnd.getTime() < periodStart.getTime()) {
    throw new ApiError(422, "Tanggal akhir periode harus setelah tanggal awal.");
  }
  if (periodEnd.getTime() - periodStart.getTime() > 366 * DAY_MS) {
    throw new ApiError(422, "Periode invoice maksimal satu tahun.");
  }

  const settings = await getSettings();
  const prefixes = docPrefixes(settings);
  const selectedIds = [...new Set(input.orderIds ?? [])];

  let notification: SendResult | null = null;
  const { invoice, billedCount } = await prisma.$transaction(
    async (tx) => {
      const orders = await tx.order.findMany({
        where: {
          partnerId: partner.id,
          status: { not: "CANCELLED" },
          dueAmount: { gt: 0 },
          invoiceLinks: { none: {} },
          ...(selectedIds.length > 0
            ? { id: { in: selectedIds } }
            : { receivedAt: { gte: periodStart, lte: periodEnd } }),
        },
        orderBy: { receivedAt: "asc" },
        select: {
          id: true,
          orderNo: true,
          receivedAt: true,
          status: true,
          paymentStatus: true,
          total: true,
          paidAmount: true,
          dueAmount: true,
          discountAmount: true,
          discountReason: true,
          items: {
            orderBy: { id: "asc" },
            select: {
              serviceName: true,
              quantity: true,
              serviceUnit: true,
              unitPrice: true,
              discount: true,
              lineTotal: true,
              weightKg: true,
              note: true,
              treatments: { select: { name: true, quantity: true, price: true, total: true } },
            },
          },
        },
      });

      if (orders.length === 0) {
        throw new ApiError(409, "Tidak ada pesanan partner yang dapat ditagih pada periode ini.");
      }
      if (selectedIds.length > 0 && orders.length !== selectedIds.length) {
        throw new ApiError(
          422,
          "Sebagian pesanan tidak dapat ditagih lagi (sudah pernah ditagih, dibatalkan, atau sudah lunas).",
        );
      }

      const totals = computePartnerInvoiceTotals(
        orders.map((order) => ({ total: order.total, paidAmount: order.paidAmount })),
        input.discount,
        input.discountType ?? null,
      );

      const issuedAt = new Date();
      const invoiceNo = await nextDocNumber(tx, "partnerInvoice", { prefixes, date: issuedAt });

      // Diskon invoice dibebankan proporsional ke pesanan agar sisa tagihan
      // pesanan tidak menggantung setelah invoice dibayar penuh.
      const shares = distributeDiscount(
        totals.discount,
        orders.map((order) => billableAmountFor(order)),
      );
      const snapshotOrders: PartnerInvoiceSnapshotOrder[] = [];
      for (const [index, order] of orders.entries()) {
        const share = shares[index] ?? 0;
        const netTotal = Math.max(0, order.total - share);
        if (share > 0) {
          await tx.order.update({
            where: { id: order.id },
            data: {
              total: netTotal,
              discountAmount: order.discountAmount + share,
              discountReason: order.discountReason ?? `Diskon invoice partner ${invoiceNo}`,
              dueAmount: dueAmountFor(netTotal, order.paidAmount),
              paymentStatus: paymentStatusFor(netTotal, order.paidAmount),
            },
          });
        }
        // Baris dokumen dibekukan setelah diskon dibebankan supaya angka di
        // invoice sama dengan tampilan layar saat diterbitkan.
        snapshotOrders.push({
          orderId: order.id,
          orderNo: order.orderNo,
          receivedAt: order.receivedAt.toISOString(),
          status: order.status,
          paymentStatus: paymentStatusFor(netTotal, order.paidAmount),
          total: netTotal,
          paidAmount: order.paidAmount,
          dueAmount: dueAmountFor(netTotal, order.paidAmount),
          amount: billableAmountFor(order),
          items: order.items.map((item) => ({
            serviceName: item.serviceName,
            quantity: item.quantity,
            serviceUnit: item.serviceUnit,
            unitPrice: item.unitPrice,
            discount: item.discount,
            lineTotal: item.lineTotal,
            weightKg: item.weightKg,
            note: item.note,
            treatments: item.treatments.map((treatment) => ({
              name: treatment.name,
              quantity: treatment.quantity,
              price: treatment.price,
              total: treatment.total,
            })),
          })),
        });
      }

      const dueAt = dueDateFor(issuedAt, partner.paymentTermDays);
      const snapshot = buildPartnerInvoiceSnapshot({
        invoiceNo,
        issuedAt,
        periodStart,
        periodEnd,
        dueAt,
        notes: input.notes ?? null,
        createdByName: actor.name,
        business: partnerInvoiceBusinessFromSettings(settings),
        partner: {
          code: partner.code,
          name: partner.name,
          picName: partner.picName,
          phone: partner.phone,
          email: partner.email,
          address: partner.address,
          paymentTermDays: partner.paymentTermDays,
          billingCycle: partner.billingCycle,
        },
        totals,
        orders: snapshotOrders,
      });

      const created = await tx.partnerInvoice.create({
        data: {
          invoiceNo,
          partnerId: partner.id,
          periodStart,
          periodEnd,
          subtotal: totals.subtotal,
          discount: totals.discount,
          discountType: totals.discountType,
          discountValue: totals.discountValue,
          total: totals.total,
          paidAmount: 0,
          status: totals.total <= 0 ? "PAID" : "UNPAID",
          issuedAt,
          dueAt,
          notes: input.notes ?? null,
          snapshot: JSON.stringify(snapshot),
          createdById: actor.id,
          orders: {
            create: orders.map((order) => ({ orderId: order.id, amount: billableAmountFor(order) })),
          },
        },
      });

      if (input.sendNotification !== false && settings.whatsappProvider === "gateway") {
        notification = await sendPartnerInvoiceNotification({ invoiceId: created.id, userId: actor.id, settings, tx });
      }
      return { invoice: created, billedCount: orders.length };
    },
    { timeout: 20_000 },
  );

  await writeAudit({
    user: actor,
    action: "partner-invoice.create",
    entity: "PartnerInvoice",
    entityId: invoice.id,
    after: {
      invoiceNo: invoice.invoiceNo,
      partner: partner.name,
      period: `${periodStart.toISOString().slice(0, 10)}…${periodEnd.toISOString().slice(0, 10)}`,
      subtotal: invoice.subtotal,
      discount: invoice.discount,
      total: invoice.total,
      orderCount: billedCount,
    },
    ip: meta.ip,
  });

  // Kegagalan notifikasi tidak boleh membatalkan invoice yang sudah terbit.
  try {
    if (input.sendNotification !== false && settings.whatsappProvider !== "gateway") notification = await sendPartnerInvoiceNotification({
      invoiceId: invoice.id,
      userId: actor.id,
      settings,
    });
  } catch (error) {
    console.error("[partner-invoices] notifikasi gagal:", error instanceof Error ? error.message : error);
    notification = { id: null, status: "FAILED", error: "Invoice tersimpan, tetapi notifikasi WhatsApp belum berhasil dibuat." };
  }

  return {
    id: invoice.id,
    invoiceNo: invoice.invoiceNo,
    total: invoice.total,
    orderCount: billedCount,
    notification,
  };
}

/**
 * Mencatat pembayaran invoice partner lalu mengalokasikannya ke pesanan
 * (FIFO berdasarkan tanggal pesanan) supaya status pembayaran pesanan ikut
 * terbarui dan pendapatan tidak dihitung dua kali.
 */
export async function recordPartnerInvoicePayment(
  invoiceId: string,
  input: PartnerPaymentInput,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string; paidAmount: number; dueAmount: number; status: string; receiptNo: string; receiptNos: string[]; notification: SendResult | null }> {
  const settings = await getSettings();
  const prefixes = docPrefixes(settings);
  const paidAt = input.paidAt ?? new Date();
  let notification: SendResult | null = null;

  const updated = await prisma.$transaction(
    async (tx) => {
      const invoice = await tx.partnerInvoice.findUnique({
        where: { id: invoiceId },
        include: {
          orders: {
            orderBy: { order: { receivedAt: "asc" } },
            include: {
              order: { select: { id: true, orderNo: true, total: true, paidAmount: true, dueAmount: true } },
            },
          },
        },
      });
      if (!invoice) throw new ApiError(404, "Invoice partner tidak ditemukan.");
      if (invoice.status === "VOID") {
        throw new ApiError(409, "Invoice sudah dibatalkan sehingga tidak dapat menerima pembayaran.");
      }
      if (invoice.status === "PAID") throw new ApiError(409, "Invoice sudah lunas.");

      const allocatable = invoice.orders.reduce((sum, link) => sum + Math.max(0, link.order.dueAmount), 0);
      const room = Math.min(invoiceDueAmount(invoice), allocatable);
      if (input.amount > room) {
        throw new ApiError(
          422,
          `Nominal melebihi sisa tagihan yang dapat dialokasikan (${formatIDR(room)}). ` +
            "Periksa apakah ada pesanan yang sudah dibayar melalui jalur lain.",
        );
      }

      let remaining = input.amount;
      const receiptNos: string[] = [];
      for (const link of invoice.orders) {
        if (remaining <= 0) break;
        const order = link.order;
        const allocation = Math.min(remaining, Math.max(0, order.dueAmount));
        if (allocation <= 0) continue;

        const receiptNo = await nextDocNumber(tx, "payment", { prefixes, date: paidAt });
        receiptNos.push(receiptNo);
        await tx.payment.create({
          data: {
            receiptNo,
            orderId: order.id,
            partnerInvoiceId: invoice.id,
            type: "PAYMENT",
            method: input.method,
            amount: allocation,
            reference: input.reference ?? null,
            note: input.note ?? null,
            paidAt,
            receivedById: actor.id,
          },
        });

        const orderPaid = order.paidAmount + allocation;
        await tx.order.update({
          where: { id: order.id },
          data: {
            paidAmount: orderPaid,
            dueAmount: dueAmountFor(order.total, orderPaid),
            paymentStatus: paymentStatusFor(order.total, orderPaid),
          },
        });

        remaining -= allocation;
      }

      const paidAmount = invoice.paidAmount + input.amount;
      if (!receiptNos.length || remaining > 0) throw new ApiError(422, "Pembayaran belum dapat dialokasikan ke pesanan invoice.");
      const invoiceUpdated = await tx.partnerInvoice.update({
        where: { id: invoice.id },
        data: { paidAmount, status: paidAmount >= invoice.total ? "PAID" : "PARTIAL" },
      });
      if (input.sendNotification && settings.whatsappProvider === "gateway") {
        notification = await sendPartnerInvoiceNotification({
          invoiceId, payment: { receiptNo: receiptNos[0], receiptNos, amount: input.amount, method: input.method },
          userId: actor.id, settings, tx,
        });
      }
      return { ...invoiceUpdated, receiptNos };
    },
    { timeout: 20_000 },
  );

  await writeAudit({
    user: actor,
    action: "partner-invoice.payment",
    entity: "PartnerInvoice",
    entityId: invoiceId,
    after: {
      invoiceNo: updated.invoiceNo,
      amount: input.amount,
      method: input.method,
      paidAmount: updated.paidAmount,
      status: updated.status,
    },
    ip: meta.ip,
  });

  if (input.sendNotification && settings.whatsappProvider !== "gateway") {
    try {
      notification = await sendPartnerInvoiceNotification({
        invoiceId, payment: { receiptNo: updated.receiptNos[0], receiptNos: updated.receiptNos, amount: input.amount, method: input.method },
        userId: actor.id, settings,
      });
    } catch {
      notification = { id: null, status: "FAILED", error: "Pembayaran invoice tersimpan, tetapi notifikasi WhatsApp belum berhasil dibuat." };
    }
  }

  return {
    id: updated.id,
    receiptNo: updated.receiptNos[0],
    receiptNos: updated.receiptNos,
    notification,
    paidAmount: updated.paidAmount,
    dueAmount: invoiceDueAmount(updated),
    status: updated.status,
  };
}
/**
 * Membatalkan invoice (VOID) selama belum ada pembayaran. Tautan pesanan
 * dihapus supaya pesanan bisa ditagihkan kembali pada invoice berikutnya.
 */
export async function voidPartnerInvoice(
  invoiceId: string,
  reason: string,
  actor: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<{ id: string; status: string }> {
  const invoice = await prisma.partnerInvoice.findUnique({
    where: { id: invoiceId },
    select: {
      id: true,
      invoiceNo: true,
      status: true,
      paidAmount: true,
      discount: true,
      orders: {
        select: {
          amount: true,
          order: { select: { id: true, total: true, paidAmount: true, discountAmount: true } },
        },
      },
    },
  });
  if (!invoice) throw new ApiError(404, "Invoice partner tidak ditemukan.");
  if (invoice.status === "VOID") throw new ApiError(409, "Invoice sudah dibatalkan sebelumnya.");
  if (invoice.paidAmount > 0) {
    throw new ApiError(409, "Invoice yang sudah menerima pembayaran tidak dapat dibatalkan.");
  }

  await prisma.$transaction(
    async (tx) => {
      // Diskon yang tadi dibebankan ke pesanan dikembalikan (proporsi sama).
      const shares = distributeDiscount(
        invoice.discount,
        invoice.orders.map((link) => link.amount),
      );
      for (const [index, link] of invoice.orders.entries()) {
        const share = shares[index] ?? 0;
        if (share <= 0) continue;
        const restoredTotal = link.order.total + share;
        await tx.order.update({
          where: { id: link.order.id },
          data: {
            total: restoredTotal,
            discountAmount: Math.max(0, link.order.discountAmount - share),
            dueAmount: dueAmountFor(restoredTotal, link.order.paidAmount),
            paymentStatus: paymentStatusFor(restoredTotal, link.order.paidAmount),
          },
        });
      }

      await tx.partnerInvoiceOrder.deleteMany({ where: { invoiceId } });
      await tx.partnerInvoice.update({ where: { id: invoiceId }, data: { status: "VOID" } });
    },
    { timeout: 20_000 },
  );

  await writeAudit({
    user: actor,
    action: "partner-invoice.void",
    entity: "PartnerInvoice",
    entityId: invoiceId,
    before: { status: invoice.status },
    after: { status: "VOID", reason, releasedOrders: invoice.orders.length },
    ip: meta.ip,
  });

  return { id: invoiceId, status: "VOID" };
}
export type PartnerInvoiceDetail = {
  invoice: {
    id: string;
    invoiceNo: string;
    partnerId: string;
    periodStart: Date;
    periodEnd: Date;
    issuedAt: Date;
    dueAt: Date;
    subtotal: number;
    discount: number;
    /** Jenis diskon invoice; null untuk invoice lama yang selalu nominal. */
    discountType: "PERCENT" | "FIXED" | null;
    /** Nilai mentah diskon: persen atau rupiah. */
    discountValue: number;
    total: number;
    paidAmount: number;
    status: string;
    notes: string | null;
    createdByName: string;
  };
  partner: {
    id: string;
    code: string;
    name: string;
    picName: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    paymentTermDays: number;
    billingCycle: string;
  };
  orders: {
    id: string;
    orderNo: string;
    receivedAt: Date;
    status: string;
    paymentStatus: string;
    total: number;
    paidAmount: number;
    dueAmount: number;
    amount: number;
    items: PartnerInvoiceLineItem[];
  }[];
  payments: {
    id: string;
    receiptNo: string;
    paidAt: Date;
    method: string;
    amount: number;
    reference: string | null;
    note: string | null;
    receivedByName: string;
    orderNo: string | null;
  }[];
  dueAmount: number;
  overdue: boolean;
  /** Snapshot dokumen saat terbit; null untuk invoice lama sebelum kolom ini ada. */
  snapshot: PartnerInvoiceSnapshot | null;
};

export async function getPartnerInvoice(id: string): Promise<PartnerInvoiceDetail | null> {
  const invoice = await prisma.partnerInvoice.findUnique({
    where: { id },
    include: {
      partner: {
        select: {
          id: true,
          code: true,
          name: true,
          picName: true,
          phone: true,
          email: true,
          address: true,
          paymentTermDays: true,
          billingCycle: true,
        },
      },
      createdBy: { select: { name: true } },
      orders: {
        orderBy: { order: { receivedAt: "asc" } },
        include: {
          order: {
            select: {
              id: true,
              orderNo: true,
              receivedAt: true,
              status: true,
              paymentStatus: true,
              total: true,
              paidAmount: true,
              dueAmount: true,
              items: {
                select: {
                  serviceName: true,
                  quantity: true,
                  serviceUnit: true,
                  unitPrice: true,
                  discount: true,
                  lineTotal: true,
                  weightKg: true,
                  note: true,
                  treatments: { select: { name: true, quantity: true, price: true, total: true } },
                },
              },
            },
          },
        },
      },
      payments: {
        orderBy: { paidAt: "desc" },
        include: { receivedBy: { select: { name: true } }, order: { select: { orderNo: true } } },
      },
    },
  });

  if (!invoice) return null;

  const snapshot = parsePartnerInvoiceSnapshot(invoice.snapshot);

  // Nominal & identitas dokumen diambil dari snapshot bila ada; status dan
  // pembayaran tetap live karena bertambah setelah invoice terbit.
  const totals = snapshot?.totals ?? {
    subtotal: invoice.subtotal,
    discount: invoice.discount,
    total: invoice.total,
    discountType: (invoice.discountType as "PERCENT" | "FIXED" | null) ?? null,
    discountValue: invoice.discountValue || invoice.discount,
  };

  const invoiceBlock = {
    id: invoice.id,
    invoiceNo: snapshot?.invoiceNo ?? invoice.invoiceNo,
    partnerId: invoice.partnerId,
    periodStart: snapshot ? new Date(snapshot.periodStart) : invoice.periodStart,
    periodEnd: snapshot ? new Date(snapshot.periodEnd) : invoice.periodEnd,
    issuedAt: snapshot ? new Date(snapshot.issuedAt) : invoice.issuedAt,
    dueAt: snapshot ? new Date(snapshot.dueAt) : invoice.dueAt,
    subtotal: totals.subtotal,
    discount: totals.discount,
    discountType: totals.discountType ?? null,
    discountValue: totals.discountValue ?? totals.discount,
    total: totals.total,
    paidAmount: invoice.paidAmount,
    status: invoice.status,
    notes: snapshot ? snapshot.notes : invoice.notes,
    createdByName: snapshot?.createdByName ?? invoice.createdBy.name,
  };

  return {
    invoice: invoiceBlock,
    partner: snapshot ? { ...invoice.partner, ...snapshot.partner } : invoice.partner,
    orders: snapshot
      ? snapshot.orders.map((order) => ({
          id: order.orderId,
          orderNo: order.orderNo,
          receivedAt: new Date(order.receivedAt),
          status: order.status,
          paymentStatus: order.paymentStatus,
          total: order.total,
          paidAmount: order.paidAmount,
          dueAmount: order.dueAmount,
          amount: order.amount,
          items: order.items,
        }))
      : invoice.orders.map((link) => ({
          id: link.order.id,
          orderNo: link.order.orderNo,
          receivedAt: link.order.receivedAt,
          status: link.order.status,
          paymentStatus: link.order.paymentStatus,
          total: link.order.total,
          paidAmount: link.order.paidAmount,
          dueAmount: link.order.dueAmount,
          amount: link.amount,
          items: link.order.items,
        })),
    payments: invoice.payments.map((payment) => ({
      id: payment.id,
      receiptNo: payment.receiptNo,
      paidAt: payment.paidAt,
      method: payment.method,
      amount: payment.amount,
      reference: payment.reference,
      note: payment.note,
      receivedByName: payment.receivedBy.name,
      orderNo: payment.order?.orderNo ?? null,
    })),
    // Invoice VOID tidak punya sisa tagihan: pesanannya sudah dilepas dan akan
    // ditagihkan lewat invoice pengganti.
    dueAmount: invoiceOutstanding({ status: invoice.status, total: invoiceBlock.total, paidAmount: invoice.paidAmount }),
    overdue: isOverdue(invoice),
    snapshot,
  };
}

/**
 * Kop dokumen yang dipakai halaman/PDF: snapshot bila ada (arsip tetap akurat),
 * selain itu pengaturan bisnis terbaru untuk invoice lama tanpa snapshot.
 */
export function partnerInvoiceBusiness(
  detail: Pick<PartnerInvoiceDetail, "snapshot">,
  settings: AppSettings,
): PartnerInvoiceBusinessSnapshot {
  return detail.snapshot?.business ?? partnerInvoiceBusinessFromSettings(settings);
}
