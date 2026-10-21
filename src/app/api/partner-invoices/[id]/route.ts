import { ApiError, handle, ok, requireApiUser } from "@/lib/api";
import { getPartnerInvoice } from "@/lib/partner-invoices";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("partner.invoice");
    const { id } = await ctx.params;
    const detail = await getPartnerInvoice(id);
    if (!detail) throw new ApiError(404, "Invoice partner tidak ditemukan.");
    return ok(detail);
  });
}