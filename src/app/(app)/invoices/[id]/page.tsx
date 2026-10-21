import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ReceiptText } from "lucide-react";
import { InvoiceDocument } from "@/components/invoice/invoice-document";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/constants";
import { formatIDR } from "@/lib/format";
import { getInvoiceView } from "@/lib/invoices";
import { publicInvoiceUrl } from "@/lib/signed-link";
import { InvoiceToolbar } from "./invoice-toolbar";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const { id } = await params;
  const view = await getInvoiceView(id);
  return { title: view ? `Invoice ${view.invoice.invoiceNo}` : "Invoice" };
}

export default async function InvoiceDetailPage({ params }: Params) {
  const user = await requirePermission("invoices.view");
  if (user.role === "PARTNER") notFound();

  const { id } = await params;
  const view = await getInvoiceView(id);
  if (!view || !view.snapshot) notFound();

  const publicUrl = publicInvoiceUrl(view.invoice.id);

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={view.invoice.invoiceNo}
          description={
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>Total {formatIDR(view.invoice.order.total)}</span>
              <span aria-hidden="true">·</span>
              <span>Sisa {formatIDR(view.live.due)}</span>
              <span aria-hidden="true">·</span>
              <span>Diterbitkan oleh {view.invoice.createdBy?.name ?? "Sistem"}</span>
            </span>
          }
          breadcrumb={[
            { label: "Dashboard", href: "/dashboard" },
            { label: "Invoice", href: "/invoices" },
            { label: view.invoice.invoiceNo },
          ]}
          actions={
            <InvoiceToolbar
              invoiceId={view.invoice.id}
              publicUrl={publicUrl}
              canSend={can(user.role, "whatsapp.send")}
            />
          }
        />

        <div className="mb-4 flex flex-wrap items-center gap-3 text-xs text-muted">
          <ButtonLink href={`/orders/${view.invoice.orderId}`} variant="ghost" size="sm" className="px-0">
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke pesanan
          </ButtonLink>
          <span className="inline-flex items-center gap-1.5">
            <ReceiptText className="h-3.5 w-3.5" />
            Tautan publik:
            <Link href={publicUrl} target="_blank" className="link break-all">
              {publicUrl}
            </Link>
          </span>
        </div>
      </div>

      <InvoiceDocument snapshot={view.snapshot} live={view.live} />
    </>
  );
}
