import { prisma } from "./db";

/**
 * Public, read-only order status lookup for the tracking page.
 * Only a small, non-sensitive projection is returned — never totals, discounts,
 * contact details, addresses, internal notes, or author identity.
 */
export type PublicOrderStatus = {
  orderNo: string;
  status: string;
  receivedAt: Date;
  estimatedDoneAt: Date | null;
  completedAt: Date | null;
  paymentStatus: string;
  customerName: string | null;
  items: { name: string; quantity: number; unit: string }[];
};

export async function publicOrderStatus(rawOrderNo: string): Promise<PublicOrderStatus | null> {
  const orderNo = rawOrderNo.trim().toUpperCase();
  if (!orderNo) return null;

  const order = await prisma.order.findUnique({
    where: { orderNo },
    select: {
      orderNo: true,
      status: true,
      receivedAt: true,
      estimatedDoneAt: true,
      completedAt: true,
      paymentStatus: true,
      customer: { select: { name: true } },
      items: { select: { serviceName: true, quantity: true, serviceUnit: true } },
    },
  });

  if (!order) return null;

  return {
    orderNo: order.orderNo,
    status: order.status,
    receivedAt: order.receivedAt,
    estimatedDoneAt: order.estimatedDoneAt,
    completedAt: order.completedAt,
    paymentStatus: order.paymentStatus,
    customerName: order.customer?.name ?? null,
    items: order.items.map((item) => ({
      name: item.serviceName,
      quantity: item.quantity,
      unit: item.serviceUnit,
    })),
  };
}

/**
 * Server-derived payment figures for the QRIS panel.
 *
 * Kept separate from `publicOrderStatus` so `/api/track` keeps exposing exactly
 * the same fields it did before this feature (no widened public projection).
 */
export type PublicOrderPayment = {
  orderNo: string;
  total: number;
  paidAmount: number;
  dueAmount: number;
};

export async function publicOrderPayment(rawOrderNo: string): Promise<PublicOrderPayment | null> {
  const orderNo = rawOrderNo.trim().toUpperCase();
  if (!orderNo) return null;

  const order = await prisma.order.findUnique({
    where: { orderNo },
    select: { orderNo: true, total: true, paidAmount: true, dueAmount: true },
  });

  if (!order) return null;

  return {
    orderNo: order.orderNo,
    total: order.total,
    paidAmount: order.paidAmount,
    dueAmount: order.dueAmount,
  };
}