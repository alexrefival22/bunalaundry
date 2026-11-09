import { Boxes, PackageCheck, Scale, Send } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { TabNav } from "@/components/ui/tabs";
import { can } from "@/lib/constants";
import { requirePermission } from "@/lib/auth";
import { formatNumber, wibMonthKey } from "@/lib/format";
import {
  listAdjustments,
  listDispatchBatches,
  listIntakeBatches,
  opsSummary,
  outstandingOverview,
} from "@/lib/partner-ops";
import { partnerOptions } from "@/lib/partners";
import { AdjustmentTable } from "./adjustment-table";
import { DispatchCreateButton } from "./dispatch-create-button";
import { DispatchTable } from "./dispatch-table";
import { IntakeCreateButton } from "./intake-create-button";
import { IntakeTable } from "./intake-table";
import { OutstandingBatches } from "./outstanding-batches";
import { PartnerOpsFilters } from "./partner-ops-filters";

export const metadata = { title: "Operasional Partner" };
export const dynamic = "force-dynamic";

type SearchParams = {
  tab?: string;
  q?: string;
  partnerId?: string;
  status?: string;
  month?: string;
  page?: string;
};

export default async function PartnerOpsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePermission("partner.ops");
  const params = await searchParams;

  const tab = params.tab === "dispatch" || params.tab === "reconcile" ? params.tab : "intake";
  const q = typeof params.q === "string" ? params.q : "";
  const partnerId = typeof params.partnerId === "string" ? params.partnerId : "";
  const status = typeof params.status === "string" ? params.status : "";
  const currentMonth = wibMonthKey();
  const month =
    typeof params.month === "string" && /^\d{4}-\d{2}$/.test(params.month) ? params.month : currentMonth;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [partners, summary] = await Promise.all([partnerOptions(), opsSummary()]);

  const intakeResult =
    tab === "intake" ? await listIntakeBatches({ q, partnerId, status, month, page, pageSize: 20 }) : null;
  const dispatchResult =
    tab === "dispatch" ? await listDispatchBatches({ q, partnerId, month, page, pageSize: 20 }) : null;
  const reconcile =
    tab === "reconcile"
      ? await Promise.all([outstandingOverview({ partnerId }), listAdjustments({ partnerId, page, pageSize: 20 })])
      : null;

  const filtered = Boolean(q.trim() || partnerId || status || month !== currentMonth);
  const emptyPartners = partners.length === 0;

  return (
    <>
      <PageHeader
        title="Operasional Partner"
        description="Alur laundry partner: intake barang masuk, pengiriman kembali, dan rekonsiliasi selisih item."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Operasional Partner" }]}
        actions={
          tab === "dispatch" ? (
            <DispatchCreateButton partners={partners} />
          ) : tab === "intake" ? (
            <IntakeCreateButton partners={partners} />
          ) : null
        }
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Intake hari ini"
          value={formatNumber(summary.intakeToday)}
          hint={`${formatNumber(summary.intakeMonth)} batch bulan ini`}
          icon={<Boxes className="h-4 w-4" />}
        />
        <StatCard
          label="Batch berjalan"
          value={formatNumber(summary.openBatches)}
          hint="Belum selesai dikirim"
          icon={<PackageCheck className="h-4 w-4" />}
          tone="warning"
        />
        <StatCard
          label="Pengiriman hari ini"
          value={formatNumber(summary.dispatchesToday)}
          hint="Diserahkan ke partner"
          icon={<Send className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Penyesuaian bulan ini"
          value={formatNumber(summary.adjustmentsMonth)}
          hint="Selisih direkonsiliasi"
          icon={<Scale className="h-4 w-4" />}
          tone={summary.adjustmentsMonth > 0 ? "danger" : "neutral"}
        />
      </StatGrid>

      <TabNav
        param="tab"
        active={tab}
        tabs={[
          { value: "intake", label: "Intake" },
          { value: "dispatch", label: "Pengiriman" },
          { value: "reconcile", label: "Rekonsiliasi" },
        ]}
      />

      {emptyPartners ? (
        <p className="mb-4 rounded-lg px-3 py-2 text-xs font-medium" style={{ backgroundColor: "rgb(var(--warning-soft))", color: "rgb(var(--warning))" }}>
          Belum ada partner aktif. Tambahkan partner terlebih dahulu di menu Data Partner.
        </p>
      ) : null}

      {tab === "intake" && intakeResult ? (
        <Card>
          <CardHeader
            title="Batch intake"
            description={`${formatNumber(intakeResult.total)} batch ${
              filtered ? "sesuai filter" : `pada ${month}`
            }.`}
          />
          <CardBody className="space-y-3">
            <PartnerOpsFilters
              initialQuery={q}
              initialPartnerId={partnerId}
              initialStatus={status}
              initialMonth={month}
              partners={partners}
              showStatus
            />
            <IntakeTable rows={intakeResult.rows} filtered={filtered} partners={partners} canDelete={can(user.role, "partners.manage")} />
            <Pagination page={intakeResult.page} pageSize={intakeResult.pageSize} total={intakeResult.total} />
          </CardBody>
        </Card>
      ) : null}

      {tab === "dispatch" && dispatchResult ? (
        <Card>
          <CardHeader
            title="Pengiriman ke partner"
            description={`${formatNumber(dispatchResult.total)} pengiriman ${
              filtered ? "sesuai filter" : `pada ${month}`
            }.`}
          />
          <CardBody className="space-y-3">
            <PartnerOpsFilters
              initialQuery={q}
              initialPartnerId={partnerId}
              initialStatus={status}
              initialMonth={month}
              partners={partners}
            />
            <DispatchTable rows={dispatchResult.rows} filtered={filtered} />
            <Pagination page={dispatchResult.page} pageSize={dispatchResult.pageSize} total={dispatchResult.total} />
          </CardBody>
        </Card>
      ) : null}

      {tab === "reconcile" && reconcile ? (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Sisa item per batch"
              description="Bandingkan jumlah masuk, terkirim dan penyesuaian; catat selisih bila ada."
            />
            <CardBody className="space-y-4">
              <PartnerOpsFilters
                initialQuery={q}
                initialPartnerId={partnerId}
                initialStatus={status}
                initialMonth={month}
                partners={partners}
                showMonth={false}
              />
              <OutstandingBatches batches={reconcile[0]} partners={partners} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Riwayat penyesuaian"
              description={`${formatNumber(reconcile[1].total)} catatan penyesuaian rekonsiliasi.`}
            />
            <CardBody className="space-y-3">
              <AdjustmentTable rows={reconcile[1].rows} />
              <Pagination page={reconcile[1].page} pageSize={reconcile[1].pageSize} total={reconcile[1].total} />
            </CardBody>
          </Card>
        </div>
      ) : null}
    </>
  );
}