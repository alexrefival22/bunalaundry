import { assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { voidPartnerInvoice } from "@/lib/partner-invoices";
import { partnerInvoiceVoidSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Batalkan invoice partner (hanya bila belum ada pembayaran). */
export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partner.invoice");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, partnerInvoiceVoidSchema);
    return ok(await voidPartnerInvoice(id, body.reason, user, { ip: getIp(request) }));
  });
}