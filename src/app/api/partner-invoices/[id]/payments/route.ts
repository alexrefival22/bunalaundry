import { assertSameOrigin, getIp, handle, ok, parseBody, requireApiUser } from "@/lib/api";
import { recordPartnerInvoicePayment } from "@/lib/partner-invoices";
import { partnerPaymentSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser("partner.invoice");
    assertSameOrigin(request);
    const { id } = await ctx.params;
    const body = await parseBody(request, partnerPaymentSchema);
    return ok(await recordPartnerInvoicePayment(id, body, user, { ip: getIp(request) }), 201);
  });
}