import { notFound } from "next/navigation";
import { ArrowLeft, Download, FileText } from "lucide-react";
import { IntakeStatusBadge } from "@/components/ui/badge";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/constants";
import { formatDateTime, formatQty } from "@/lib/format";
import { getIntakeBatch, totalQuantity } from "@/lib/partner-ops";
import { partnerOptions } from "@/lib/partners";
import { DispatchCreateButton } from "../dispatch-create-button";
import { IntakeStatusButton } from "../intake-status-button";
import { AdjustmentHistory, DispatchHistory, RelatedOrders } from "../intake-history";
import { IntakeLinesTable } from "../intake-lines-table";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const { id } = await params;
  const detail = await getIntakeBatch(id);
  return { title: detail ? `Intake ${detail.batch.receiptNo}` : "Intake Partner" };
}

export default async function IntakeDetailPage({ params }: Params) {
  const user = await requirePermission("partner.ops");
  const { id } = await params;

  const detail = await getIntakeBatch(id);
  if (!detail) notFound();

  const partners = await partnerOptions();
  const { batch, lines, dispatches, adjustments, orders } = detail;

  const intakeQty = totalQuantity(lines.map((line) => ({ quantity: line.intakeQty })));
  const dispatchedQty = totalQuantity(lines.map((line) => ({ quantity: line.dispatchedQty })));
  const adjustedQty = totalQuantity(lines.map((line) => ({ quantity: line.adjustedQty })));
  const outstandingQty = totalQuantity(lines.map((line) => ({ quantity: line.outstandingQty })));

  return (
    <>
      <PageHeader
        title={batch.receiptNo}
        description={
          <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <IntakeStatusBadge status={batch.status} />
            <span>{batch.partner.name}</span>
            <span aria-hidden="true">·</span>
            <span>Diterima {formatDateTime(batch.receivedAt)}</span>
            <span aria-hidden="true">·</span>
            <span>Dicatat oleh {batch.receivedBy.name}</span>
            {batch.referenceNo ? (
              <>
                <span aria-hidden="true">·</span>
                <span>Ref {batch.referenceNo}</span>
              </>
            ) : null}
          </span>
        }
        breadcrumb={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Operasional Partner", href: "/partner-ops" },
          { label: batch.receiptNo },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/partner-ops" variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </ButtonLink>
            <a
              className={buttonClass("secondary", "sm")}
              href={`/api/partner-ops/intake/${batch.id}/pdf`}
            >
              <Download className="h-4 w-4" />
              Export PDF
            </a>
            {can(user.role, "orders.create") ? (
              <ButtonLink
                href={`/orders/new?partnerId=${batch.partnerId}&intakeBatchId=${batch.id}`}
                variant="secondary"
                size="sm"
              >
                <FileText className="h-4 w-4" />
                Buat pesanan
              </ButtonLink>
            ) : null}
            {batch.status === "RECEIVED" ? (
              <IntakeStatusButton batchId={batch.id} receiptNo={batch.receiptNo} />
            ) : null}
            {outstandingQty > 0 ? (
              <DispatchCreateButton
                partners={partners}
                defaultIntakeBatchId={batch.id}
                defaultPartnerId={batch.partnerId}
                label="Kirim sisa"
              />
            ) : null}
          </div>
        }
      />

      <StatGrid className="mb-5">
        <StatCard label="Qty masuk" value={formatQty(intakeQty)} hint={`${batch.items.length} baris item`} />
        <StatCard
          label="Qty terkirim"
          value={formatQty(dispatchedQty)}
          hint={`${dispatches.length} pengiriman`}
          tone="success"
        />
        <StatCard
          label="Penyesuaian"
          value={adjustedQty === 0 ? "—" : `${adjustedQty > 0 ? "+" : ""}${formatQty(adjustedQty)}`}
          hint={`${adjustments.length} catatan`}
          tone={adjustedQty === 0 ? "neutral" : "warning"}
        />
        <StatCard
          label="Sisa"
          value={formatQty(outstandingQty)}
          hint={outstandingQty > 0 ? "Belum dikirim ke partner" : "Lengkap"}
          tone={outstandingQty > 0 ? "danger" : "success"}
        />
      </StatGrid>

      <Card className="mb-4">
        <CardHeader
          title="Item & sisa"
          description="Rincian per baris: jumlah masuk, terkirim, penyesuaian, dan sisa yang belum dikembalikan."
        />
        <CardBody className="space-y-3">
          <IntakeLinesTable items={batch.items} lines={lines} />
          {batch.notes ? <p className="text-xs text-muted">Catatan batch: {batch.notes}</p> : null}
        </CardBody>
      </Card>

      <Card className="mb-4">
        <CardHeader
          title="Riwayat pengiriman"
          description={`${dispatches.length} pengiriman tercatat untuk batch ini.`}
        />
        <CardBody>
          <DispatchHistory dispatches={dispatches} />
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Penyesuaian rekonsiliasi"
            description={`${adjustments.length} catatan selisih untuk batch ini.`}
          />
          <CardBody>
            <AdjustmentHistory adjustments={adjustments} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Pesanan terkait" description={`${orders.length} pesanan ditautkan ke batch ini.`} />
          <CardBody>
            <RelatedOrders orders={orders} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}