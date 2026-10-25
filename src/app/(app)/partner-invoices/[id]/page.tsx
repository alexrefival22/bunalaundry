import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { PartnerInvoiceDocument } from "@/components/partner/partner-invoice-document";
import { Badge, PartnerInvoiceStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth";
import { PARTNER_INVOICE_STATUS_TONES, partnerInvoiceStatusLabel } from "@/lib/constants";
import { formatDate, formatIDR } from "@/lib/format";
import { getPartnerInvoice, partnerInvoiceBusiness } from "@/lib/partner-invoices";
import { getSettings } from "@/lib/settings";
import { PartnerInvoiceToolbar } from "./partner-invoice-toolbar";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const { id } = await params;
  const detail = await getPartnerInvoice(id);
  return { title: detail ? `Invoice ${detail.invoice.invoiceNo}` : "Invoice Partner" };
}

export default async function PartnerInvoiceDetailPage({ params }: Params) {
  const user = await requirePermission("partner.invoice");
  if (user.role === "PARTNER") notFound();

  const { id } = await params;
  const [detail, settings] = await Promise.all([getPartnerInvoice(id), getSettings()]);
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
              <PartnerInvoiceStatusBadge status={invoice.status} />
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
            { label: "Dashboard", href: "/dashboard" },
            { label: "Invoice Partner", href: "/partner-invoices" },
            { label: invoice.invoiceNo },
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <ButtonLink href="/partner-invoices" variant="ghost" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </ButtonLink>
              <PartnerInvoiceToolbar
                invoiceId={invoice.id}
                invoiceNo={invoice.invoiceNo}
                dueAmount={dueAmount}
                status={invoice.status}
              />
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

      {invoice.status === "VOID" ? (
        <p className="mb-4 flex items-center gap-2 text-xs font-medium print:hidden">
          <Badge tone={PARTNER_INVOICE_STATUS_TONES.VOID}>{statusLabel}</Badge>
          Invoice dibatalkan; pesanannya sudah dilepas dan dapat ditagihkan kembali.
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
        statusTone={PARTNER_INVOICE_STATUS_TONES[invoice.status as keyof typeof PARTNER_INVOICE_STATUS_TONES] ?? "neutral"}
      />
    </>
  );
}