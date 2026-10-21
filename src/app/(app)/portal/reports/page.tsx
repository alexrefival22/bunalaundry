import { Building2, Package, TrendingUp, Wallet } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { formatDate, formatIDR, formatNumber, percent } from "@/lib/format";
import { portalDailyRevenue, portalMonthlyReport } from "@/lib/portal";
import { partnerPortalStats } from "@/lib/stats";

export const metadata = { title: "Laporan Partner" };
export const dynamic = "force-dynamic";

export default async function PortalReportsPage() {
  const user = await requireUser();
  if (!user.partnerId) {
    return (
      <EmptyState
        icon={<Building2 className="h-5 w-5" />}
        title="Akun belum terhubung ke partner"
        description="Hubungi admin Buna Laundry agar akun Anda dihubungkan dengan data partner."
      />
    );
  }

  const [stats, monthly, daily] = await Promise.all([
    partnerPortalStats(user.partnerId),
    portalMonthlyReport(user.partnerId, 6),
    portalDailyRevenue(user.partnerId, 30),
  ]);

  const maxMonthly = Math.max(...monthly.map((row) => row.billed), 1);
  const maxDaily = Math.max(...daily.map((row) => row.total), 1);

  return (
    <>
      <PageHeader
        title="Laporan Partner"
        description="Rekap pemakaian layanan dan tagihan partner Anda selama enam bulan terakhir."
        breadcrumb={[{ label: "Portal", href: "/portal" }, { label: "Laporan" }]}
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Pesanan bulan ini"
          value={formatNumber(stats.month.orders)}
          hint={`Periode ${stats.month.monthKey}`}
          icon={<Package className="h-4 w-4" />}
        />
        <StatCard
          label="Nilai pesanan bulan ini"
          value={formatIDR(stats.month.billed)}
          hint={`Dibayar ${formatIDR(stats.month.paid)}`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Sisa tagihan"
          value={formatIDR(stats.outstandingAmount)}
          hint={`${formatNumber(stats.invoices.unpaid)} invoice belum lunas`}
          icon={<Wallet className="h-4 w-4" />}
          tone={stats.outstandingAmount > 0 ? "warning" : "neutral"}
        />
        <StatCard
          label="Pesanan berjalan"
          value={formatNumber(stats.activeOrders)}
          hint="Belum selesai diproses"
          icon={<Package className="h-4 w-4" />}
          tone="neutral"
        />
      </StatGrid>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Enam bulan terakhir" description="Nilai pesanan dan pembayaran per bulan." />
          <CardBody>
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Bulan</Th>
                    <Th align="right">Pesanan</Th>
                    <Th align="right">Nilai</Th>
                    <Th align="right">Dibayar</Th>
                    <Th>Proporsi</Th>
                  </tr>
                </thead>
                <tbody>
                  {monthly.length === 0 ? (
                    <EmptyRow colSpan={5} message="Belum ada data." />
                  ) : (
                    monthly.map((row) => (
                      <tr key={row.monthKey}>
                        <Td>
                          <span className="text-sm">{row.monthKey}</span>
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatNumber(row.orders)}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatIDR(row.billed)}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatIDR(row.paid)}
                        </Td>
                        <Td>
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(percent(row.billed, maxMonthly), 100)}%`,
                                backgroundColor: "rgb(var(--brand))",
                              }}
                            />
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
          <CardHeader title="30 hari terakhir" description="Nilai pesanan harian (bukan pembayaran)." />
          <CardBody>
            <div className="flex h-40 items-end gap-1">
              {daily.map((point) => (
                <div
                  key={point.dateKey}
                  className="flex h-full min-w-[4px] flex-1 flex-col items-center justify-end"
                  title={`${point.dateKey} · ${formatIDR(point.total)}`}
                >
                  <div
                    className="w-full rounded-t"
                    style={{
                      height: `${point.total > 0 ? Math.max(Math.round((point.total / maxDaily) * 140), 4) : 2}px`,
                      backgroundColor: point.total > 0 ? "rgb(var(--brand))" : "rgb(var(--surface-muted))",
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-muted">
              <span>{daily[0] ? formatDate(`${daily[0].dateKey}T00:00:00+07:00`) : "—"}</span>
              <span>
                {daily.length > 1 ? formatDate(`${daily[daily.length - 1].dateKey}T00:00:00+07:00`) : ""}
              </span>
            </div>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
