import { fail, getIp, handle, ok, rateLimit } from "@/lib/api";
import { publicOrderStatus } from "@/lib/tracking";

/**
 * Public order tracking. Order-number only by design; a per-IP rate limit and a
 * narrow projection limit what a guessing party can harvest. A missing order
 * returns the same 404 as a wrong one so the endpoint does not reveal which
 * numbers exist.
 */
export async function GET(request: Request) {
  return handle(async () => {
    rateLimit(`track:${getIp(request) ?? "unknown"}`, 10, 60_000);

    const raw = new URL(request.url).searchParams.get("orderNo");
    const orderNo = raw?.trim() ?? "";
    if (!orderNo) return fail(400, "Nomor pesanan wajib diisi.");

    const result = await publicOrderStatus(orderNo);
    if (!result) return fail(404, "Pesanan tidak ditemukan. Periksa kembali nomor pesanan Anda.");

    return ok(result);
  });
}