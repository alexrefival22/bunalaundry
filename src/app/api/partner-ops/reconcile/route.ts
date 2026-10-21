import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createAdjustment, listAdjustments, outstandingOverview } from "@/lib/partner-ops";
import { adjustmentSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("partner.ops");
    const params = new URL(request.url).searchParams;
    const partnerId = params.get("partnerId");

    const [outstanding, adjustments] = await Promise.all([
      outstandingOverview({ partnerId }),
      listAdjustments({
        partnerId,
        page: intParam(params.get("page"), 1, 1),
        pageSize: intParam(params.get("pageSize"), 20, 1, 100),
      }),
    ]);

    return ok({ outstanding, adjustments });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("partner.ops");
    assertSameOrigin(request);
    const body = await parseBody(request, adjustmentSchema);
    return ok(await createAdjustment(body, user, { ip: getIp(request) }), 201);
  });
}