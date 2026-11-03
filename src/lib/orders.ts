import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";
import { writeAudit } from "./audit";
import { nextCode, nextDocNumber, type DocPrefixes } from "./numbering";
import { getSettings, type AppSettings } from "./settings";
import {
  computeOrderTotals,
  dueAmountFor,
  netPaid,
  paymentStatusFor,
  validateDiscount,
  type DiscountType,
} from "./pricing";
import type { SessionUser } from "./auth";
import { formatIDR } from "./format";
import { ORDER_STATUS_LABELS, canTransition, type OrderStatus } from "./constants";
import { billedOrderEditBlocker } from "./order-edit";
import { sendOrderNotification, type SendResult } from "./whatsapp";
import type { orderCreateSchema, orderItemSchema, orderUpdateSchema } from "./validation";
import type { z } from "zod";

type Tx = Prisma.TransactionClient;

export type OrderItemInput = z.infer<typeof orderItemSchema>;
export type CreateOrderInput = z.infer<typeof orderCreateSchema>;
export type UpdateOrderInput = z.infer<typeof orderUpdateSchema>;

const CANCELLED = "CANCELLED";
const COMPLETED = "COMPLETED";

export function docPrefixes(settings: AppSettings): DocPrefixes {
  return { order: settings.orderPrefix, invoice: settings.invoicePrefix };
}

/**
 * Resolves the authoritative unit price for every line.
 * Partner orders always use the negotiated partner price list, retail orders use
 * the catalogue price; a manual override is only possible for users able to edit
 * orders and is written to the audit log.
 */
async function resolvePrices(
  tx: Tx,
  ctx: { partnerId: string | null; items: OrderItemInput[]; canOverride: boolean; actor: string },
): Promise<OrderItemInput[]> {
  const serviceIds = [...new Set(ctx.items.map((item) => item.serviceId).filter(Boolean))] as string[];
  const services = serviceIds.length
    ? await tx.service.findMany({ where: { id: { in: serviceIds } } })
    : [];
  const serviceMap = new Map(services.map((service) => [service.id, service]));

  const partnerPrices =
    ctx.partnerId && serviceIds.length
      ? await tx.partnerServicePrice.findMany({
          where: { partnerId: ctx.partnerId, serviceId: { in: serviceIds } },
        })
      : [];
  const partnerPriceMap = new Map(partnerPrices.map((row) => [row.serviceId, row.price]));

  const resolved: OrderItemInput[] = [];

  for (const item of ctx.items) {
    if (!item.serviceId) {
      if (!ctx.canOverride) {
        throw new ApiError(403, "Item bebas tanpa layanan katalog hanya dapat dibuat oleh Admin/Owner.");
      }
      resolved.push(item);
      continue;
    }

    const service = serviceMap.get(item.serviceId);
    if (!service) throw new ApiError(422, `Layanan tidak ditemukan (id ${item.serviceId}).`);
    if (!service.active) throw new ApiError(422, `Layanan ${service.name} sedang tidak aktif.`);

    const partnerPrice = partnerPriceMap.get(service.id);
    let unitPrice = partnerPrice ?? service.price;

    if (partnerPrice === undefined && item.unitPrice !== service.price) {
      if (!ctx.canOverride) {
        throw new ApiError(
          403,
          `Harga layanan ${service.name} tidak dapat diubah. Harga katalog ${formatIDR(service.price)}.`,
        );
      }
      unitPrice = item.unitPrice;
      await writeAudit({
        actorName: ctx.actor,
        action: "order.price_override",
        entity: "Service",
        entityId: service.id,
        before: { price: service.price },
        after: { price: item.unitPrice, serviceName: service.name },
      });
    }

    resolved.push({
      ...item,
      serviceName: service.name,
      serviceUnit: service.unit,
      categoryId: item.categoryId ?? null,
      unitPrice,
    });
  }

  return resolved;
}

async function resolveCustomer(
  tx: Tx,
  input: CreateOrderInput,
  docPrefix: DocPrefixes,
): Promise<string | null> {
  if (input.customerId) {
    const customer = await tx.customer.findUnique({ where: { id: input.customerId } });
    if (!customer) throw new ApiError(422, "Pelanggan tidak ditemukan.");
    if (input.customerPhone && customer.phone !== input.customerPhone) {
      await tx.customer.update({ where: { id: customer.id }, data: { phone: input.customerPhone } });
    }
    return customer.id;
  }
  if (!input.customerName) return null;
  const code = await nextCode(tx, "customer", docPrefix);
  const customer = await tx.customer.create({
    data: { code, name: input.customerName, phone: input.customerPhone ?? null },
  });
  return customer.id;
}

/** Recomputes paid amount, payment status and outstanding balance of an order. */
export async function recalcOrderPayment(tx: Tx, orderId: string): Promise<void> {
  const order = await tx.order.findUnique({ where: { id: orderId }, include: { payments: true } });
  if (!order) return;
  const paid = netPaid(order.payments);
  const status =
    order.paymentStatus === "REFUNDED" && paid <= 0 ? "REFUNDED" : paymentStatusFor(order.total, paid);
  await tx.order.update({
    where: { id: orderId },
    data: { paidAmount: Math.max(0, paid), dueAmount: dueAmountFor(order.total, paid), paymentStatus: status },
  });
}

/** Server-side pricing: validate the discount, then compute every total. */
function priceOrder(params: {
  items: OrderItemInput[];
  discountType: DiscountType | null | undefined;
  discountValue: number;
  pickupFee: number;
  deliveryFee: number;
  additionalFee: number;
  taxRate: number;
  role: string;
  settings: AppSettings;
}) {
  const toPricingItems = (items: OrderItemInput[]) =>
    items.map((item) => ({
      serviceId: item.serviceId ?? null,
      categoryId: item.categoryId ?? null,
      serviceName: item.serviceName,
      serviceUnit: item.serviceUnit,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount,
      weightKg: item.weightKg,
      note: item.note,
      treatments: item.treatments.map((treatment) => ({
        treatmentId: treatment.treatmentId ?? null,
        name: treatment.name,
        price: treatment.price,
        quantity: treatment.quantity,
      })),
    }));

  const fees = {
    pickupFee: params.pickupFee,
    deliveryFee: params.deliveryFee,
    additionalFee: params.additionalFee,
    taxRate: params.taxRate,
  };

  const base = computeOrderTotals({ items: toPricingItems(params.items), ...fees });
  const validation = validateDiscount({
    subtotal: base.subtotal,
    type: params.discountType,
    value: params.discountValue,
    role: params.role,
    policy: { maxPercent: 100, ownerApprovalPercent: params.settings.ownerApprovalDiscountPercent },
  });
  if (!validation.ok) throw new ApiError(422, validation.error);

  const totals = computeOrderTotals({
    items: toPricingItems(params.items),
    discount: validation.amount > 0
      ? { type: params.discountType ?? null, value: params.discountValue }
      : { type: null, value: 0 },
    ...fees,
  });

  return { totals, requiresApproval: validation.requiresApproval };
}

async function createPaymentRecord(
  tx: Tx,
  params: {
    orderId?: string | null;
    partnerInvoiceId?: string | null;
    amount: number;
    method: string;
    reference?: string | null;
    note?: string | null;
    paidAt?: Date | null;
    type?: string;
    userId: string;
    docPrefix: DocPrefixes;
  },
) {
  const receiptNo = await nextDocNumber(tx, "payment", { prefixes: params.docPrefix });
  return tx.payment.create({
    data: {
      receiptNo,
      orderId: params.orderId ?? null,
      partnerInvoiceId: params.partnerInvoiceId ?? null,
      amount: Math.abs(Math.round(params.amount)),
      method: params.method,
      reference: params.reference ?? null,
      note: params.note ?? null,
      paidAt: params.paidAt ?? new Date(),
      type: params.type ?? "PAYMENT",
      receivedById: params.userId,
    },
  });
}

export const orderInclude = {
  customer: true,
  partner: true,
  createdBy: { select: { id: true, name: true } },
  items: { include: { treatments: true } },
  statusHistory: {
    include: { changedBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  },
  payments: {
    include: { receivedBy: { select: { id: true, name: true } } },
    orderBy: { paidAt: "asc" },
  },
  invoice: true,
  // Dipakai untuk menonaktifkan tombol hapus permanen (pesanan yang sudah
  // ditagihkan ke partner tidak boleh hilang) dan mengunci perubahan nominal.
  invoiceLinks: { select: { invoiceId: true, invoice: { select: { invoiceNo: true } } } },
  notifications: { orderBy: { createdAt: "desc" }, take: 20 },
} satisfies Prisma.OrderInclude;

export type FullOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export async function getOrder(id: string): Promise<FullOrder | null> {
  return prisma.order.findUnique({ where: { id }, include: orderInclude });
}

export async function listOrders(
  filters: Prisma.OrderWhereInput,
  options: { take?: number; skip?: number } = {},
) {
  const [rows, count] = await Promise.all([
    prisma.order.findMany({
      where: filters,
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        partner: { select: { id: true, name: true, code: true } },
        items: { select: { id: true, quantity: true, serviceUnit: true } },
        invoice: { select: { id: true, invoiceNo: true } },
      },
      orderBy: { receivedAt: "desc" },
      take: options.take ?? 25,
      skip: options.skip ?? 0,
    }),
    prisma.order.count({ where: filters }),
  ]);
  return { rows, count };
}
export async function createOrder(
  input: CreateOrderInput,
  user: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<CreateOrderResult> {
  const settings = await getSettings();
  const docPrefix = docPrefixes(settings);
  const canOverride = user.role === "OWNER" || user.role === "ADMIN";

  let notification: SendResult | null = null;
  let paymentNotification: SendResult | null = null;
  const created = await prisma.$transaction(
    async (tx) => {
      let partnerId: string | null = null;
      let partnerName = "";
      let creditLimit = 0;

      if (input.type === "PARTNER") {
        const partner = await tx.partner.findUnique({ where: { id: input.partnerId! } });
        if (!partner) throw new ApiError(422, "Partner tidak ditemukan.");
        if (partner.status !== "ACTIVE") throw new ApiError(422, `Partner ${partner.name} sedang tidak aktif.`);
        partnerId = partner.id;
        partnerName = partner.name;
        creditLimit = partner.creditLimit;
      }

      // Batch intake opsional: pesanan partner boleh ditautkan ke barang yang masuk
      // lewat modul operasional partner agar riwayat batch tetap lengkap.
      let intakeBatchId: string | null = null;
      if (input.intakeBatchId) {
        if (input.type !== "PARTNER") {
          throw new ApiError(422, "Pesanan dari batch intake harus bertipe partner.");
        }
        const batch = await tx.intakeBatch.findUnique({
          where: { id: input.intakeBatchId },
          select: { id: true, partnerId: true },
        });
        if (!batch) throw new ApiError(422, "Batch intake tidak ditemukan.");
        if (batch.partnerId !== partnerId) {
          throw new ApiError(422, "Batch intake bukan milik partner pesanan ini.");
        }
        intakeBatchId = batch.id;
      }

      const items = await resolvePrices(tx, {
        partnerId,
        items: input.items,
        canOverride,
        actor: user.name,
      });
      const customerId = input.type === "RETAIL" ? await resolveCustomer(tx, input, docPrefix) : null;

      const priced = priceOrder({
        items,
        discountType: input.discountType,
        discountValue: input.discountValue,
        pickupFee: input.pickupFee,
        deliveryFee: input.deliveryFee,
        additionalFee: input.additionalFee,
        taxRate: input.taxRate,
        role: user.role,
        settings,
      });
      const totals = priced.totals;

      let internalNotes = input.internalNotes ?? null;
      if (partnerId && creditLimit > 0) {
        const aggregate = await tx.order.aggregate({
          where: { partnerId, status: { notIn: [CANCELLED] } },
          _sum: { dueAmount: true },
        });
        const outstanding = (aggregate._sum.dueAmount ?? 0) + totals.total;
        if (outstanding > creditLimit) {
          const message = `Tagihan belum dibayar ${partnerName} menjadi ${formatIDR(outstanding)}, melebihi limit kredit ${formatIDR(creditLimit)}.`;
          if (!canOverride) throw new ApiError(409, message);
          internalNotes = [internalNotes, `[PERINGATAN LIMIT KREDIT] ${message}`].filter(Boolean).join("\n");
        }
      }

      const order = await tx.order.create({
        data: {
          orderNo: await nextDocNumber(tx, "order", { prefixes: docPrefix }),
          type: input.type,
          customerId,
          partnerId,
          intakeBatchId,
          status: "RECEIVED",
          paymentStatus: paymentStatusFor(totals.total, 0),
          receivedAt: new Date(),
          estimatedDoneAt: input.estimatedDoneAt ?? (await defaultEstimate(tx, items)),
          subtotal: totals.subtotal,
          itemDiscount: totals.itemDiscount,
          discountType: input.discountType ?? null,
          discountValue: input.discountType ? Math.round(input.discountValue) : 0,
          discountAmount: totals.discountAmount,
          discountReason: input.discountReason ?? null,
          discountApprovedById: priced.requiresApproval ? user.id : null,
          pickupFee: totals.pickupFee,
          deliveryFee: totals.deliveryFee,
          additionalFee: totals.additionalFee,
          taxRate: totals.taxRate,
          taxAmount: totals.taxAmount,
          total: totals.total,
          paidAmount: 0,
          dueAmount: totals.total,
          notes: input.notes ?? null,
          internalNotes,
          createdById: user.id,
          items: {
            create: totals.items.map((item) => ({
              serviceId: item.serviceId,
              categoryId: item.categoryId,
              serviceName: item.serviceName,
              serviceUnit: item.serviceUnit,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discount: item.discount,
              lineTotal: item.lineTotal,
              weightKg: item.weightKg ?? null,
              note: item.note,
              treatments: {
                create: item.treatments.map((treatment) => ({
                  treatmentId: treatment.treatmentId,
                  name: treatment.name,
                  price: treatment.price,
                  quantity: treatment.quantity,
                  total: treatment.total,
                })),
              },
            })),
          },
          statusHistory: {
            create: { toStatus: "RECEIVED", changedById: user.id, note: "Pesanan dibuat" },
          },
        },
      });

      let advanceReceipt: { receiptNo: string; amount: number; method: string } | null = null;
      if (input.advancePayment && input.advancePayment.amount > 0) {
        const payment = await createPaymentRecord(tx, {
          orderId: order.id,
          amount: Math.min(input.advancePayment.amount, totals.total),
          method: input.advancePayment.method,
          reference: input.advancePayment.reference,
          note: input.advancePayment.note ?? "Uang muka",
          userId: user.id,
          docPrefix,
        });
        await recalcOrderPayment(tx, order.id);
        if (input.advancePayment.sendNotification) {
          advanceReceipt = { receiptNo: payment.receiptNo, amount: payment.amount, method: payment.method };
          if (settings.whatsappProvider === "gateway") {
            paymentNotification = await sendOrderNotification({
              orderId: order.id, event: "PAYMENT_RECEIVED", payment: advanceReceipt,
              userId: user.id, settings, tx,
            });
          }
        }
      }

      if (input.sendNotification && settings.whatsappProvider === "gateway") {
        notification = await sendOrderNotification({ orderId: order.id, event: "ORDER_RECEIVED", userId: user.id, settings, tx });
      }
      return { orderId: order.id, advanceReceipt };
    },
    { timeout: 20_000 },
  );

  const order = await getOrder(created.orderId);
  if (!order) throw new ApiError(500, "Pesanan gagal dimuat setelah dibuat.");

  await writeAudit({
    user,
    action: "order.create",
    entity: "Order",
    entityId: order.id,
    after: { orderNo: order.orderNo, total: order.total, type: order.type },
    ip: meta.ip,
  });

  if (input.sendNotification && settings.whatsappProvider !== "gateway") {
    try {
      notification = await sendOrderNotification({
        orderId: order.id,
        event: "ORDER_RECEIVED",
        userId: user.id,
        settings,
      });
    } catch (error) {
      console.error("[orders] notifikasi gagal:", error instanceof Error ? error.message : error);
    }
  }

  if (created.advanceReceipt && settings.whatsappProvider !== "gateway") {
    try {
      paymentNotification = await sendOrderNotification({
        orderId: order.id, event: "PAYMENT_RECEIVED", payment: created.advanceReceipt,
        userId: user.id, settings,
      });
    } catch {
      paymentNotification = { id: null, status: "FAILED", error: "Pembayaran tersimpan, tetapi notifikasi WhatsApp belum berhasil dibuat." };
    }
  }

  return { order, notification, paymentNotification };
}

export async function updateOrder(
  orderId: string,
  input: UpdateOrderInput,
  user: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<FullOrder> {
  const settings = await getSettings();
  const canOverride = user.role === "OWNER" || user.role === "ADMIN";

  const before = await getOrder(orderId);
  if (!before) throw new ApiError(404, "Pesanan tidak ditemukan.");
  if (before.status === CANCELLED) throw new ApiError(409, "Pesanan yang dibatalkan tidak dapat diubah.");
  if (before.status === COMPLETED) throw new ApiError(409, "Pesanan yang sudah selesai tidak dapat diubah.");
  if (before.invoice && !canOverride) {
    throw new ApiError(409, "Pesanan yang sudah memiliki invoice hanya dapat diubah oleh Admin/Owner.");
  }

  await prisma.$transaction(
    async (tx) => {
      const items = await resolvePrices(tx, {
        partnerId: before.partnerId,
        items: input.items,
        canOverride,
        actor: user.name,
      });
      const priced = priceOrder({
        items,
        discountType: input.discountType,
        discountValue: input.discountValue,
        pickupFee: input.pickupFee,
        deliveryFee: input.deliveryFee,
        additionalFee: input.additionalFee,
        taxRate: input.taxRate,
        role: user.role,
        settings,
      });
      const totals = priced.totals;

      // Pesanan yang sudah masuk invoice partner tidak boleh berubah nominal:
      // total invoice dan alokasi diskonnya sudah dibekukan.
      const billingBlocker = billedOrderEditBlocker({
        invoiceNumbers: before.invoiceLinks.map((link) => link.invoice?.invoiceNo ?? link.invoiceId),
        current: before,
        next: {
          subtotal: totals.subtotal,
          itemDiscount: totals.itemDiscount,
          discountAmount: totals.discountAmount,
          pickupFee: totals.pickupFee,
          deliveryFee: totals.deliveryFee,
          additionalFee: totals.additionalFee,
          taxAmount: totals.taxAmount,
          total: totals.total,
        },
      });
      if (billingBlocker) throw new ApiError(409, billingBlocker);

      if (totals.total < before.paidAmount) {
        throw new ApiError(
          409,
          `Total baru (${formatIDR(totals.total)}) lebih kecil dari pembayaran yang sudah diterima (${formatIDR(before.paidAmount)}).`,
        );
      }

      await tx.orderItem.deleteMany({ where: { orderId } });
      await tx.order.update({
        where: { id: orderId },
        data: {
          estimatedDoneAt: input.estimatedDoneAt ?? before.estimatedDoneAt,
          subtotal: totals.subtotal,
          itemDiscount: totals.itemDiscount,
          discountType: input.discountType ?? null,
          discountValue: input.discountType ? Math.round(input.discountValue) : 0,
          discountAmount: totals.discountAmount,
          discountReason: input.discountReason ?? null,
          discountApprovedById: priced.requiresApproval ? user.id : before.discountApprovedById,
          pickupFee: totals.pickupFee,
          deliveryFee: totals.deliveryFee,
          additionalFee: totals.additionalFee,
          taxRate: totals.taxRate,
          taxAmount: totals.taxAmount,
          total: totals.total,
          notes: input.notes ?? null,
          internalNotes: input.internalNotes ?? null,
          items: {
            create: totals.items.map((item) => ({
              serviceId: item.serviceId,
              categoryId: item.categoryId,
              serviceName: item.serviceName,
              serviceUnit: item.serviceUnit,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discount: item.discount,
              lineTotal: item.lineTotal,
              weightKg: item.weightKg ?? null,
              note: item.note,
              treatments: {
                create: item.treatments.map((treatment) => ({
                  treatmentId: treatment.treatmentId,
                  name: treatment.name,
                  price: treatment.price,
                  quantity: treatment.quantity,
                  total: treatment.total,
                })),
              },
            })),
          },
        },
      });
      await recalcOrderPayment(tx, orderId);
    },
    { timeout: 20_000 },
  );

  const after = await getOrder(orderId);
  if (!after) throw new ApiError(500, "Pesanan gagal dimuat setelah diperbarui.");

  await writeAudit({
    user,
    action: "order.update",
    entity: "Order",
    entityId: orderId,
    before: { total: before.total, itemCount: before.items.length, discount: before.discountAmount },
    after: { total: after.total, itemCount: after.items.length, discount: after.discountAmount },
    ip: meta.ip,
  });

  return after;
}

export type StatusChangeResult = { order: FullOrder; notification: SendResult | null };

export async function changeOrderStatus(
  orderId: string,
  input: { status: OrderStatus; note?: string | null; notify?: boolean },
  user: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<StatusChangeResult> {
  const settings = await getSettings();
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");

  const from = existing.status as OrderStatus;
  const to = input.status;
  const label = (status: OrderStatus) => ORDER_STATUS_LABELS[status] ?? status;

  if (from === to) throw new ApiError(422, `Status pesanan sudah ${label(to)}.`);
  if (from === CANCELLED) throw new ApiError(409, "Pesanan yang dibatalkan tidak dapat diubah statusnya.");
  if (to === CANCELLED) throw new ApiError(422, "Gunakan aksi pembatalan untuk membatalkan pesanan.");
  if (!canTransition(from, to, user.role)) {
    throw new ApiError(403, `Perubahan status dari ${label(from)} ke ${label(to)} tidak diizinkan untuk peran Anda.`);
  }

  let notification: SendResult | null = null;
  const event = EVENT_BY_STATUS[to];
  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: orderId },
      data: {
        status: to,
        completedAt: to === COMPLETED ? new Date() : existing.completedAt,
        pickedUpAt: to === COMPLETED ? new Date() : existing.pickedUpAt,
      },
    });
    await tx.orderStatusHistory.create({
      data: { orderId, fromStatus: from, toStatus: to, note: input.note ?? null, changedById: user.id },
    });
    if (event && input.notify !== false && settings.notifyOnStatusChange && settings.whatsappProvider === "gateway") {
      notification = await sendOrderNotification({ orderId, event, userId: user.id, settings, tx });
    }
  });

  await writeAudit({
    user,
    action: "order.status",
    entity: "Order",
    entityId: orderId,
    before: { status: from },
    after: { status: to, note: input.note ?? null },
    ip: meta.ip,
  });

  if (event && input.notify !== false && settings.notifyOnStatusChange && settings.whatsappProvider !== "gateway") {
    try {
      notification = await sendOrderNotification({ orderId, event, userId: user.id, settings });
    } catch (error) {
      console.error("[orders] notifikasi status gagal:", error instanceof Error ? error.message : error);
    }
  }

  const order = await getOrder(orderId);
  if (!order) throw new ApiError(500, "Pesanan gagal dimuat.");
  return { order, notification };
}

export type CancelResult = { order: FullOrder; requiresRefund: number };

export async function cancelOrder(
  orderId: string,
  reason: string,
  user: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<CancelResult> {
  const existing = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payments: true, invoiceLinks: true },
  });
  if (!existing) throw new ApiError(404, "Pesanan tidak ditemukan.");
  if (existing.status === CANCELLED) throw new ApiError(409, "Pesanan sudah dibatalkan.");
  if (existing.invoiceLinks.length > 0) {
    throw new ApiError(409, "Pesanan sudah ditagihkan ke invoice partner dan tidak dapat dibatalkan.");
  }
  const canOverride = user.role === "OWNER" || user.role === "ADMIN";
  if (existing.status === COMPLETED && !canOverride) {
    throw new ApiError(403, "Pesanan yang sudah selesai hanya dapat dibatalkan oleh Admin/Owner.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: orderId },
      data: { status: CANCELLED, cancelledAt: new Date(), cancelReason: reason },
    });
    await tx.orderStatusHistory.create({
      data: { orderId, fromStatus: existing.status, toStatus: CANCELLED, note: reason, changedById: user.id },
    });
  });

  await writeAudit({
    user,
    action: "order.cancel",
    entity: "Order",
    entityId: orderId,
    before: { status: existing.status },
    after: { status: CANCELLED, reason },
    ip: meta.ip,
  });

  const order = await getOrder(orderId);
  if (!order) throw new ApiError(500, "Pesanan gagal dimuat.");
  return { order, requiresRefund: existing.paidAmount };
}

export type PaymentResult = { order: FullOrder; receiptNo: string; notification: SendResult | null };

export async function addOrderPayment(
  orderId: string,
  input: { amount: number; method: string; reference?: string | null; note?: string | null; paidAt?: Date | null; type?: string; sendNotification?: boolean },
  user: SessionUser,
  meta: { ip?: string | null } = {},
): Promise<PaymentResult> {
  const settings = await getSettings();
  const docPrefix = docPrefixes(settings);
  const isRefund = input.type === "REFUND";
  let notification: SendResult | null = null;

  const receiptNo = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { payments: true } });
    if (!order) throw new ApiError(404, "Pesanan tidak ditemukan.");
    if (order.status === CANCELLED) throw new ApiError(409, "Pesanan sudah dibatalkan, pembayaran tidak dapat dicatat.");

    const paid = netPaid(order.payments);

    if (isRefund) {
      if (paid <= 0) throw new ApiError(422, "Belum ada pembayaran yang dapat dikembalikan.");
      if (input.amount > paid) {
        throw new ApiError(422, `Nominal refund melebihi pembayaran diterima (${formatIDR(paid)}).`);
      }
    } else {
      if (order.paymentStatus === "PAID") throw new ApiError(409, "Pesanan sudah lunas.");
      const due = dueAmountFor(order.total, paid);
      if (input.amount > due) {
        throw new ApiError(422, `Nominal pembayaran melebihi sisa tagihan ${formatIDR(due)}.`);
      }
    }

    const payment = await createPaymentRecord(tx, {
      orderId,
      amount: input.amount,
      method: input.method,
      reference: input.reference ?? null,
      note: input.note ?? null,
      paidAt: input.paidAt ?? null,
      type: isRefund ? "REFUND" : "PAYMENT",
      userId: user.id,
      docPrefix,
    });

    await recalcOrderPayment(tx, orderId);
    if (input.sendNotification && !isRefund && settings.whatsappProvider === "gateway") {
      notification = await sendOrderNotification({
        orderId, event: "PAYMENT_RECEIVED",
        payment: { receiptNo: payment.receiptNo, amount: payment.amount, method: payment.method },
        userId: user.id, settings, tx,
      });
    }
    return payment.receiptNo;
  });

  await writeAudit({
    user,
    action: isRefund ? "payment.refund" : "payment.create",
    entity: "Order",
    entityId: orderId,
    after: { amount: input.amount, method: input.method, receiptNo },
    ip: meta.ip,
  });

  const order = await getOrder(orderId);
  if (!order) throw new ApiError(500, "Pesanan gagal dimuat.");
  if (input.sendNotification && !isRefund && settings.whatsappProvider !== "gateway") {
    try {
      notification = await sendOrderNotification({
        orderId, event: "PAYMENT_RECEIVED",
        payment: { receiptNo, amount: input.amount, method: input.method },
        userId: user.id, settings,
      });
    } catch {
      notification = { id: null, status: "FAILED", error: "Pembayaran tersimpan, tetapi notifikasi WhatsApp belum berhasil dibuat." };
    }
  }
  return { order, receiptNo, notification };
}

/** Forces a re-sync of paid/due figures (used by maintenance tasks and tests). */
export async function syncOrderPayments(orderId: string): Promise<FullOrder> {
  await prisma.$transaction(async (tx) => {
    await recalcOrderPayment(tx, orderId);
  });
  const order = await getOrder(orderId);
  if (!order) throw new ApiError(404, "Pesanan tidak ditemukan.");
  return order;
}
// ---------------------------------------------------------------- mutations

/** Fallback due date: the longest service duration, minimum 24 hours. */
async function defaultEstimate(tx: Tx, items: OrderItemInput[]): Promise<Date> {
  const ids = [...new Set(items.map((item) => item.serviceId).filter(Boolean))] as string[];
  const services = ids.length
    ? await tx.service.findMany({ where: { id: { in: ids } }, select: { estimatedHours: true } })
    : [];
  const hours = Math.max(1, ...services.map((service) => service.estimatedHours), 24);
  return new Date(Date.now() + hours * 3_600_000);
}

export const EVENT_BY_STATUS: Partial<Record<OrderStatus, "READY" | "DELIVERING" | "COMPLETED">> = {
  READY: "READY",
  DELIVERING: "DELIVERING",
  COMPLETED: "COMPLETED",
};

export type CreateOrderResult = { order: FullOrder; notification: SendResult | null; paymentNotification: SendResult | null };
