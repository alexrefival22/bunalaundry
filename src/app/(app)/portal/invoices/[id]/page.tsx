import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Download } from "lucide-react";
import { PartnerInvoiceDocument } from "@/components/partner/partner-invoice-document";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { PARTNER_INVOICE_STATUS_TONES, partnerInvoiceStatusLabel } from "@/lib/constants";
import { formatDate, formatIDR } from "@/lib/format";
import { portalInvoiceDetail } from "@/lib/portal";
import { partnerInvoiceBusiness } from "@/lib/partner-invoices";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const user = await requireUser();
  const { id } = await params;
  const detail = user.partnerId ? await portalInvoiceDetail(user.partnerId, id) : null;
  return { title: detail ? `Invoice ${detail.invoice.invoiceNo}` : "Invoice Partner" };
}

/** Dokumen invoice partner untuk akun portal (hanya milik partner sendiri). */
export default async function PortalInvoiceDetailPage({ params }: Params) {
  const user = await requireUser();
  const { id } = await params;
  if (!user.partnerId) notFound();

  const [detail, settings] = await Promise.all([portalInvoiceDetail(user.partnerId, id), getSettings()]);
  if (!detail) notFound();

  const { invoice, partner, dueAmount, overdue } = detail;
  const statusLabel = partnerInvoiceStatusLabel(invoice.status);

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={invoice.invoiceNo}
          description={
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <Badge tone={PARTNER_INVOICE_STATUS_TONES[invoice.status as keyof typeof PARTNER_INVOICE_STATUS_TONES] ?? "neutral"}>
                {statusLabel}
              </Badge>
              <span>{partner.name}</span>
              <span aria-hidden="true">·</span>
              <span>
                Periode {formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd)}
              </span>
              <span aria-hidden="true">·</span>
              <span>Total {formatIDR(invoice.total)}</span>
              <span aria-hidden="true">·</span>
              <span>Sisa {formatIDR(dueAmount)}</span>
            </span>
          }
          breadcrumb={[
            { label: "Portal", href: "/portal" },
            { label: "Invoice Saya", href: "/portal/invoices" },
            { label: invoice.invoiceNo },
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <ButtonLink href="/portal/invoices" variant="ghost" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </ButtonLink>
              <a className={buttonClass("secondary", "sm")} href={`/api/portal/invoices/${invoice.id}/pdf`}>
                <Download className="h-4 w-4" />
                Unduh PDF
              </a>
            </div>
          }
        />
      </div>

      {overdue ? (
        <p
          className="mb-4 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium print:hidden"
          style={{ backgroundColor: "rgb(var(--danger-soft))", color: "rgb(var(--danger))" }}
        >
          <AlertTriangle className="h-4 w-4" />
          Invoice ini melewati jatuh tempo {formatDate(invoice.dueAt)} dengan sisa {formatIDR(dueAmount)}.
        </p>
      ) : null}

      <PartnerInvoiceDocument
        detail={detail}
        business={{
          ...partnerInvoiceBusiness(detail, settings),
          logoUrl: settings.logoUrl,
          showLogo: settings.invoiceLogoEnabled && Boolean(settings.logoUrl),
        }}
        statusLabel={statusLabel}
        statusTone={
          PARTNER_INVOICE_STATUS_TONES[invoice.status as keyof typeof PARTNER_INVOICE_STATUS_TONES] ?? "neutral"
        }
      />
    </>
  );
}
