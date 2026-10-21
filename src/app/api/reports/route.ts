import { handle, ok, requireApiUser } from "@/lib/api";
import { buildReport, previousPeriodTotals, resolveRange } from "@/lib/reports";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("reports.view");
    const params = new URL(request.url).searchParams;
    const range = resolveRange(params.get("from"), params.get("to"));
    const [report, previous] = await Promise.all([
      buildReport(range.from, range.to),
      previousPeriodTotals(range),
    ]);
    return ok({ ...report, previous });
  });
}
