import { assertSameOrigin, getIp, handle, intParam, ok, parseBody, requireApiUser } from "@/lib/api";
import { createService, listServices, serviceSummary } from "@/lib/services";
import { serviceSchema } from "@/lib/validation";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("services.view");
    const params = new URL(request.url).searchParams;
    const result = await listServices({
      q: params.get("q"),
      category: params.get("category"),
      status: params.get("status"),
      page: intParam(params.get("page"), 1, 1),
      pageSize: intParam(params.get("pageSize"), 20, 1, 100),
    });
    const summary = params.get("summary") === "1" ? await serviceSummary() : undefined;
    return ok({ ...result, summary });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("services.manage");
    assertSameOrigin(request);
    const body = await parseBody(request, serviceSchema);
    const service = await createService(body, user, { ip: getIp(request) });
    return ok(service, 201);
  });
}
