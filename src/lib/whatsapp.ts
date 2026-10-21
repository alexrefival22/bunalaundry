import { prisma } from "./db";
import { getSettings, type AppSettings } from "./settings";
import { formatDate, formatDateTime, formatIDR } from "./format";
import { PAYMENT_STATUS_LABELS, type NotificationEvent, type PaymentStatus } from "./constants";
import { publicInvoiceUrl } from "./signed-link";

/**
 * Optional WhatsApp integration.
 *
 * When credentials are absent (or simulate mode is on) messages are still
 * recorded in NotificationLog with status SIMULATED so the user can see exactly
 * what would have been sent, without a provider and without sending data out.
 */

export type WhatsappConfig = {
  configured: boolean;
  simulated: boolean;
  sender: string;
  missing: string[];
};

export function whatsappConfig(): WhatsappConfig {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ?? "";
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() ?? "";
  const missing: string[] = [];
  if (!phoneNumberId) missing.push("WHATSAPP_PHONE_NUMBER_ID");
  if (!accessToken) missing.push("WHATSAPP_ACCESS_TOKEN");
  return {
    configured: missing.length === 0,
    simulated: (process.env.WHATSAPP_SIMULATE ?? "true") !== "false",
    sender: process.env.WHATSAPP_SENDER?.trim() ?? "",
    missing,
  };
}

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

export type SendStatus = "PENDING" | "SENT" | "FAILED" | "SIMULATED" | "SKIPPED";

export type SendResult = {
  id: string | null;
  status: SendStatus;
  error?: string;
};

export type SendParams = {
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

  if (!params.force) {
    const existing = await prisma.notificationLog.findUnique({ where: { dedupeKey } });
    if (existing) {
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

  const config = whatsappConfig();
  if (!config.configured || settings.whatsappSimulate || config.simulated) {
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
          to: recipient,
          type: "text",
          text: { preview_url: false, body: params.message },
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
    await prisma.notificationLog.update({
      where: { id: logId },
      data: {
        status: "SENT",
        attempts: 1,
        providerMessageId: payload.messages?.[0]?.id ?? null,
        sentAt: new Date(),
      },
    });
    return { id: logId, status: "SENT" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengirim pesan WhatsApp.";
    await prisma.notificationLog.update({
      where: { id: logId },
      data: { status: "FAILED", attempts: 1, error: message.slice(0, 500) },
    });
    return { id: logId, status: "FAILED", error: message };
  }
}

// ------------------------------------------------------ order notifications

export type OrderNotificationInput = {
  orderId: string;
  event: NotificationEvent;
  userId?: string | null;
  force?: boolean;
  settings?: AppSettings;
};

/** Notification-triggering events ignore the "notify on status change" switch. */
const ALWAYS_NOTIFY: NotificationEvent[] = ["ORDER_RECEIVED", "INVOICE", "PAYMENT_REMINDER"];

export async function sendOrderNotification(input: OrderNotificationInput): Promise<SendResult> {
  const settings = input.settings ?? (await getSettings());
  if (!settings.whatsappEnabled) {
    return { id: null, status: "SKIPPED", error: "Notifikasi WhatsApp dinonaktifkan di Pengaturan." };
  }
  if (!settings.notifyOnStatusChange && !ALWAYS_NOTIFY.includes(input.event)) {
    return { id: null, status: "SKIPPED", error: "Notifikasi perubahan status dinonaktifkan." };
  }

  const order = await prisma.order.findUnique({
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
  };

  const message = renderTemplate(settings.templates[input.event], vars).trim();

  return sendWhatsapp({
    to: phone,
    message,
    event: input.event,
    orderId: order.id,
    partnerId: order.partnerId,
    userId: input.userId ?? null,
    dedupeKey: `order:${order.id}:${input.event}`,
    force: input.force,
    settings,
  });
}

export type PartnerInvoiceNotificationInput = {
  invoiceId: string;
  userId?: string | null;
  force?: boolean;
  settings?: AppSettings;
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
  const settings = input.settings ?? (await getSettings());
  if (!settings.whatsappEnabled) {
    return { id: null, status: "SKIPPED", error: "Notifikasi WhatsApp dinonaktifkan di Pengaturan." };
  }

  const invoice = await prisma.partnerInvoice.findUnique({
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
  };

  return sendWhatsapp({
    to: invoice.partner.phone,
    message: renderTemplate(settings.templates.PARTNER_INVOICE, vars).trim(),
    event: "PARTNER_INVOICE",
    partnerId: invoice.partnerId,
    userId: input.userId ?? null,
    dedupeKey: `partner-invoice:${invoice.id}`,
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