import { NextResponse } from "next/server";
import { ApiError, handle, requireApiUser } from "@/lib/api";
import { invoicePdfFileName, renderInvoicePdf } from "@/lib/invoice-pdf";
import { getInvoiceView } from "@/lib/invoices";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Unduh invoice sebagai PDF native (bukan hasil print browser).
 * Isi diambil dari snapshot sehingga dokumen lama tetap sama.
 */
export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("invoices.view");
    const { id } = await ctx.params;

    const view = await getInvoiceView(id);
    if (!view) throw new ApiError(404, "Invoice tidak ditemukan.");
    if (!view.snapshot) {
      throw new ApiError(422, "Snapshot invoice tidak terbaca sehingga PDF tidak dapat dibuat.");
    }

    const pdf = await renderInvoicePdf({ snapshot: view.snapshot, live: view.live });
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${invoicePdfFileName(view.invoice.invoiceNo)}"`,
        "cache-control": "no-store",
      },
    });
  });
}
