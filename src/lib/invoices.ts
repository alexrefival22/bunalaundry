import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";
import { writeAudit } from "./audit";
import { nextDocNumber } from "./numbering";
import { getSettings, type AppSettings } from "./settings";
import { docPrefixes } from "./orders";
import { dueAmountFor, netPaid, paymentStatusFor } from "./pricing";
import { wibMonthKey, wibMonthRange } from "./format";
import type { SessionUser } from "./auth";
import { sendOrderNotification, type SendResult } from "./whatsapp";

/**
 * Invoice / nota pesanan.
 *
 * Setiap invoice menyimpan *snapshot* dokumen (JSON) pada saat diterbitkan:
 * nama bisnis, alamat, harga satuan, diskon, dan pajak dibekukan sehingga
 * dokumen lama tetap akurat walau tarif layanan atau pengaturan berubah.
 * Status pembayaran tetap dihitung langsung dari pesanan agar selalu terbaru.
 */

export type InvoiceSnapshot = {
  version: 1;
  invoiceNo: string;
  issuedAt: string;
  business: {
    name: string;
    tagline: string;
    phone: string;
    whatsapp: string;
    email: string;
    address: string;
    logoUrl: string;
    showLogo: boolean;
    accentColor: string;
    footer: string;
    terms: string;
    paymentInfo: string;
  };
  customer: {
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    code: string | null;
    partnerName: string | null;
  };
  order: {
    orderNo: string;
    type: string;
    receivedAt: string;
    estimatedDoneAt: string | null;
    completedAt: string | null;
    notes: string | null;
    cashier: string;
  };
  items: {
    name: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    discount: number;
    lineTotal: number;
    note: string | null;
    treatments: { name: string; quantity: number; total: number }[];
  }[];
  totals: {
    subtotal: number;
    itemDiscount: number;
    discountType: string | null;
    discountValue: number;
    discountAmount: number;
    discountReason: string | null;
    pickupFee: number;
    deliveryFee: number;
    additionalFee: number;
    taxRate: number;
    taxAmount: number;
    total: number;
  };
  payments: {
    receiptNo: string;
    paidAt: string;
    method: string;
    type: string;
    amount: number;
    reference: string | null;
    receivedBy: string;
  }[];
};

const invoiceOrderInclude = {
  customer: true,
  partner: true,
  createdBy: { select: { name: true } },
  items: {
    orderBy: { id: "asc" },
    include: { treatments: { orderBy: { id: "asc" } } },
  },
  payments: {
    orderBy: { paidAt: "asc" },
    include: { receivedBy: { select: { name: true } } },
  },
} satisfies Prisma.OrderInclude;

export type InvoiceOrder = Prisma.OrderGetPayload<{ include: typeof invoiceOrderInclude }>;

/** Membekukan isi dokumen pada saat invoice diterbitkan. */
export function buildInvoiceSnapshot(params: {
  invoiceNo: string;
  issuedAt: Date;
  order: InvoiceOrder;
  settings: AppSettings;
}): InvoiceSnapshot {
  const { invoiceNo, issuedAt, order, settings } = params;
  const customerName = order.customer?.name ?? order.partner?.name ?? "Pelanggan";
  return {
    version: 1,
    invoiceNo,
    issuedAt: issuedAt.toISOString(),
    business: {
      name: settings.businessName,
      tagline: settings.tagline,
      phone: settings.phone,
      whatsapp: settings.whatsapp,
      email: settings.email,
      address: settings.address,
      logoUrl: settings.logoUrl,
      showLogo: settings.invoiceLogoEnabled && Boolean(settings.logoUrl),
      accentColor: settings.invoiceAccent || "#1d68d8",
      footer: settings.invoiceFooter,
      terms: settings.invoiceTerms,
      paymentInfo: settings.paymentInfo,
    },
    customer: {
      name: customerName,
      phone: order.customer?.phone ?? order.partner?.phone ?? null,
      email: order.customer?.email ?? order.partner?.email ?? null,
      address: order.customer?.address ?? order.partner?.address ?? null,
      code: order.customer?.code ?? order.partner?.code ?? null,
      partnerName: order.partner?.name ?? null,
    },
    order: {
      orderNo: order.orderNo,
      type: order.type,
      receivedAt: order.receivedAt.toISOString(),
      estimatedDoneAt: order.estimatedDoneAt?.toISOString() ?? null,
      completedAt: order.completedAt?.toISOString() ?? null,
      notes: order.notes,
      cashier: order.createdBy.name,
    },
    items: order.items.map((item) => ({
      name: item.serviceName,
      unit: item.serviceUnit,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount,
      lineTotal: item.lineTotal,
      note: item.note,
      treatments: item.treatments.map((treatment) => ({
        name: treatment.name,
        quantity: treatment.quantity,
        total: treatment.total,
      })),
    })),
    totals: {
      subtotal: order.subtotal,
      itemDiscount: order.itemDiscount,
      discountType: order.discountType,
      discountValue: order.discountValue,
      discountAmount: order.discountAmount,
      discountReason: order.discountReason,
      pickupFee: order.pickupFee,
      deliveryFee: order.deliveryFee,
      additionalFee: order.additionalFee,
      taxRate: order.taxRate,
      taxAmount: order.taxAmount,
      total: order.total,
    },
    payments: order.payments.map((payment) => ({
      receiptNo: payment.receiptNo,
      paidAt: payment.paidAt.toISOString(),
      method: payment.method,
      type: payment.type,
      amount: payment.amount,
      reference: payment.reference,
      receivedBy: payment.receivedBy.name,
    })),
  };
}

/** Toleran terhadap data lama/rusak: mengembalikan null alih-alih melempar. */
export function parseInvoiceSnapshot(raw: string): InvoiceSnapshot | null {
  try {
    const parsed = JSON.parse(raw) as InvoiceSnapshot;
    if (!parsed || typeof parsed !== "object") return null;
    if (!Array.isArray(parsed.items) || !parsed.totals || !parsed.business) return null;
    if (!Array.isArray(parsed.payments)) parsed.payments = [];
    parsed.items = parsed.items.map((item) => ({
      ...item,
      treatments: Array.isArray(item.treatments) ? item.treatments : [],
    }));
    return parsed;
  } catch {
    return null;
  }
}



// ---------------------------------------------------------------- mutations

/**
 * Menerbitkan invoice untuk satu pesanan.
 * Satu pesanan hanya boleh memiliki satu invoice (unique orderId), sehingga
 * permintaan ganda dari dua kasir tetap aman.
 */
export async function issueInvoice(
  orderId: string,
  user: SessionUser,
  options: { sendNotification?: boolean; notes?: string | null } = {},
  meta: { ip?: string | null } = {},
) {
  const settings = await getSettings();
  const prefixes = docPrefixes(settings);

  let notification: SendResult | null = null;
  const invoice = await prisma.$transaction(
    async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: invoiceOrderInclude });
      if (!order) throw new ApiError(404, "Pesanan tidak ditemukan.");
      if (order.status === "CANCELLED") {
        throw new ApiError(409, "Pesanan sudah dibatalkan sehingga invoice tidak dapat dibuat.");
      }
      if (order.type === "PARTNER") {
        throw new ApiError(
          409,
          "Pesanan partner ditagih melalui Invoice Partner, bukan invoice retail.",
        );
      }

      const existing = await tx.invoice.findUnique({ where: { orderId } });
      if (existing) {
        throw new ApiError(409, `Invoice ${existing.invoiceNo} sudah diterbitkan untuk pesanan ini.`, {
          invoiceId: existing.id,
        });
      }

      const invoiceNo = await nextDocNumber(tx, "invoice", { prefixes });
      const issuedAt = new Date();
      const snapshot = buildInvoiceSnapshot({ invoiceNo, issuedAt, order, settings });

      const created = await tx.invoice.create({
        data: {
          invoiceNo,
          orderId,
          issuedAt,
          businessName: settings.businessName,
          businessPhone: settings.phone || null,
          businessAddress: settings.address || null,
          businessEmail: settings.email || null,
          logoUrl: settings.invoiceLogoEnabled ? settings.logoUrl || null : null,
          accentColor: settings.invoiceAccent || "#1d68d8",
          footerText: settings.invoiceFooter || null,
          paymentInfo: settings.paymentInfo || null,
          customerName: order.customer?.name ?? order.partner?.name ?? "Pelanggan",
          customerPhone: order.customer?.phone ?? order.partner?.phone ?? null,
          customerAddress: order.customer?.address ?? order.partner?.address ?? null,
          partnerName: order.partner?.name ?? null,
          notes: options.notes ?? null,
          terms: settings.invoiceTerms || null,
          snapshot: JSON.stringify(snapshot),
          createdById: user.id,
        },
      });
      if (options.sendNotification && settings.whatsappProvider === "gateway") {
        notification = await sendOrderNotification({ orderId, event: "INVOICE", userId: user.id, settings, tx });
      }
      return created;
    },
    { timeout: 20_000 },
  );

  await writeAudit({
    user,
    action: "invoice.create",
    entity: "Invoice",
    entityId: invoice.id,
    after: { invoiceNo: invoice.invoiceNo, orderId },
    ip: meta.ip,
  });

  if (options.sendNotification && settings.whatsappProvider !== "gateway") {
    notification = await sendOrderNotification({
      orderId,
      event: "INVOICE",
      userId: user.id,
      force: true,
      settings,
    });
  }

  return { invoice, notification };
}

/** Kirim ulang tautan invoice ke pelanggan/partner lewat WhatsApp. */
export async function sendInvoiceNotification(
  invoiceId: string,
  user: SessionUser,
  meta: { ip?: string | null } = {},
) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { id: true, invoiceNo: true, orderId: true },
  });
  if (!invoice) throw new ApiError(404, "Invoice tidak ditemukan.");

  const notification = await sendOrderNotification({
    orderId: invoice.orderId,
    event: "INVOICE",
    userId: user.id,
    force: true,
  });

  await writeAudit({
    user,
    action: "invoice.send",
    entity: "Invoice",
    entityId: invoice.id,
    after: { invoiceNo: invoice.invoiceNo, status: notification.status },
    ip: meta.ip,
  });

  return { notification, invoiceNo: invoice.invoiceNo };
}

// ---------------------------------------------------------------- queries

const invoiceViewInclude = {
  createdBy: { select: { name: true } },
  order: { include: invoiceOrderInclude },
} satisfies Prisma.InvoiceInclude;

export type InvoiceView = {
  invoice: Prisma.InvoiceGetPayload<{ include: typeof invoiceViewInclude }>;
  snapshot: InvoiceSnapshot | null;
  live: { paid: number; due: number; paymentStatus: string };
};

export async function getInvoiceView(id: string): Promise<InvoiceView | null> {
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: invoiceViewInclude });
  if (!invoice) return null;

  const paid = netPaid(invoice.order.payments);
  return {
    invoice,
    snapshot: parseInvoiceSnapshot(invoice.snapshot),
    live: {
      paid,
      due: dueAmountFor(invoice.order.total, paid),
      paymentStatus: paymentStatusFor(invoice.order.total, paid),
    },
  };
}

export type InvoiceListFilters = {
  q?: string;
  month?: string;
  status?: string;
  page?: number;
  pageSize?: number;
};

export async function listInvoices(filters: InvoiceListFilters) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 20));
  const where: Prisma.InvoiceWhereInput = {};

  const term = filters.q?.trim();
  if (term) {
    where.OR = [
      { invoiceNo: { contains: term, mode: "insensitive" } },
      { customerName: { contains: term, mode: "insensitive" } },
      { order: { orderNo: { contains: term, mode: "insensitive" } } },
    ];
  }

  if (filters.month && /^\d{4}-\d{2}$/.test(filters.month)) {
    const { start, end } = wibMonthRange(filters.month);
    where.issuedAt = { gte: start, lt: end };
  }

  if (filters.status === "PAID") where.order = { paymentStatus: "PAID" };
  else if (filters.status === "UNPAID") {
    where.order = { paymentStatus: { in: ["UNPAID", "PARTIAL"] }, status: { not: "CANCELLED" } };
  }

  const [rows, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      orderBy: { issuedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        invoiceNo: true,
        issuedAt: true,
        customerName: true,
        partnerName: true,
        order: {
          select: {
            id: true,
            orderNo: true,
            total: true,
            dueAmount: true,
            paymentStatus: true,
            status: true,
            type: true,
          },
        },
      },
    }),
    prisma.invoice.count({ where }),
  ]);

  return { rows, total, page, pageSize };
}

export async function invoiceSummary() {
  const { start, end } = wibMonthRange(wibMonthKey());

  const [total, monthRows, aggregate, unpaidCount] = await Promise.all([
    prisma.invoice.count(),
    prisma.invoice.findMany({
      where: { issuedAt: { gte: start, lt: end } },
      select: { order: { select: { total: true } } },
    }),
    prisma.order.aggregate({
      where: { invoice: { isNot: null }, status: { not: "CANCELLED" } },
      _sum: { total: true, dueAmount: true },
    }),
    prisma.invoice.count({
      where: { order: { paymentStatus: { in: ["UNPAID", "PARTIAL"] }, status: { not: "CANCELLED" } } },
    }),
  ]);

  return {
    total,
    monthCount: monthRows.length,
    monthValue: monthRows.reduce((sum, row) => sum + row.order.total, 0),
    invoicedValue: aggregate._sum.total ?? 0,
    outstanding: aggregate._sum.dueAmount ?? 0,
    unpaidCount,
  };
}
