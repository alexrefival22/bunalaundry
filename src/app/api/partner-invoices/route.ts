import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createPartnerInvoice, listPartnerInvoices } from "@/lib/partner-invoices";
import { partnerInvoiceSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partner.invoice");
    const params = new URL(request.url).searchParams;
    const result = await listPartnerInvoices({
      q: params.get("q"),
      status: params.get("status"),
      partnerId: params.get("partnerId"),
      month: params.get("month"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("partner.invoice");
    assertSameOrigin(request);
    const body = await parseBody(request, partnerInvoiceSchema);
    return ok(await createPartnerInvoice(body, user, { ip: getIp(request) }), 201);
  });
}