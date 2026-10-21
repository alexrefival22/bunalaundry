import { Banknote, PackageCheck, ReceiptText, TrendingUp } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { can, ORDER_STATUS_LABELS, paymentMethodLabel, type OrderStatus } from "@/lib/constants";
import { formatDate, formatIDR, formatNumber, formatQty } from "@/lib/format";
import { buildReport, previousPeriodTotals, rangeLabel, resolveRange } from "@/lib/reports";
import { ReportExportButton } from "./report-export-button";
import { ReportFilters } from "./report-filters";

export const metadata = { title: "Laporan" };
export const dynamic = "force-dynamic";

type SearchParams = { from?: string; to?: string };

function trend(current: number, previous: number): number | undefined {
  if (!previous) return undefined;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePermission("reports.view");
  const params = await searchParams;

  const range = resolveRange(params.from, params.to);
  const [report, previous] = await Promise.all([
    buildReport(range.from, range.to),
    previousPeriodTotals(range),
  ]);

  const { kpi } = report;
  const maxDaily = Math.max(...report.daily.map((point) => point.revenue), 1);
  const canExport = can(user.role, "reports.export");
  const revenueTrend = trend(kpi.netRevenue, previous.revenue);
  const ordersTrend = trend(kpi.orders, previous.orders);

  return (
    <>
      <PageHeader
        title="Laporan"
        description="Pendapatan, pengeluaran, laba, dan performa layanan/partner pada rentang tanggal yang dipilih."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Laporan" }]}
        actions={canExport ? <ReportExportButton from={range.from} to={range.to} /> : null}
      />

      <Card className="mb-5">
        <CardBody>
          <ReportFilters initialFrom={range.from} initialTo={range.to} />
          <p className="mt-2 text-xs text-muted">
            Periode {rangeLabel(range)} · {formatNumber(range.days)} hari. Pendapatan dihitung dari pembayaran yang
            masuk pada periode ini.
          </p>
        </CardBody>
      </Card>

      <StatGrid className="mb-5">
        <StatCard
          label="Pendapatan bersih"
          value={formatIDR(kpi.netRevenue)}
          hint={`Bruto ${formatIDR(kpi.revenue)} · refund ${formatIDR(kpi.refunds)}`}
          icon={<Banknote className="h-4 w-4" />}
          tone="success"
          trend={revenueTrend !== undefined ? { value: revenueTrend } : undefined}
        />
        <StatCard
          label="Laba bersih"
          value={formatIDR(kpi.profit)}
          hint={`Pengeluaran ${formatIDR(kpi.expenses)}`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone={kpi.profit >= 0 ? "brand" : "danger"}
        />
        <StatCard
          label="Pesanan"
          value={formatNumber(kpi.orders)}
          hint={`${formatNumber(kpi.completedOrders)} selesai · ${formatNumber(kpi.activeOrders)} berjalan`}
          icon={<PackageCheck className="h-4 w-4" />}
          trend={ordersTrend !== undefined ? { value: ordersTrend } : undefined}
        />
        <StatCard
          label="Rata-rata nilai pesanan"
          value={formatIDR(kpi.averageOrderValue)}
          hint={`${formatNumber(kpi.paymentsCount)} transaksi pembayaran`}
          icon={<ReceiptText className="h-4 w-4" />}
          tone="neutral"
        />
      </StatGrid>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Pendapatan harian"
            description={`${formatIDR(kpi.revenue)} diterima pada ${rangeLabel(range)}.`}
          />
          <CardBody>
            <div className="flex h-40 items-end gap-1 overflow-x-auto pb-1">
              {report.daily.map((point) => {
                const height = point.revenue > 0 ? Math.max(Math.round((point.revenue / maxDaily) * 140), 4) : 2;
                return (
                  <div
                    key={point.dateKey}
                    className="flex h-full min-w-[6px] flex-1 flex-col items-center justify-end"
                    title={`${point.dateKey} · ${formatIDR(point.revenue)} · ${point.orders} pesanan`}
                  >
                    <div
                      className="w-full rounded-t"
                      style={{
                        height: `${height}px`,
                        backgroundColor: point.revenue > 0 ? "rgb(var(--brand))" : "rgb(var(--surface-muted))",
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-muted">
              <span>{report.daily[0] ? formatDate(`${report.daily[0].dateKey}T00:00:00+07:00`) : "—"}</span>
              <span>
                {report.daily.length > 1
                  ? formatDate(`${report.daily[report.daily.length - 1].dateKey}T00:00:00+07:00`)
                  : ""}
              </span>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Komposisi" description="Pecahan pendapatan & status pesanan." />
          <CardBody className="space-y-3">
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Retail</span>
                <span className="font-medium tabular-nums">{formatIDR(kpi.retailRevenue)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Partner</span>
                <span className="font-medium tabular-nums">{formatIDR(kpi.partnerRevenue)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Refund</span>
                <span className="font-medium tabular-nums">{formatIDR(kpi.refunds)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Pengeluaran</span>
                <span className="font-medium tabular-nums">{formatIDR(kpi.expenses)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Pelanggan baru</span>
                <span className="font-medium tabular-nums">{formatNumber(kpi.newCustomers)}</span>
              </div>
            </div>
            <div className="divider" />
            <div className="space-y-1.5">
              {report.byStatus.length === 0 ? (
                <p className="text-xs text-muted">Belum ada pesanan pada periode ini.</p>
              ) : (
                report.byStatus.map((row) => (
                  <div key={row.status} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-muted">{ORDER_STATUS_LABELS[row.status as OrderStatus] ?? row.status}</span>
                    <span className="tabular-nums">{formatNumber(row.count)}</span>
                  </div>
                ))
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Performa layanan" description="Kontribusi tiap layanan terhadap nilai pesanan." />
          <CardBody className="space-y-3">
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Layanan</Th>
                    <Th align="right">Qty</Th>
                    <Th align="right">Pendapatan</Th>
                    <Th>Porsi</Th>
                  </tr>
                </thead>
                <tbody>
                  {report.byService.length === 0 ? (
                    <EmptyRow colSpan={4} message="Belum ada item layanan pada periode ini." />
                  ) : (
                    report.byService.map((row) => (
                      <tr key={row.name}>
                        <Td>
                          <span className="text-sm">{row.name}</span>
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatQty(row.quantity)}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatIDR(row.revenue)}
                        </Td>
                        <Td>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${Math.min(row.share, 100)}%`, backgroundColor: "rgb(var(--brand))" }}
                              />
                            </div>
                            <span className="text-xs tabular-nums">{row.share}%</span>
                          </div>
                        </Td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </TableWrap>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Metode pembayaran" description="Nominal yang diterima per metode." />
          <CardBody className="space-y-3">
            {report.byPaymentMethod.length === 0 ? (
              <p className="text-xs text-muted">Belum ada pembayaran pada periode ini.</p>
            ) : (
              report.byPaymentMethod.map((row) => (
                <div key={row.method}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium">{paymentMethodLabel(row.method)}</span>
                    <span className="tabular-nums text-muted">{formatIDR(row.amount)}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted">{formatNumber(row.count)} transaksi</p>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Performa partner"
          description="Nilai pesanan dan sisa tagihan per partner pada periode ini."
        />
        <CardBody>
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Partner</Th>
                  <Th align="right">Pesanan</Th>
                  <Th align="right">Nilai pesanan</Th>
                  <Th align="right">Sisa tagihan</Th>
                </tr>
              </thead>
              <tbody>
                {report.byPartner.length === 0 ? (
                  <EmptyRow colSpan={4} message="Belum ada pesanan pada periode ini." />
                ) : (
                  report.byPartner.map((row) => (
                    <tr key={row.partnerId ?? "retail"}>
                      <Td>
                        <span className="text-sm">{row.name}</span>
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatNumber(row.orders)}
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatIDR(row.revenue)}
                      </Td>
                      <Td
                        align="right"
                        className="tabular-nums"
                        style={row.outstanding > 0 ? { color: "rgb(var(--danger))" } : undefined}
                      >
                        {formatIDR(row.outstanding)}
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableWrap>
        </CardBody>
      </Card>
    </>
  );
}
