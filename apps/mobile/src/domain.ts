/**
 * Domain constants shared by the UI, API and business logic.
 * Roles / statuses are plain strings in the database (SQLite has no enums)
 * and validated here.
 */

export const ROLES = ["OWNER", "ADMIN", "CASHIER", "OPERATOR", "PARTNER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  CASHIER: "Kasir",
  OPERATOR: "Staf Operasional",
  PARTNER: "Partner / Client",
};

// ---------------------------------------------------------------- permissions

export const PERMISSIONS = [
  "dashboard.view",
  "orders.view",
  "orders.create",
  "orders.edit",
  "orders.cancel",
  "orders.delete", // permanen: hanya Owner (lihat src/lib/order-delete.ts)
  "orders.status",
  "payments.create",
  "customers.view",
  "customers.manage",
  "services.view",
  "services.manage",
  "partners.view",
  "partners.manage",
  "partner.ops",
  "partner.invoice",
  "finance.view",
  "expenses.manage",
  "invoices.view",
  "reports.view",
  "reports.export",
  "targets.view",
  "targets.manage",
  "whatsapp.view",
  "whatsapp.send",
  "users.manage",
  "settings.view",
  "settings.manage",
  "audit.view",
  "portal.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const OWNER_PERMISSIONS: Permission[] = [...PERMISSIONS];

const ADMIN_PERMISSIONS: Permission[] = [
  "dashboard.view",
  "orders.view",
  "orders.create",
  "orders.edit",
  "orders.cancel",
  "orders.status",
  "payments.create",
  "customers.view",
  "customers.manage",
  "services.view",
  "services.manage",
  "partners.view",
  "partners.manage",
  "partner.ops",
  "partner.invoice",
  "finance.view",
  "expenses.manage",
  "invoices.view",
  "reports.view",
  "reports.export",
  "targets.view",
  "whatsapp.view",
  "whatsapp.send",
  "settings.view",
  "audit.view",
];

const CASHIER_PERMISSIONS: Permission[] = [
  "dashboard.view",
  "orders.view",
  "orders.create",
  "orders.edit",
  "orders.status",
  "payments.create",
  "customers.view",
  "customers.manage",
  "services.view",
  "partners.view",
  "invoices.view",
  "reports.view",
  "targets.view",
  "whatsapp.send",
];

const OPERATOR_PERMISSIONS: Permission[] = [
  "dashboard.view",
  "orders.view",
  "orders.status",
  "customers.view",
  "services.view",
  "partners.view",
  "partner.ops",
];

const PARTNER_PERMISSIONS: Permission[] = [
  "portal.view",
  "orders.view",
  "invoices.view",
  "reports.view",
  "reports.export",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  OWNER: OWNER_PERMISSIONS,
  ADMIN: ADMIN_PERMISSIONS,
  CASHIER: CASHIER_PERMISSIONS,
  OPERATOR: OPERATOR_PERMISSIONS,
  PARTNER: PARTNER_PERMISSIONS,
};

export function can(role: Role | string | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  const list = ROLE_PERMISSIONS[role as Role];
  return Boolean(list?.includes(permission));
}

export function isStaffRole(role: string): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "CASHIER" || role === "OPERATOR";
}

// ---------------------------------------------------------------- order status

export const ORDER_STATUSES = [
  "RECEIVED",
  "QUEUED",
  "WASHING",
  "DRYING",
  "IRONING",
  "QC",
  "READY",
  "DELIVERING",
  "COMPLETED",
  "ON_HOLD",
  "CANCELLED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  "RECEIVED",
  "QUEUED",
  "WASHING",
  "DRYING",
  "IRONING",
  "QC",
  "READY",
  "DELIVERING",
  "COMPLETED",
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  RECEIVED: "Pesanan Diterima",
  QUEUED: "Menunggu Antrean",
  WASHING: "Sedang Dicuci",
  DRYING: "Sedang Dikeringkan",
  IRONING: "Sedang Disetrika",
  QC: "Quality Control",
  READY: "Siap Diambil/Diantar",
  DELIVERING: "Sedang Diantar",
  COMPLETED: "Selesai Diserahkan",
  ON_HOLD: "Ditahan / Bermasalah",
  CANCELLED: "Dibatalkan",
};

export type Tone = "neutral" | "info" | "progress" | "success" | "warning" | "danger";

export const ORDER_STATUS_TONES: Record<OrderStatus, Tone> = {
  RECEIVED: "info",
  QUEUED: "neutral",
  WASHING: "progress",
  DRYING: "progress",
  IRONING: "progress",
  QC: "progress",
  READY: "success",
  DELIVERING: "info",
  COMPLETED: "success",
  ON_HOLD: "warning",
  CANCELLED: "danger",
};

export const ACTIVE_ORDER_STATUSES: OrderStatus[] = ORDER_STATUSES.filter(
  (s) => s !== "COMPLETED" && s !== "CANCELLED",
);

export const FINAL_ORDER_STATUSES: OrderStatus[] = ["COMPLETED", "CANCELLED"];

/**
 * Status transitions. Forward moves are always allowed, backward moves only for
 * owner/admin (correction), ON_HOLD can be entered from any active status and
 * resumed to any active status.
 */
export function canTransition(from: string, to: string, role: Role | string): boolean {
  if (from === to) return false;
  if (!ORDER_STATUSES.includes(from as OrderStatus)) return false;
  if (!ORDER_STATUSES.includes(to as OrderStatus)) return false;
  if (from === "COMPLETED" || from === "CANCELLED") return false;
  if (to === "ON_HOLD") return true;
  if (from === "ON_HOLD") return to !== "COMPLETED" ? true : role === "OWNER" || role === "ADMIN";
  if (to === "CANCELLED") return true;
  const fromIndex = ORDER_STATUS_FLOW.indexOf(from as OrderStatus);
  const toIndex = ORDER_STATUS_FLOW.indexOf(to as OrderStatus);
  if (toIndex > fromIndex) return true;
  return role === "OWNER" || role === "ADMIN";
}

// ---------------------------------------------------------------- payments

export const PAYMENT_STATUSES = ["UNPAID", "PARTIAL", "PAID", "REFUNDED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  UNPAID: "Belum Dibayar",
  PARTIAL: "Dibayar Sebagian",
  PAID: "Lunas",
  REFUNDED: "Dikembalikan",
};

export const PAYMENT_STATUS_TONES: Record<PaymentStatus, Tone> = {
  UNPAID: "danger",
  PARTIAL: "warning",
  PAID: "success",
  REFUNDED: "neutral",
};

export const PAYMENT_METHODS = [
  { value: "CASH", label: "Tunai" },
  { value: "TRANSFER", label: "Transfer Bank" },
  { value: "QRIS", label: "QRIS" },
  { value: "EWALLET", label: "E-Wallet" },
  { value: "OTHER", label: "Lainnya" },
] as const;

export function paymentMethodLabel(value: string): string {
  return PAYMENT_METHODS.find((m) => m.value === value)?.label ?? value;
}

// ---------------------------------------------------------------- catalogue

export const UNITS = [
  { value: "KG", label: "Kilogram (kg)" },
  { value: "PCS", label: "Pcs" },
  { value: "PAIR", label: "Pasang" },
  { value: "SET", label: "Set" },
  { value: "METER", label: "Meter" },
] as const;

export function unitLabel(value: string): string {
  return UNITS.find((u) => u.value === value)?.label ?? value;
}

export const SERVICE_CATEGORIES = [
  "Cuci",
  "Cuci Setrika",
  "Setrika",
  "Dry Cleaning",
  "Express",
  "Bedding",
  "Sepatu & Tas",
  "Karpet",
  "Rumah Tangga",
  "Premium",
  "Lainnya",
] as const;

export const PARTNER_CATEGORIES = [
  "Hotel",
  "Kos-kosan",
  "Guest House",
  "Salon",
  "Spa",
  "Restoran",
  "Perusahaan",
  "Reseller",
  "Lainnya",
] as const;

export const BILLING_CYCLES = [
  { value: "PER_TRANSACTION", label: "Per Transaksi" },
  { value: "DAILY", label: "Rekap Harian" },
  { value: "WEEKLY", label: "Rekap Mingguan" },
  { value: "MONTHLY", label: "Rekap Bulanan" },
] as const;

export const EXPENSE_CATEGORIES = [
  "Deterjen & Bahan",
  "Listrik & Air",
  "Gaji Karyawan",
  "Sewa Tempat",
  "Transportasi",
  "Perawatan Mesin",
  "Marketing",
  "Lainnya",
] as const;

export const PLANS = ["FREE", "STANDARD", "BUSINESS"] as const;
export type Plan = (typeof PLANS)[number];

export const PLAN_LABELS: Record<Plan, string> = {
  FREE: "Free",
  STANDARD: "Standard",
  BUSINESS: "Business",
};

export const NOTIFICATION_EVENTS = [
  "ORDER_RECEIVED",
  "READY",
  "DELIVERING",
  "COMPLETED",
  "PAYMENT_REMINDER",
  "PAYMENT_RECEIVED",
  "INVOICE",
  "PARTNER_INVOICE",
  "PARTNER_PAYMENT_RECEIVED",
] as const;
export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number];

export const NOTIFICATION_EVENT_LABELS: Record<NotificationEvent, string> = {
  ORDER_RECEIVED: "Pesanan diterima",
  READY: "Siap diambil/diantar",
  DELIVERING: "Sedang diantar",
  COMPLETED: "Selesai diserahkan",
  PAYMENT_REMINDER: "Pengingat pembayaran",
  PAYMENT_RECEIVED: "Pembayaran diterima",
  INVOICE: "Kirim invoice",
  PARTNER_INVOICE: "Invoice partner terbit",
  PARTNER_PAYMENT_RECEIVED: "Pembayaran invoice partner diterima",
};

// ---------------------------------------------------------------- partner ops

/** Status batch intake (laundry mentah yang diterima dari partner). */
export const INTAKE_STATUSES = ["RECEIVED", "PROCESSING", "PARTIALLY_DISPATCHED", "DISPATCHED"] as const;
export type IntakeStatus = (typeof INTAKE_STATUSES)[number];

export const INTAKE_STATUS_LABELS: Record<IntakeStatus, string> = {
  RECEIVED: "Diterima",
  PROCESSING: "Sedang Diproses",
  PARTIALLY_DISPATCHED: "Dikirim Sebagian",
  DISPATCHED: "Selesai Dikirim",
};

export const INTAKE_STATUS_TONES: Record<IntakeStatus, Tone> = {
  RECEIVED: "info",
  PROCESSING: "progress",
  PARTIALLY_DISPATCHED: "warning",
  DISPATCHED: "success",
};

/** Status invoice rekap partner (satu invoice untuk banyak pesanan). */
export const PARTNER_INVOICE_STATUSES = ["UNPAID", "PARTIAL", "PAID", "VOID"] as const;
export type PartnerInvoiceStatus = (typeof PARTNER_INVOICE_STATUSES)[number];

export const PARTNER_INVOICE_STATUS_LABELS: Record<PartnerInvoiceStatus, string> = {
  UNPAID: "Belum Dibayar",
  PARTIAL: "Dibayar Sebagian",
  PAID: "Lunas",
  VOID: "Dibatalkan",
};

export const PARTNER_INVOICE_STATUS_TONES: Record<PartnerInvoiceStatus, Tone> = {
  UNPAID: "warning",
  PARTIAL: "info",
  PAID: "success",
  VOID: "neutral",
};

export function intakeStatusLabel(status: string): string {
  return INTAKE_STATUS_LABELS[status as IntakeStatus] ?? status;
}

export function partnerInvoiceStatusLabel(status: string): string {
  return PARTNER_INVOICE_STATUS_LABELS[status as PartnerInvoiceStatus] ?? status;
}
