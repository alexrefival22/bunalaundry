import { fail, getIp, handle, ok, rateLimit } from "@/lib/api";
import {
  buildQrisWhatsappHref,
  buildQrisWhatsappMessage,
  evaluateQrisEligibility,
} from "@/lib/qris";
import { getSettings } from "@/lib/settings";
import { publicOrderPayment } from "@/lib/tracking";
import { resolveQrisAccess } from "@/lib/tracking-lookup";

/**
 * Public, read-only QRIS payment info for ONE order.
 *
 * Financial data requires the signed per-order token from the tracking link.
 * A plain `orderNo` is deliberately NOT accepted here: order numbers are
 * sequential, so accepting one would allow enumeration of payment amounts.
 * Amounts come from the trusted order row — never from query params. Nothing is
 * written: opening the WhatsApp button does NOT mark the order as paid.
 */
export async function GET(request: Request) {
  return handle(async () => {
    rateLimit(`qris:${getIp(request) ?? "unknown"}`, 20, 60_000);

    const params = new URL(request.url).searchParams;
    const queryToken = params.get("t")?.trim() || null;
    const headerToken = request.headers.get("x-tracking-token")?.trim() || null;
    if (queryToken && headerToken && queryToken !== headerToken) {
      return fail(400, "Parameter tautan tidak konsisten.");
    }

    const orderNo = params.get("orderNo");
    const access = resolveQrisAccess({
      token: headerToken ?? queryToken,
      orderNo,
    });
    if (!access.ok) {
      if (access.error === "conflict") return fail(400, "Parameter tautan tidak konsisten.");
      if (access.error === "invalid_token") {
        return fail(403, "Tautan pembayaran tidak valid atau sudah kedaluwarsa.");
      }
      return orderNo?.trim()
        ? fail(403, "Rincian pembayaran hanya tersedia melalui tautan aman dari admin.")
        : fail(400, "Tautan pembayaran wajib disertakan.");
    }

    const [order, settings] = await Promise.all([
      publicOrderPayment(access.orderNo),
      getSettings().catch(() => null),
    ]);
    if (!order) return fail(404, "Pesanan tidak ditemukan. Periksa kembali nomor pesanan Anda.");

    const eligibility = evaluateQrisEligibility({
      enabled: Boolean(settings?.qrisEnabled),
      hasImage: Boolean(settings?.qrisImage),
      total: order.total,
      paid: order.paidAmount,
    });

    const message = settings
      ? buildQrisWhatsappMessage({
          businessName: settings.businessName || "Buna Laundry",
          orderNo: order.orderNo,
          total: order.total,
          outstanding: eligibility.outstanding,
        })
      : "";
    const whatsappHref = settings
      ? buildQrisWhatsappHref(settings.qrisWhatsappNumber, message)
      : null;

    const response = ok({
      orderNo: order.orderNo,
      payable: eligibility.payable,
      reason: eligibility.reason,
      paymentStatus: eligibility.paymentStatus,
      total: order.total,
      paidAmount: order.paidAmount,
      outstanding: eligibility.outstanding,
      qrisImage: settings?.qrisEnabled ? settings.qrisImage || null : null,
      merchantName: settings?.qrisMerchantName || settings?.businessName || "Buna Laundry",
      instructions: settings?.qrisInstructions || "",
      whatsappHref,
    });
    response.headers.set("cache-control", "no-store");
    return response;
  });
}