import { createHash } from "node:crypto";
import { prisma } from "./db";
import { getSettings } from "./settings";
import { gatewayToken, lookupGateway, submitGateway, type GatewayResult } from "./whatsapp-gateway";
import type { SendParams, SendResult, SendStatus } from "./whatsapp";

/** The unique business key is retained even for force requests. No blind resend. */
export async function enqueueGateway(params: SendParams, recipient: string, dedupeKey: string): Promise<SendResult> {
  if (params.event === "TEST") {
    dedupeKey = `gateway-test:${createHash("sha256").update(JSON.stringify([params.userId, recipient, params.message])).digest("hex")}`;
  }
  const settings = params.settings ?? await getSettings();
  const valid = /^62\d{7,15}$/.test(recipient) && !!params.message.trim() && params.message.length <= 4096;
  const simulated = settings.whatsappSimulate || !gatewayToken();
  const status = !valid ? "FAILED" : simulated ? "SIMULATED" : "PENDING";
  const error = !valid ? "Nomor atau isi pesan gateway tidak valid (maksimal 4096 karakter)."
    : simulated ? "Mode simulasi atau token gateway belum tersedia; pesan tidak dikirim." : null;
  try {
    const data = {
      recipient, message: params.message, event: params.event, dedupeKey, status, error,
      orderId: params.orderId, partnerId: params.partnerId, createdById: params.userId,
      ...(status === "PENDING" ? { gatewayOutbox: { create: {
        idempotencyKey: `buna:${createHash("sha256").update(dedupeKey).digest("hex")}`,
      } } } : {}),
    };
    const log = params.tx
      ? await params.tx.notificationLog.upsert({ where: { dedupeKey }, create: data, update: {} })
      : await prisma.notificationLog.create({ data });
    return { id: log.id, status: log.status as SendStatus, error: log.error ?? undefined };
  } catch (err) {
    if (params.tx) throw err; // A database error aborts the business transaction.
    if (!err || typeof err !== "object" || !("code" in err) || err.code !== "P2002") throw err;
    const existing = await prisma.notificationLog.findUniqueOrThrow({ where: { dedupeKey } });
    return { id: existing.id, status: existing.status as SendStatus, error: existing.error ?? undefined };
  }
}

async function recordResult(id: string, expectedStatus: string, result: GatewayResult) {
  await prisma.$transaction(async (tx) => {
    const updated = await tx.gatewayOutbox.updateMany({
      where: { id, status: expectedStatus },
      data: { status: result.status, ...(result.id ? { gatewayMessageId: result.id } : {}), checkedAt: new Date() },
    });
    if (!updated.count) return;
    const row = await tx.gatewayOutbox.findUniqueOrThrow({ where: { id } });
    await tx.notificationLog.update({ where: { id: row.notificationId }, data: {
      status: result.status, providerMessageId: row.gatewayMessageId,
      error: result.error ?? (result.status === "UNKNOWN" || result.status === "UNCERTAIN"
        ? "Status belum pasti. Jangan kirim ulang; verifikasi pada gateway/WhatsApp." : null),
      ...(result.status === "SENT" ? { sentAt: new Date() } : {}),
    } });
  });
}

/** One bounded worker pass. Run separately from web requests; no in-memory queue. */
export async function processGatewayOutbox(limit = 10): Promise<{ submitted: number; checked: number }> {
  const result = { submitted: 0, checked: 0 };
  // Two explicit switches keep development and unapproved installations inert.
  if (process.env.WHATSAPP_GATEWAY_SEND_ENABLED !== "true" || !gatewayToken()) return result;
  const settings = await getSettings();
  if (!settings.whatsappEnabled || settings.whatsappSimulate || settings.whatsappProvider !== "gateway") return result;
  const take = Math.min(50, Math.max(1, Math.trunc(limit) || 10));
  const rows = await prisma.gatewayOutbox.findMany({
    where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, take, include: { notification: true },
  });
  for (const row of rows) {
    const current = await getSettings();
    if (!current.whatsappEnabled || current.whatsappSimulate || current.whatsappProvider !== "gateway") break;
    // Claim before network I/O. A crash here leaves UNKNOWN, which is never POSTed again.
    const claimed = await prisma.$transaction(async (tx) => {
      const claim = await tx.gatewayOutbox.updateMany({ where: { id: row.id, status: "PENDING" }, data: { status: "UNKNOWN" } });
      if (claim.count) await tx.notificationLog.update({ where: { id: row.notificationId }, data: {
        status: "UNKNOWN", attempts: { increment: 1 }, error: "Pengiriman dimulai; hasil belum dikonfirmasi.",
      } });
      return claim.count;
    });
    if (!claimed) continue;
    const response = await submitGateway(row.notification.recipient, row.notification.message, row.idempotencyKey);
    await recordResult(row.id, "UNKNOWN", response);
    result.submitted++;
  }
  const pending = await prisma.gatewayOutbox.findMany({
    where: { status: { in: ["QUEUED", "UNKNOWN", "UNCERTAIN"] }, gatewayMessageId: { not: null } },
    orderBy: [{ checkedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }], take,
  });
  for (const row of pending) {
    const response = await lookupGateway(row.gatewayMessageId!);
    // A failed lookup does not downgrade a known queued/uncertain state.
    await recordResult(row.id, row.status, response.status === "UNKNOWN"
      ? { ...response, status: row.status as GatewayResult["status"] } : response);
    result.checked++;
  }
  return result;
}
