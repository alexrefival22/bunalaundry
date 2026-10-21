import { AlertTriangle, CalendarClock, FileText, Wallet } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { requirePermission } from "@/lib/auth";
import { formatIDR, formatNumber, wibMonthKey } from "@/lib/format";
import { listPartnerInvoices, partnerInvoiceSummary } from "@/lib/partner-invoices";
import { partnerOptions } from "@/lib/partners";
import { PartnerInvoiceCreateButton } from "./partner-invoice-create-button";
import { PartnerInvoiceFilters } from "./partner-invoice-filters";
import { PartnerInvoiceTable } from "./partner-invoice-table";

export const metadata = { title: "Invoice Partner" };
export const dynamic = "force-dynamic";

type SearchParams = {
  q?: string;
  partnerId?: string;
  status?: string;
  month?: string;
  page?: string;
};

export default async function PartnerInvoicesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePermission("partner.invoice");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : "";
  const partnerId = typeof params.partnerId === "string" ? params.partnerId : "";
  const status = typeof params.status === "string" ? params.status : "";
  const month = typeof params.month === "string" && /^\d{4}-\d{2}$/.test(params.month) ? params.month : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [partners, summary, result] = await Promise.all([
    partnerOptions(),
    partnerInvoiceSummary(),
    listPartnerInvoices({ q, partnerId, status, month, page, pageSize: 20 }),
  ]);

  const filtered = Boolean(q.trim() || partnerId || status || (month && month !== wibMonthKey()));

  return (
    <>
      <PageHeader
        title="Invoice Partner"
        description="Tagihan rekap bulanan/rekap periode untuk partner korporat: satu invoice untuk banyak pesanan."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Invoice Partner" }]}
        actions={<PartnerInvoiceCreateButton partners={partners} />}
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Total invoice"
          value={formatNumber(summary.total)}
          hint={`${formatNumber(summary.unpaid)} belum dibayar · ${formatNumber(summary.partial)} sebagian`}
          icon={<FileText className="h-4 w-4" />}
        />
        <StatCard
          label="Sisa tagihan"
          value={formatIDR(summary.outstanding)}
          hint="Seluruh invoice aktif"
          icon={<Wallet className="h-4 w-4" />}
          tone={summary.outstanding > 0 ? "warning" : "neutral"}
        />
        <StatCard
          label="Lewat jatuh tempo"
          value={formatNumber(summary.overdueCount)}
          hint={summary.overdueCount > 0 ? formatIDR(summary.overdueAmount) : "Tidak ada tunggakan"}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={summary.overdueCount > 0 ? "danger" : "success"}
        />
        <StatCard
          label="Dibayar bulan ini"
          value={formatIDR(summary.paidThisMonth)}
          hint={`${formatNumber(summary.paid)} invoice lunas`}
          icon={<CalendarClock className="h-4 w-4" />}
          tone="success"
        />
      </StatGrid>

      <Card>
        <CardHeader
          title="Daftar invoice partner"
          description={
            partners.length === 0
              ? "Belum ada partner aktif. Tambahkan partner terlebih dahulu di menu Data Partner."
              : `${formatNumber(result.total)} invoice ${filtered ? "sesuai filter" : "terbaru di atas"}.`
          }
        />
        <CardBody className="space-y-3">
          <PartnerInvoiceFilters
            initialQuery={q}
            initialPartnerId={partnerId}
            initialStatus={status}
            initialMonth={month}
            partners={partners}
          />
          <PartnerInvoiceTable rows={result.rows} filtered={filtered} />
          <Pagination page={result.page} pageSize={result.pageSize} total={result.total} />
        </CardBody>
      </Card>
    </>
  );
}