import { ApiError, handle, intParam, ok, requireApiUser } from "@/lib/api";
import { invoiceSummary, listInvoices } from "@/lib/invoices";

/** Daftar invoice (staff). Partner memakai portal partner. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireApiUser("invoices.view");
    if (user.role === "PARTNER") {
      throw new ApiError(403, "Gunakan portal partner untuk melihat invoice Anda.");
    }

    const url = new URL(request.url);
    const [result, summary] = await Promise.all([
      listInvoices({
        q: url.searchParams.get("q") ?? undefined,
        month: url.searchParams.get("month") ?? undefined,
        status: url.searchParams.get("status") ?? undefined,
        page: intParam(url.searchParams.get("page"), 1, 1, 100_000),
        pageSize: intParam(url.searchParams.get("pageSize"), 20, 5, 100),
      }),
      invoiceSummary(),
    ]);

    return ok({ ...result, summary });
  });
}
