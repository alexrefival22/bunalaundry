import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createPartner, listPartners } from "@/lib/partners";
import { partnerSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partners.view");
    const params = new URL(request.url).searchParams;
    const result = await listPartners({
      q: params.get("q"),
      status: params.get("status"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("partners.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, partnerSchema);
    return ok(await createPartner(body, user, { ip: getIp(request) }), 201);
  });
}
