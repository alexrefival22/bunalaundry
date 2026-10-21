import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createTreatment, listTreatments, treatmentOptions } from "@/lib/services";
import { treatmentSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("services.view");
    const params = new URL(request.url).searchParams;

    if (params.get("mode") === "options") {
      return ok(await treatmentOptions());
    }

    const result = await listTreatments({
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
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, treatmentSchema);
    const treatment = await createTreatment(body, user, { ip: getIp(request) });
    return ok(treatment, 201);
  });
}
