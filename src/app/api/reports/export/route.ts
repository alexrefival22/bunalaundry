import { NextResponse } from "next/server";
import { ApiError, handle, requireApiUser } from "@/lib/api";
import { writeAudit } from "@/lib/audit";
import { buildReportWorkbook } from "@/lib/export-excel";
import { resolveRange } from "@/lib/reports";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("reports.export");
    const params = new URL(request.url).searchParams;
    const range = resolveRange(params.get("from"), params.get("to"));

    let workbook: Awaited<ReturnType<typeof buildReportWorkbook>>;
    try {
      workbook = await buildReportWorkbook(range.from, range.to);
    } catch (error) {
      console.error("[reports] export failed:", error instanceof Error ? error.message : error);
      throw new ApiError(500, "Gagal membuat file Excel. Silakan coba lagi.");
    }

    await writeAudit({
      user,
      action: "REPORT_EXPORT",
      entity: "Report",
      after: { from: range.from, to: range.to, format: "XLSX" },
    });

    const body = new Uint8Array(workbook.buffer as unknown as ArrayBuffer);
    return new NextResponse(body, {
      status: 200,
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${workbook.filename}"`,
        "cache-control": "no-store",
      },
    });
  });
}
