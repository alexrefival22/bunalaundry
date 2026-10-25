import { NextResponse } from "next/server";
import { ApiError, handle, requireApiUser } from "@/lib/api";
import { intakeStatusLabel } from "@/lib/constants";
import { intakePdfFileName, renderIntakePdf, type IntakePdfBusiness } from "@/lib/intake-pdf";
import { getIntakeBatch } from "@/lib/partner-ops";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** Unduh rekap intake partner sebagai PDF native (bukan hasil print browser). */
export async function GET(_request: Request, ctx: Ctx) {
  return handle(async () => {
    await requireApiUser("partner.ops");
    const { id } = await ctx.params;

    const [detail, settings] = await Promise.all([getIntakeBatch(id), getSettings()]);
    if (!detail) throw new ApiError(404, "Batch intake tidak ditemukan.");

    const business: IntakePdfBusiness = {
      name: settings.businessName,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      accentColor: settings.invoiceAccent || "#1d68d8",
      footer: settings.invoiceFooter,
      logoUrl: settings.logoUrl,
      showLogo: settings.invoiceLogoEnabled && Boolean(settings.logoUrl),
    };

    const pdf = await renderIntakePdf({
      detail,
      business,
      statusLabel: intakeStatusLabel(detail.batch.status),
    });

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${intakePdfFileName(detail.batch.receiptNo)}"`,
        "cache-control": "no-store",
      },
    });
  });
}