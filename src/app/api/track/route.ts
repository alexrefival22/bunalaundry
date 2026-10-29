import { fail, getIp, handle, ok, rateLimit } from "@/lib/api";
import { publicOrderStatus } from "@/lib/tracking";
import { resolveTrackingLookup } from "@/lib/tracking-lookup";

/**
 * Public order tracking. The legacy `?orderNo=` lookup is kept for old links,
 * while new links use the signed `?t=` token (also accepted via the
 * `X-Tracking-Token` header so the token stays out of API access logs). The
 * projection is status-only and never includes payment amounts.
 */
export async function GET(request: Request) {
  return handle(async () => {
    rateLimit(`track:${getIp(request) ?? "unknown"}`, 10, 60_000);

    const params = new URL(request.url).searchParams;
    const headerToken = request.headers.get("x-tracking-token")?.trim() || null;
    const queryToken = params.get("t")?.trim() || null;
    if (headerToken && queryToken && headerToken !== queryToken) {
      return fail(400, "Parameter tautan tidak konsisten.");
    }
    const lookup = resolveTrackingLookup({
      token: headerToken ?? queryToken,
      orderNo: params.get("orderNo"),
    });
    if (!lookup.ok) {
      if (lookup.error === "invalid_token") {
        return fail(403, "Tautan pelacakan tidak valid atau sudah kedaluwarsa.");
      }
      if (lookup.error === "conflict") return fail(400, "Parameter tautan tidak konsisten.");
      return fail(400, "Nomor pesanan wajib diisi.");
    }

    const result = await publicOrderStatus(lookup.orderNo);
    if (!result) return fail(404, "Pesanan tidak ditemukan. Periksa kembali nomor pesanan Anda.");

    return ok(result);
  });
}