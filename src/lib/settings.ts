import { prisma } from "./db";
import { NOTIFICATION_EVENTS, type NotificationEvent, type Plan } from "./constants";

export type AppSettings = {
  businessName: string;
  tagline: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  logoUrl: string;
  heroImage: string;
  timezone: string;
  currency: string;
  orderPrefix: string;
  invoicePrefix: string;
  taxRate: number;
  pickupFee: number;
  deliveryFee: number;
  maxDiscountPercent: number;
  ownerApprovalDiscountPercent: number;
  plan: Plan;
  invoiceAccent: string;
  invoiceFooter: string;
  invoiceTerms: string;
  paymentInfo: string;
  invoiceBrandingEnabled: boolean;
  invoiceShowPartnerIdentity: boolean;
  invoiceLogoEnabled: boolean;
  whatsappEnabled: boolean;
  whatsappSimulate: boolean;
  whatsappSender: string;
  whatsappProvider: "meta" | "fonnte" | "wablas" | "gateway";
  whatsappFonnteToken: string;
  whatsappWablasToken: string;
  whatsappWablasUrl: string;
  notifyOnStatusChange: boolean;
  templates: Record<NotificationEvent, string>;
  qrisEnabled: boolean;
  qrisImage: string;
  qrisMerchantName: string;
  qrisInstructions: string;
  qrisWhatsappNumber: string;
};

export const DEFAULT_TEMPLATES: Record<NotificationEvent, string> = {
  ORDER_RECEIVED:
    "Halo {customer}, terima kasih telah menggunakan {business}.\n\nPesanan {order_no} sudah kami terima.\nEstimasi selesai: {due}\nTotal pesanan: {total}\n\nCek status pesanan di: {tracking_url}",
  READY:
    "Halo {customer}, kabar baik! Laundry Anda dengan nomor pesanan {order_no} sudah selesai dan siap diambil.\n\nTotal pesanan: {total}\nStatus pembayaran: {payment_status}\n\nTerima kasih telah menggunakan {business}.",
  DELIVERING:
    "Halo {customer}, pesanan {order_no} sedang dalam perjalanan ke alamat Anda.\n\nTotal pesanan: {total}\nStatus pembayaran: {payment_status}\n\n{business}",
  COMPLETED:
    "Halo {customer}, pesanan {order_no} telah selesai diserahkan. Terima kasih telah mempercayakan laundry Anda kepada {business}.",
  PAYMENT_REMINDER:
    "Halo {customer}, berikut pengingat pembayaran untuk pesanan {order_no}.\n\nTotal: {total}\nStatus pembayaran: {payment_status}\n\n{business}",
  PAYMENT_RECEIVED:
    "Halo {customer}, pembayaran untuk pesanan {order_no} telah diterima.\n\nNomor bukti: {receipt_no}\nNominal: {payment_amount}\nMetode: {payment_method}\nSisa tagihan: {due_amount}\nStatus pembayaran: {payment_status}\n\nTerima kasih, {business}.",
  INVOICE:
    "Halo {customer}, berikut invoice pesanan {order_no}.\n\nTotal: {total}\nStatus pembayaran: {payment_status}\n\n{business}\n{invoice_url}",
  PARTNER_INVOICE:
    "Halo {partner}, invoice rekap {invoice_no} periode {period} telah diterbitkan.\n\nJumlah pesanan: {order_count}\nTotal tagihan: {total}\nJatuh tempo: {due_date}\n\nPembayaran: {payment_info}\n\n{business}",
  PARTNER_PAYMENT_RECEIVED:
    "Halo {partner}, pembayaran invoice {invoice_no} telah diterima.\n\nReferensi pembayaran: {receipt_no}\nKuitansi alokasi: {receipt_nos}\nNominal pembayaran: {payment_amount}\nMetode: {payment_method}\nSisa tagihan: {due_amount}\nStatus: {payment_status}\n\nTerima kasih, {business}.",
};

const DEFAULTS: Record<string, string> = {
  "business.name": "Buna Laundry",
  "business.tagline": "Bersih, Wangi, Tepat Waktu",
  "business.phone": "",
  "business.whatsapp": "",
  "business.email": "",
  "business.address": "",
  "business.logoUrl": "",
  "business.heroImage": "",
  "business.timezone": "Asia/Jakarta",
  "business.currency": "IDR",
  "business.orderPrefix": "BL-ORD",
  "business.invoicePrefix": "BL-INV",
  "business.taxRate": "0",
  "business.pickupFee": "0",
  "business.deliveryFee": "0",
  "business.maxDiscountPercent": "100",
  "business.ownerApprovalDiscountPercent": "20",
  "business.plan": "STANDARD",
  "invoice.accent": "#1d68d8",
  "invoice.footer": "Terima kasih telah menggunakan Buna Laundry.",
  "invoice.terms": "Barang yang tidak diambil lebih dari 30 hari di luar tanggung jawab kami.",
  "invoice.paymentInfo": "Transfer: BCA 1234567890 a.n. Buna Laundry",
  "invoice.brandingEnabled": "false",
  "invoice.showPartnerIdentity": "false",
  "invoice.logoEnabled": "false",
  "whatsapp.enabled": "true",
  "whatsapp.simulate": "true",
  "whatsapp.sender": "",
  "whatsapp.provider": "meta",
  "whatsapp.fonnteToken": "",
  "whatsapp.wablasToken": "",
  "whatsapp.wablasUrl": "",
  "whatsapp.notifyOnStatusChange": "true",
  "whatsapp.templates": JSON.stringify(DEFAULT_TEMPLATES),
  // QRIS payment panel. Kept in DEFAULTS so SETTING_KEYS whitelists them —
  // without these the QRIS settings save silently drops every qris.* key.
  "qris.enabled": "false",
  "qris.imageUrl": "",
  "qris.merchantName": "",
  "qris.instructions": "",
  "qris.whatsappNumber": "",
};

export const SETTING_KEYS = Object.keys(DEFAULTS);

function bool(value: string | undefined, fallback = false): boolean {
  if (value === undefined) return fallback;
  return value === "true" || value === "1";
}

function num(value: string | undefined, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseTemplates(raw: string | undefined): Record<NotificationEvent, string> {
  if (!raw) return { ...DEFAULT_TEMPLATES };
  try {
    const parsed = JSON.parse(raw) as Record<string, string>;
    const result = { ...DEFAULT_TEMPLATES };
    for (const event of NOTIFICATION_EVENTS) {
      if (typeof parsed[event] === "string" && parsed[event].trim()) result[event] = parsed[event];
    }
    return result;
  } catch {
    return { ...DEFAULT_TEMPLATES };
  }
}

export async function getSettings(): Promise<AppSettings> {
  const rows = await prisma.setting.findMany();
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const get = (key: string) => map.get(key) ?? DEFAULTS[key];
  const plan = (get("business.plan") ?? "STANDARD") as Plan;
  return {
    businessName: get("business.name") ?? "Buna Laundry",
    tagline: get("business.tagline") ?? "",
    phone: get("business.phone") ?? "",
    whatsapp: get("business.whatsapp") ?? "",
    email: get("business.email") ?? "",
    address: get("business.address") ?? "",
    logoUrl: get("business.logoUrl") ?? "",
    heroImage: get("business.heroImage") ?? "",
    timezone: get("business.timezone") ?? "Asia/Jakarta",
    currency: get("business.currency") ?? "IDR",
    orderPrefix: get("business.orderPrefix") ?? "BL-ORD",
    invoicePrefix: get("business.invoicePrefix") ?? "BL-INV",
    taxRate: num(get("business.taxRate")),
    pickupFee: num(get("business.pickupFee")),
    deliveryFee: num(get("business.deliveryFee")),
    maxDiscountPercent: num(get("business.maxDiscountPercent"), 100),
    ownerApprovalDiscountPercent: num(get("business.ownerApprovalDiscountPercent"), 20),
    plan,
    invoiceAccent: get("invoice.accent") ?? "#1d68d8",
    invoiceFooter: get("invoice.footer") ?? "",
    invoiceTerms: get("invoice.terms") ?? "",
    paymentInfo: get("invoice.paymentInfo") ?? "",
    invoiceBrandingEnabled: bool(get("invoice.brandingEnabled")),
    invoiceShowPartnerIdentity: bool(get("invoice.showPartnerIdentity")),
    invoiceLogoEnabled: bool(get("invoice.logoEnabled")),
    whatsappEnabled: bool(get("whatsapp.enabled"), true),
    whatsappSimulate: bool(get("whatsapp.simulate"), true),
    whatsappSender: get("whatsapp.sender") ?? "",
    whatsappProvider: (() => {
      const raw = get("whatsapp.provider");
      return raw === "fonnte" || raw === "wablas" || raw === "gateway" ? raw : "meta";
    })(),
    whatsappFonnteToken: get("whatsapp.fonnteToken") ?? "",
    whatsappWablasToken: get("whatsapp.wablasToken") ?? "",
    whatsappWablasUrl: get("whatsapp.wablasUrl") ?? "",
    notifyOnStatusChange: bool(get("whatsapp.notifyOnStatusChange"), true),
    templates: parseTemplates(map.get("whatsapp.templates")),
    qrisEnabled: bool(get("qris.enabled")),
    qrisImage: get("qris.imageUrl") ?? "",
    qrisMerchantName: get("qris.merchantName") ?? "",
    qrisInstructions: get("qris.instructions") ?? "",
    qrisWhatsappNumber: get("qris.whatsappNumber") ?? "",
  };
}

/** Persist settings; unknown keys are ignored so callers cannot inject rows. */
export async function saveSettings(patch: Record<string, string>): Promise<void> {
  const entries = Object.entries(patch).filter(([key]) => SETTING_KEYS.includes(key));
  if (entries.length === 0) return;
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.setting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      }),
    ),
  );
}

export function settingDefaults(): Record<string, string> {
  return { ...DEFAULTS };
}

/**
 * Plan gating. These flags are the single source of truth for which premium
 * features are available, so the UI never advertises a paid feature as active
 * when the current plan does not include it.
 */
export function planFeatures(plan: Plan) {
  return {
    customBranding: plan === "STANDARD" || plan === "BUSINESS",
    whatsapp: plan !== "FREE",
    excelExport: true,
    partnerPortal: true,
    prioritySupport: plan === "BUSINESS",
  };
}
