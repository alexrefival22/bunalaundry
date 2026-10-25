import { NextResponse } from "next/server";
import { ApiError, handle, requireApiUser } from "@/lib/api";
import { partnerInvoiceStatusLabel } from "@/lib/constants";
import { getPartnerInvoice, partnerInvoiceBusiness } from "@/lib/partner-invoices";
import { partnerInvoicePdfFileName, renderPartnerInvoicePdf } from "@/lib/partner-invoice-pdf";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Unduh invoice rekap partner sebagai PDF native (bukan hasil print browser).
 * Isi dokumen diambil dari snapshot saat invoice terbit (fallback ke relasi
 * untuk invoice lama) sehingga unduhan ulang selalu sama dengan dokumen asli.
 */
export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("partner.invoice");
    const { id } = await ctx.params;

    const [detail, settings] = await Promise.all([getPartnerInvoice(id), getSettings()]);
    if (!detail) throw new ApiError(404, "Invoice partner tidak ditemukan.");

    const pdf = await renderPartnerInvoicePdf({
      detail,
      business: {
        ...partnerInvoiceBusiness(detail, settings),
        logoUrl: settings.logoUrl,
        showLogo: settings.invoiceLogoEnabled && Boolean(settings.logoUrl),
      },
      statusLabel: partnerInvoiceStatusLabel(detail.invoice.status),
    });

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${partnerInvoicePdfFileName(detail.invoice.invoiceNo)}"`,
        "cache-control": "no-store",
      },
    });
  });
}
