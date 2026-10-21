import { handle, intParam, ok, requireApiUser } from "@/lib/api";
import { auditSummary, listAuditLogs } from "@/lib/audit";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("audit.view");
    const params = new URL(request.url).searchParams;
    const [result, summary] = await Promise.all([
      listAuditLogs({
        q: params.get("q"),
        entity: params.get("entity"),
        action: params.get("action"),
        page: intParam(params.get("page"), 1, 1),
        pageSize: intParam(params.get("pageSize"), 25, 1, 100),
      }),
      auditSummary(),
    ]);
    return ok({ ...result, summary });
  });
}
