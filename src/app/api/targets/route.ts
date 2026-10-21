import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createTarget, listTargets } from "@/lib/targets";
import { revenueTargetSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("targets.view");
    const params = new URL(request.url).searchParams;
    const result = await listTargets({
      periodType: params.get("periodType"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    return ok(result);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("targets.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, revenueTargetSchema);
    return ok(await createTarget(body, user, { ip: getIp(request) }), 201);
  });
}
