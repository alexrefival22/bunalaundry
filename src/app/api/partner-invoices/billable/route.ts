import { ApiError, handle, ok, requireApiUser } from "@/lib/api";
import { billableOrders } from "@/lib/partner-invoices";

/** Pesanan partner yang bisa ditagihkan pada rentang tanggal tertentu. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partner.invoice");
    const params = new URL(request.url).searchParams;
    const partnerId = params.get("partnerId");
    const from = params.get("from");
    const to = params.get("to");

    if (!partnerId) throw new ApiError(422, "Partner wajib dipilih.");
    if (!from || !to) throw new ApiError(422, "Rentang tanggal wajib diisi.");

    const start = new Date(`${from}T00:00:00+07:00`);
    const end = new Date(`${to}T23:59:59+07:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new ApiError(422, "Format tanggal tidak valid.");
    }
    if (end.getTime() < start.getTime()) {
      throw new ApiError(422, "Tanggal akhir harus setelah tanggal awal.");
    }

    const orders = await billableOrders(partnerId, start, end);
    return ok({ orders, total: orders.reduce((sum, order) => sum + order.dueAmount, 0) });
  });
}