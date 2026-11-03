import type { Prisma } from "@prisma/client";
import { gatewayToken } from "./whatsapp-gateway";
import { enqueueGateway } from "./whatsapp-outbox";
import { prisma } from "./db";
import { getSettings, type AppSettings } from "./settings";
import { formatDate, formatDateTime, formatIDR } from "./format";
import { PAYMENT_STATUS_LABELS, PARTNER_INVOICE_STATUS_LABELS, paymentMethodLabel, type NotificationEvent, type PaymentStatus } from "./constants";
import { publicInvoiceUrl, publicTrackUrl } from "./signed-link";

/**
 * Optional WhatsApp integration.
 *
 * When credentials are absent (or simulate mode is on) messages are still
 * recorded in NotificationLog with status SIMULATED so the user can see exactly
 * what would have been sent, without a provider and without sending data out.
 */

export type WhatsappProvider = "meta" | "fonnte" | "wablas" | "gateway";

export type WhatsappConfig = {
  configured: boolean;
  simulated: boolean;
  sender: string;
  missing: string[];
  provider: WhatsappProvider;
};

/**
 * Konfigurasi WhatsApp dibaca dari Pengaturan (database) untuk provider, token
 * Fonnte/Wablas, dan nomor pengirim; kredensial Meta (Cloud API) dan flag
 * simulasi tetap dibaca dari variabel environment.
 */
export function whatsappConfig(settings: AppSettings): WhatsappConfig {
  const provider: WhatsappProvider =
    settings.whatsappProvider === "fonnte" || settings.whatsappProvider === "wablas" || settings.whatsappProvider === "gateway"
      ? settings.whatsappProvider
      : "meta";
  const missing: string[] = [];
  if (provider === "gateway") {
    if (!gatewayToken()) missing.push("BUNA_SEND_TOKEN");
  } else if (provider === "fonnte") {
    if (!fonnteToken(settings)) missing.push("Token Fonnte");
  } else if (provider === "wablas") {
    if (!wablasToken(settings)) missing.push("Token Wablas");
    if (!wablasApiUrl(settings)) missing.push("URL Wablas");
  } else {
    if (!process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()) missing.push("WHATSAPP_PHONE_NUMBER_ID");
    if (!process.env.WHATSAPP_ACCESS_TOKEN?.trim()) missing.push("WHATSAPP_ACCESS_TOKEN");
  }
  return {
    configured: missing.length === 0,
    simulated: settings.whatsappSimulate,
    sender: settings.whatsappSender,
    missing,
    provider,
  };
}

/** Token Fonnte dari Pengaturan; fallback ke env untuk migrasi yang mulus. */
export function fonnteToken(settings: AppSettings): string {
  return settings.whatsappFonnteToken?.trim() || process.env.FONNTE_TOKEN?.trim() || "";
}

/** Token Wablas dari Pengaturan; fallback ke env untuk migrasi yang mulus. */
export function wablasToken(settings: AppSettings): string {
  return settings.whatsappWablasToken?.trim() || process.env.WABLAS_TOKEN?.trim() || "";
}

/**
 * Base URL server Wablas (mis. `https://paris.wablas.com`) dari Pengaturan;
 * fallback ke env. Wablas v2 memakai subdomain per akun (`xxx.wablas.com`).
 */
export function wablasApiUrl(settings: AppSettings): string {
  return (settings.whatsappWablasUrl?.trim() || process.env.WABLAS_URL?.trim() || "").replace(/\/+$/, "");
}

export const WHATSAPP_PROVIDER_LABELS: Record<WhatsappProvider, string> = {
  gateway: "BUNA WhatsApp Gateway",
  meta: "WhatsApp Cloud API (Meta)",
  fonnte: "Fonnte",
  wablas: "Wablas",
};

/** Normalises Indonesian numbers to the 62812… form used by the API. */
export function normalizePhone(input: string | null | undefined): string {
  const digits = (input ?? "").replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export function isValidPhone(phone: string): boolean {
  return /^62\d{7,15}$/.test(phone);
}

export function maskPhone(phone: string): string {
  if (phone.length < 8) return phone;
  return `${phone.slice(0, 4)}****${phone.slice(-3)}`;
}

/** Replaces {placeholder} tokens, leaving unknown tokens untouched. */
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match);
}

export type SendStatus = "QUEUED" | "UNKNOWN" | "UNCERTAIN" | "PENDING" | "SENT" | "FAILED" | "SIMULATED" | "SKIPPED";

export type SendResult = {
  id: string | null;
  status: SendStatus;
  error?: string;
};

export type SendParams = {
  tx?: Prisma.TransactionClient;
  to: string | null | undefined;
  message: string;
  event: string;
  orderId?: string | null;
  partnerId?: string | null;
  userId?: string | null;
  dedupeKey?: string;
  force?: boolean;
  settings?: AppSettings;
};

export async function sendWhatsapp(params: SendParams): Promise<SendResult> {
  const settings = params.settings ?? (await getSettings());

  if (!settings.whatsappEnabled) {
    return { id: null, status: "SKIPPED", error: "Notifikasi WhatsApp dinonaktifkan di Pengaturan." };
  }

  const recipient = normalizePhone(params.to);
  const dedupeKey = params.dedupeKey ?? `${params.event}:${params.orderId ?? recipient}`;

  if (settings.whatsappProvider === "gateway") {
    return enqueueGateway({ ...params, settings }, recipient, dedupeKey);
  }

  if (!isValidPhone(recipient)) {
    const log = await prisma.notificationLog.create({
      data: {
        event: params.event,
        recipient: (params.to ?? "").slice(0, 32),
        message: params.message,
        status: "FAILED",
        error: "Nomor WhatsApp tidak valid atau belum diisi.",
        attempts: 0,
        dedupeKey: params.force ? `${dedupeKey}:${Date.now()}` : dedupeKey,
        orderId: params.orderId ?? null,
        partnerId: params.partnerId ?? null,
        createdById: params.userId ?? null,
      },
    });
    return { id: log.id, status: "FAILED", error: "Nomor WhatsApp tidak valid atau belum diisi." };
  }

  {
    const existing = await prisma.notificationLog.findUnique({ where: { dedupeKey } });
    if (existing && (!params.force || ["PENDING", "QUEUED", "UNKNOWN", "UNCERTAIN"].includes(existing.status))) {
      return { id: existing.id, status: existing.status as SendStatus, error: existing.error ?? undefined };
    }
  }

  const finalKey = params.force ? `${dedupeKey}:${Date.now()}` : dedupeKey;
  let logId: string;
  try {
    const log = await prisma.notificationLog.create({
      data: {
        event: params.event,
        recipient,
        message: params.message,
        status: "PENDING",
        dedupeKey: finalKey,
        orderId: params.orderId ?? null,
        partnerId: params.partnerId ?? null,
        createdById: params.userId ?? null,
      },
    });
    logId = log.id;
  } catch {
    const existing = await prisma.notificationLog.findUnique({ where: { dedupeKey: finalKey } });
    return { id: existing?.id ?? null, status: (existing?.status as SendStatus) ?? "SKIPPED" };
  }

  const config = whatsappConfig(settings);
  if (!config.configured || config.simulated) {
    const note = config.configured
      ? "Mode simulasi aktif — pesan tidak dikirim ke WhatsApp."
      : `Mode simulasi — kredensial belum diisi (${config.missing.join(", ")}).`;
    await prisma.notificationLog.update({
      where: { id: logId },
      data: { status: "SIMULATED", attempts: 1, error: note },
    });
    return { id: logId, status: "SIMULATED", error: note };
  }

  try {
    const providerMessageId =
      config.provider === "fonnte"
        ? await sendViaFonnte(recipient, params.message, settings)
        : config.provider === "wablas"
          ? await sendViaWablas(recipient, params.message, settings)
          : await sendViaMetaCloud(recipient, params.message);
    await prisma.notificationLog.update({
      where: { id: logId },
      data: {
        status: "SENT",
        attempts: 1,
        providerMessageId,
        sentAt: new Date(),
      },
    });
    return { id: logId, status: "SENT" };
  } catch (error) {
    const message = describeSendError(error);
    await prisma.notificationLog.update({
      where: { id: logId },
      data: { status: "FAILED", attempts: 1, error: message.slice(0, 500) },
    });
    return { id: logId, status: "FAILED", error: message };
  }
}

/** Sertakan kode penyebab untuk error jaringan (mis. ENOTFOUND) agar mudah dibaca. */
function describeSendError(error: unknown): string {
  if (!(error instanceof Error)) return "Gagal mengirim pesan WhatsApp.";
  const cause = (error as { cause?: { code?: string } }).cause;
  return cause?.code ? `${error.message} (${cause.code})` : error.message;
}

/** Kirim lewat WhatsApp Cloud API (Meta Graph, v21.0). */
async function sendViaMetaCloud(to: string, message: string): Promise<string | null> {
  const response = await fetch(
    `https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body: message },
      }),
    },
  );
  const payload = (await response.json().catch(() => ({}))) as {
    messages?: { id?: string }[];
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(payload.error?.message ?? `WhatsApp API merespons HTTP ${response.status}.`);
  }
  return payload.messages?.[0]?.id ?? null;
}

/**
 * Kirim lewat Fonnte (api.fonnte.com/send). `target` menerima format 628… yang
 * sudah dinormalisasi, dan header `Authorization` berupa token perangkat Fonnte
 * (tanpa prefix "Bearer").
 */
async function sendViaFonnte(to: string, message: string, settings: AppSettings): Promise<string | null> {
  const token = fonnteToken(settings);
  const response = await fetch("https://api.fonnte.com/send", {
    method: "POST",
    headers: {
      Authorization: token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ target: to, message }),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    status?: boolean;
    id?: string;
    reason?: string;
    detail?: string;
  };
  if (!response.ok || payload.status === false) {
    throw new Error(payload.reason ?? payload.detail ?? `Fonnte merespons HTTP ${response.status}.`);
  }
  return payload.id ?? null;
}

/**
 * Kirim lewat Wablas (https://api.wablas.com/api/send-message). `phone` menerima
 * format 628… yang sudah dinormalisasi, dan header `Authorization` berupa token
 * perangkat Wablas (tanpa prefix "Bearer").
 */
async function sendViaWablas(to: string, message: string, settings: AppSettings): Promise<string | null> {
  const token = wablasToken(settings);
  const baseUrl = wablasApiUrl(settings);
  const response = await fetch(`${baseUrl}/api/send-message`, {
    method: "POST",
    headers: {
      Authorization: token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ phone: to, message }),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    status?: boolean;
    message?: string;
    data?: { id?: string };
  };
  if (!response.ok || payload.status === false) {
    throw new Error(payload.message ?? `Wablas merespons HTTP ${response.status}.`);
  }
  return payload.data?.id ?? null;
}

// ------------------------------------------------------ order notifications

export type OrderNotificationInput = {
  tx?: Prisma.TransactionClient;
  orderId: string;
  event: NotificationEvent;
  userId?: string | null;
  force?: boolean;
  settings?: AppSettings;
  /** Receipt-specific identity ensures distinct installments are never deduplicated together. */
  payment?: { receiptNo: string; amount: number; method: string };
};

/** Notification-triggering events ignore the "notify on status change" switch. */
const ALWAYS_NOTIFY: NotificationEvent[] = ["ORDER_RECEIVED", "INVOICE", "PAYMENT_REMINDER", "PAYMENT_RECEIVED"];

export async function sendOrderNotification(input: OrderNotificationInput): Promise<SendResult> {
  if (input.event === "PAYMENT_RECEIVED" && !input.payment?.receiptNo) {
    return { id: null, status: "SKIPPED", error: "Nomor bukti pembayaran wajib tersedia untuk notifikasi pembayaran." };
  }
  const settings = input.settings ?? (await getSettings());
  if (!settings.whatsappEnabled) {
    return { id: null, status: "SKIPPED", error: "Notifikasi WhatsApp dinonaktifkan di Pengaturan." };
  }
  if (!settings.notifyOnStatusChange && !ALWAYS_NOTIFY.includes(input.event)) {
    return { id: null, status: "SKIPPED", error: "Notifikasi perubahan status dinonaktifkan." };
  }

  const order = await (input.tx ?? prisma).order.findUnique({
    where: { id: input.orderId },
    include: { customer: true, partner: true, invoice: true },
  });
  if (!order) return { id: null, status: "SKIPPED", error: "Pesanan tidak ditemukan." };

  const isPartnerOrder = order.type === "PARTNER" && !!order.partner;
  const recipientName = isPartnerOrder ? order.partner!.name : (order.customer?.name ?? "Pelanggan");
  const phone = isPartnerOrder ? order.partner?.phone : order.customer?.phone;

  const vars: Record<string, string> = {
    customer: recipientName,
    order_no: order.orderNo,
    total: formatIDR(order.total),
    payment_status: PAYMENT_STATUS_LABELS[order.paymentStatus as PaymentStatus] ?? order.paymentStatus,
    due: order.estimatedDoneAt ? formatDateTime(order.estimatedDoneAt) : "menyesuaikan antrean",
    business: settings.businessName,
    invoice_url: order.invoice ? publicInvoiceUrl(order.invoice.id) : "",
    tracking_url: publicTrackUrl(order.orderNo),
    receipt_no: input.payment?.receiptNo ?? "",
    payment_amount: input.payment ? formatIDR(input.payment.amount) : "",
    payment_method: input.payment ? paymentMethodLabel(input.payment.method) : "",
    due_amount: formatIDR(order.dueAmount),
  };

  const message = renderTemplate(settings.templates[input.event], vars).trim();

  return sendWhatsapp({
    tx: input.tx,
    to: phone,
    message,
    event: input.event,
    orderId: order.id,
    partnerId: order.partnerId,
    userId: input.userId ?? null,
    dedupeKey: input.event === "PAYMENT_RECEIVED"
      ? `order:${order.id}:${input.event}:${input.payment!.receiptNo}`
      : `order:${order.id}:${input.event}`,
    force: input.force,
    settings,
  });
}

export type PartnerInvoiceNotificationInput = {
  tx?: Prisma.TransactionClient;
  invoiceId: string;
  userId?: string | null;
  force?: boolean;
  settings?: AppSettings;
  payment?: { receiptNo: string; receiptNos?: string[]; amount: number; method: string };
};

/**
 * Notifikasi ke partner saat invoice rekap diterbitkan.
 *
 * `dedupeKey` per invoice mencegah pesan ganda bila invoice yang sama
 * diterbitkan ulang notifikasinya; pakai `force` untuk kirim ulang manual.
 */
export async function sendPartnerInvoiceNotification(
  input: PartnerInvoiceNotificationInput,
): Promise<SendResult> {
  if (input.payment && !input.payment.receiptNo.trim()) {
    return { id: null, status: "SKIPPED", error: "Referensi pembayaran wajib tersedia untuk notifikasi invoice partner." };
  }
  const settings = input.settings ?? (await getSettings());
  if (!settings.whatsappEnabled) {
    return { id: null, status: "SKIPPED", error: "Notifikasi WhatsApp dinonaktifkan di Pengaturan." };
  }

  const invoice = await (input.tx ?? prisma).partnerInvoice.findUnique({
    where: { id: input.invoiceId },
    include: {
      partner: { select: { id: true, name: true, phone: true } },
      _count: { select: { orders: true } },
    },
  });
  if (!invoice) return { id: null, status: "SKIPPED", error: "Invoice partner tidak ditemukan." };

  const vars: Record<string, string> = {
    partner: invoice.partner.name,
    invoice_no: invoice.invoiceNo,
    period: `${formatDate(invoice.periodStart)} - ${formatDate(invoice.periodEnd)}`,
    order_count: String(invoice._count.orders),
    total: formatIDR(invoice.total),
    due_date: formatDate(invoice.dueAt),
    payment_info: settings.paymentInfo,
    business: settings.businessName,
    receipt_no: input.payment?.receiptNo ?? "",
    receipt_nos: input.payment?.receiptNos?.join(", ") ?? input.payment?.receiptNo ?? "",
    payment_amount: input.payment ? formatIDR(input.payment.amount) : "",
    payment_method: input.payment ? paymentMethodLabel(input.payment.method) : "",
    due_amount: formatIDR(Math.max(0, invoice.total - invoice.paidAmount)),
    payment_status: PARTNER_INVOICE_STATUS_LABELS[invoice.status as keyof typeof PARTNER_INVOICE_STATUS_LABELS] ?? invoice.status,
  };

  return sendWhatsapp({
    tx: input.tx,
    to: invoice.partner.phone,
    message: renderTemplate(settings.templates[input.payment ? "PARTNER_PAYMENT_RECEIVED" : "PARTNER_INVOICE"], vars).trim(),
    event: input.payment ? "PARTNER_PAYMENT_RECEIVED" : "PARTNER_INVOICE",
    partnerId: invoice.partnerId,
    userId: input.userId ?? null,
    dedupeKey: input.payment ? `partner-invoice:${invoice.id}:PARTNER_PAYMENT_RECEIVED:${input.payment.receiptNo}` : `partner-invoice:${invoice.id}`,
    force: input.force,
    settings,
  });
}

export async function notificationHistory(orderId: string) {
  return prisma.notificationLog.findMany({
    where: { orderId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}
