import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createIntake, listIntakeBatches } from "@/lib/partner-ops";
import { intakeSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partner.ops");
    const params = new URL(request.url).searchParams;
    const result = await listIntakeBatches({
      q: params.get("q"),
      partnerId: params.get("partnerId"),
      status: params.get("status"),
      month: params.get("month"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("partner.ops");
    assertSameOrigin(request);
    const body = await parseBody(request, intakeSchema);
    return ok(await createIntake(body, user, { ip: getIp(request) }), 201);
  });
}