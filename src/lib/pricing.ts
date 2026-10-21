/**
 * Pricing engine — pure functions, no database access.
 *
 * Every monetary value is an integer number of rupiah. Line totals are rounded
 * once, at the line level, so the invoice always adds up exactly.
 * The server is the only place these functions are trusted: the browser never
 * submits totals.
 */

import { clamp } from "./format";

export type DiscountType = "PERCENT" | "FIXED";

export type TreatmentInput = {
  treatmentId?: string | null;
  name?: string;
  price: number;
  quantity?: number;
};

export type ItemInput = {
  serviceId?: string | null;
  categoryId?: string | null;
  serviceName: string;
  serviceUnit: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  /** Berat timbangan baris (kg), biasanya diwarisi dari intake partner. */
  weightKg?: number | null;
  note?: string | null;
  treatments?: TreatmentInput[];
};

export type TotalsInput = {
  items: ItemInput[];
  discount?: { type: DiscountType | null; value: number };
  pickupFee?: number;
  deliveryFee?: number;
  additionalFee?: number;
  taxRate?: number;
};

export type PricedTreatment = {
  treatmentId: string | null;
  name: string;
  price: number;
  quantity: number;
  total: number;
};

export type PricedItem = {
  serviceId: string | null;
  categoryId: string | null;
  serviceName: string;
  serviceUnit: string;
  quantity: number;
  unitPrice: number;
  gross: number;
  treatmentTotal: number;
  discount: number;
  lineTotal: number;
  /** Berat baris (kg); null bila tidak ditimbang. */
  weightKg: number | null;
  note: string | null;
  treatments: PricedTreatment[];
};

export type OrderTotals = {
  items: PricedItem[];
  totalQty: number;
  subtotal: number;
  itemDiscount: number;
  discountAmount: number;
  discountTotal: number;
  pickupFee: number;
  deliveryFee: number;
  additionalFee: number;
  taxRate: number;
  taxAmount: number;
  total: number;
};

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

export function roundQty(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(clamp(value, 0, 1_000_000) * 100) / 100;
}

export function safeInt(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function priceItem(item: ItemInput): PricedItem {
  const quantity = roundQty(item.quantity);
  const unitPrice = Math.max(0, roundMoney(item.unitPrice));
  const treatments: PricedTreatment[] = (item.treatments ?? []).map((t) => {
    const qty = Math.max(1, safeInt(t.quantity ?? 1, 1));
    const price = Math.max(0, roundMoney(t.price));
    return {
      treatmentId: t.treatmentId ?? null,
      name: (t.name ?? "Treatment").trim(),
      price,
      quantity: qty,
      total: price * qty,
    };
  });
  const gross = roundMoney(quantity * unitPrice);
  const treatmentTotal = treatments.reduce((sum, t) => sum + t.total, 0);
  const discount = clamp(roundMoney(item.discount ?? 0), 0, gross + treatmentTotal);
  return {
    serviceId: item.serviceId ?? null,
    categoryId: item.categoryId ?? null,
    serviceName: item.serviceName.trim(),
    serviceUnit: item.serviceUnit,
    quantity,
    unitPrice,
    gross,
    treatmentTotal,
    discount,
    lineTotal: gross + treatmentTotal - discount,
    weightKg: item.weightKg === undefined || item.weightKg === null ? null : roundQty(Math.max(0, item.weightKg)),
    note: item.note?.trim() || null,
    treatments,
  };
}

export function computeOrderTotals(input: TotalsInput): OrderTotals {
  const items = input.items.map(priceItem);
  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const itemDiscount = items.reduce((sum, i) => sum + i.discount, 0);
  const totalQty = roundQty(items.reduce((sum, i) => sum + i.quantity, 0));

  const type = input.discount?.type ?? null;
  const rawValue = Math.max(0, safeInt(input.discount?.value ?? 0, 0));
  let discountAmount = 0;
  if (type === "PERCENT") {
    discountAmount = roundMoney((subtotal * clamp(rawValue, 0, 100)) / 100);
  } else if (type === "FIXED") {
    discountAmount = roundMoney(rawValue);
  }
  // Discounts may never create a negative order.
  discountAmount = clamp(discountAmount, 0, subtotal);

  const pickupFee = Math.max(0, roundMoney(input.pickupFee ?? 0));
  const deliveryFee = Math.max(0, roundMoney(input.deliveryFee ?? 0));
  const additionalFee = Math.max(0, roundMoney(input.additionalFee ?? 0));
  const taxRate = clamp(Math.round(input.taxRate ?? 0), 0, 100);

  const taxableBase = subtotal - discountAmount + pickupFee + deliveryFee + additionalFee;
  const taxAmount = roundMoney((taxableBase * taxRate) / 100);
  const total = Math.max(0, taxableBase + taxAmount);

  return {
    items,
    totalQty,
    subtotal,
    itemDiscount,
    discountAmount,
    discountTotal: itemDiscount + discountAmount,
    pickupFee,
    deliveryFee,
    additionalFee,
    taxRate,
    taxAmount,
    total,
  };
}

// ---------------------------------------------------------------- discounts

export type DiscountPolicy = {
  /** Hard cap for non-owner users, in percent. */
  maxPercent: number;
  /** Above this percent an owner/admin approval is required. */
  ownerApprovalPercent: number;
};

export const DEFAULT_DISCOUNT_POLICY: DiscountPolicy = {
  maxPercent: 100,
  ownerApprovalPercent: 20,
};

export type DiscountValidation =
  | { ok: true; amount: number; requiresApproval: boolean; error?: undefined }
  | { ok: false; error: string; amount: 0; requiresApproval: boolean };

export function validateDiscount(params: {
  subtotal: number;
  type: DiscountType | null | undefined;
  value: number;
  role: string;
  policy?: DiscountPolicy;
}): DiscountValidation {
  const { subtotal, type, role } = params;
  const policy = params.policy ?? DEFAULT_DISCOUNT_POLICY;
  const value = Math.max(0, safeInt(params.value, 0));

  if (!type || value === 0) {
    return { ok: true, amount: 0, requiresApproval: false };
  }

  if (subtotal <= 0) {
    return {
      ok: false,
      error: "Diskon tidak dapat diberikan pada transaksi bernilai nol.",
      amount: 0,
      requiresApproval: false,
    };
  }

  const isOwner = role === "OWNER" || role === "ADMIN";

  if (type === "PERCENT") {
    if (value > 100) {
      return { ok: false, error: "Diskon persentase maksimal 100%.", amount: 0, requiresApproval: false };
    }
    const hardCap = isOwner ? 100 : policy.maxPercent;
    if (value > hardCap) {
      return {
        ok: false,
        error: `Diskon melebihi batas ${hardCap}%. Perubahan batas diskon hanya dapat dilakukan Owner.`,
        amount: 0,
        requiresApproval: false,
      };
    }
    const requiresApproval = value > policy.ownerApprovalPercent && !isOwner;
    if (requiresApproval) {
      return {
        ok: false,
        error: `Diskon di atas ${policy.ownerApprovalPercent}% memerlukan persetujuan Owner.`,
        amount: 0,
        requiresApproval: true,
      };
    }
    return {
      ok: true,
      amount: roundMoney((subtotal * value) / 100),
      requiresApproval: value > policy.ownerApprovalPercent,
    };
  }

  // FIXED
  if (value > subtotal) {
    return {
      ok: false,
      error: "Diskon nominal tidak boleh melebihi subtotal transaksi.",
      amount: 0,
      requiresApproval: false,
    };
  }
  const thresholdAmount = roundMoney((subtotal * policy.ownerApprovalPercent) / 100);
  const requiresApproval = value > thresholdAmount && !isOwner;
  if (requiresApproval) {
    return {
      ok: false,
      error: `Diskon di atas ${policy.ownerApprovalPercent}% dari subtotal memerlukan persetujuan Owner.`,
      amount: 0,
      requiresApproval: true,
    };
  }
  return { ok: true, amount: value, requiresApproval };
}

// ---------------------------------------------------------------- payments

export function paymentStatusFor(total: number, paid: number): "UNPAID" | "PARTIAL" | "PAID" {
  const t = Math.max(0, roundMoney(total));
  const p = Math.max(0, roundMoney(paid));
  if (t === 0) return "PAID";
  if (p <= 0) return "UNPAID";
  if (p >= t) return "PAID";
  return "PARTIAL";
}

export function dueAmountFor(total: number, paid: number): number {
  return Math.max(0, roundMoney(total) - Math.max(0, roundMoney(paid)));
}

/** Net cash from a list of payments (refunds are stored as positive amounts). */
export function netPaid(payments: { amount: number; type?: string | null }[]): number {
  return payments.reduce(
    (sum, p) => sum + (p.type === "REFUND" ? -Math.abs(p.amount) : Math.abs(p.amount)),
    0,
  );
}

// ---------------------------------------------------------------- partner billing

/**
 * Total invoice partner. Hanya sisa pesanan yang belum dibayar dan belum
 * ditagihkan yang masuk subtotal; diskon bisa berupa nominal (`FIXED`) atau
 * persen (`PERCENT`) dari subtotal dan tidak pernah melebihi subtotal.
 */
export function computePartnerInvoiceTotals(
  orders: { total: number; paidAmount: number; invoicedAmount?: number }[],
  discount = 0,
  discountType: DiscountType | null = null,
): {
  subtotal: number;
  discount: number;
  discountType: DiscountType | null;
  discountValue: number;
  total: number;
} {
  // Only the unbilled remainder of each order is invoiced, which prevents the
  // same revenue from being billed twice across combined partner invoices.
  const subtotal = orders.reduce((sum, o) => {
    const outstanding = Math.max(
      0,
      roundMoney(o.total) - Math.max(0, roundMoney(o.paidAmount)) - Math.max(0, roundMoney(o.invoicedAmount ?? 0)),
    );
    return sum + outstanding;
  }, 0);
  const type: DiscountType | null =
    discountType === "PERCENT" ? "PERCENT" : discountType === "FIXED" ? "FIXED" : null;
  const rawValue = Math.max(0, roundMoney(discount));
  const percent = clamp(rawValue, 0, 100);
  const requested = type === "PERCENT" ? roundMoney((subtotal * percent) / 100) : rawValue;
  const safeDiscount = clamp(requested, 0, subtotal);
  return {
    subtotal,
    discount: safeDiscount,
    discountType: type,
    // Nilai mentah yang disimpan: persen apa adanya, nominal mengikuti hasil
    // pembatasan supaya dokumen tidak menampilkan diskon lebih besar dari tagihan.
    discountValue: type === "PERCENT" ? percent : safeDiscount,
    total: Math.max(0, subtotal - safeDiscount),
  };
}
