import { NextResponse } from "next/server";
import { ApiError, handle, requireApiUser } from "@/lib/api";
import { partnerInvoiceStatusLabel } from "@/lib/constants";
import { partnerInvoicePdfFileName, renderPartnerInvoicePdf } from "@/lib/partner-invoice-pdf";
import { partnerInvoiceBusiness } from "@/lib/partner-invoices";
import { portalInvoiceDetail } from "@/lib/portal";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Unduh PDF invoice partner untuk akun portal.
 * Kepemilikan invoice diperiksa lewat `partnerId` sesi, bukan id di URL.
 */
export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    const user = await requireApiUser();
    if (!user.partnerId) throw new ApiError(403, "Akun ini tidak terhubung ke partner.");

    const { id } = await ctx.params;
    const [detail, settings] = await Promise.all([portalInvoiceDetail(user.partnerId, id), getSettings()]);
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
