import { CalendarCheck2, Target, TrendingUp, Wallet } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/constants";
import { formatIDR, formatNumber } from "@/lib/format";
import { listTargets, targetSummary } from "@/lib/targets";
import { TargetActions } from "./target-actions";
import { TargetCreateButton } from "./target-create-button";
import { TargetFilters } from "./target-filters";

export const metadata = { title: "Target & KPI" };
export const dynamic = "force-dynamic";

type SearchParams = { periodType?: string; page?: string };

const TYPE_LABELS: Record<string, string> = {
  DAILY: "Harian",
  MONTHLY: "Bulanan",
  YEARLY: "Tahunan",
};

export default async function TargetsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePermission("targets.view");
  const params = await searchParams;

  const periodType =
    params.periodType === "DAILY" || params.periodType === "MONTHLY" || params.periodType === "YEARLY"
      ? params.periodType
      : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [result, summary] = await Promise.all([
    listTargets({ periodType, page, pageSize: 20 }),
    targetSummary(),
  ]);

  const canManage = can(user.role, "targets.manage");

  return (
    <>
      <PageHeader
        title="Target & KPI"
        description="Tetapkan target pendapatan harian, bulanan, dan tahunan. Realisasi dihitung dari pembayaran yang masuk."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Target & KPI" }]}
        actions={<TargetCreateButton canManage={canManage} />}
      />

      <StatGrid className="mb-5">
        <StatCard
          label={`Target ${summary.monthKey}`}
          value={formatIDR(summary.monthTarget)}
          hint={summary.monthTarget > 0 ? `${summary.monthPercent}% tercapai` : "Target bulan ini belum diatur"}
          icon={<Target className="h-4 w-4" />}
        />
        <StatCard
          label="Realisasi bulan ini"
          value={formatIDR(summary.monthAchieved)}
          hint={`Sisa ${formatIDR(Math.max(summary.monthTarget - summary.monthAchieved, 0))}`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone={summary.monthPercent >= 100 ? "success" : "warning"}
        />
        <StatCard
          label="Target tahunan"
          value={formatIDR(summary.yearTarget)}
          hint={summary.yearTarget > 0 ? `${summary.yearPercent}% tercapai` : "Target tahun ini belum diatur"}
          icon={<CalendarCheck2 className="h-4 w-4" />}
          tone="neutral"
        />
        <StatCard
          label="Realisasi tahun ini"
          value={formatIDR(summary.yearAchieved)}
          hint="Akumulasi pembayaran diterima"
          icon={<Wallet className="h-4 w-4" />}
          tone="success"
        />
      </StatGrid>

      <Card>
        <CardHeader
          title="Daftar target"
          description={`${formatNumber(result.total)} target ${periodType ? `tipe ${TYPE_LABELS[periodType]}` : "semua periode"}.`}
        />
        <CardBody className="space-y-3">
          <TargetFilters initialPeriodType={periodType} />
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Periode</Th>
                  <Th align="right">Target</Th>
                  <Th align="right">Realisasi</Th>
                  <Th>Capaian</Th>
                  <Th align="right">Sisa</Th>
                  <Th>Catatan</Th>
                  <Th align="right">Aksi</Th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <EmptyRow
                    colSpan={7}
                    message={
                      periodType
                        ? "Belum ada target untuk tipe periode ini."
                        : page > 1
                          ? "Tidak ada data di halaman ini."
                          : "Belum ada target. Tetapkan target pertama Anda."
                    }
                  />
                ) : (
                  result.rows.map((row) => (
                    <tr key={row.id}>
                      <Td>
                        <p className="text-sm font-medium">{row.periodKey}</p>
                        <p className="text-xs text-muted">{TYPE_LABELS[row.periodType] ?? row.periodType}</p>
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatIDR(row.amount)}
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatIDR(row.achieved)}
                      </Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(Math.max(row.achievement, 0), 100)}%`,
                                backgroundColor:
                                  row.achievement >= 100 ? "rgb(var(--success))" : "rgb(var(--brand))",
                              }}
                            />
                          </div>
                          <span className="text-xs tabular-nums">{row.achievement}%</span>
                        </div>
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatIDR(row.remaining)}
                      </Td>
                      <Td>
                        <span className="text-xs text-muted">{row.note ?? "—"}</span>
                      </Td>
                      <Td align="right">
                        <TargetActions
                          target={{
                            id: row.id,
                            periodType: row.periodType,
                            periodKey: row.periodKey,
                            amount: row.amount,
                            note: row.note ?? "",
                          }}
                          canManage={canManage}
                        />
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableWrap>

          <Pagination page={result.page} pageSize={result.pageSize} total={result.total} />
        </CardBody>
      </Card>
    </>
  );
}
