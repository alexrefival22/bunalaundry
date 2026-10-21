import { CalendarDays, ReceiptText, TrendingDown, Wallet } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { EXPENSE_CATEGORIES, paymentMethodLabel } from "@/lib/constants";
import { expenseSummary, listExpenses } from "@/lib/expenses";
import { formatDate, formatIDR, formatNumber, percent, wibMonthKey } from "@/lib/format";
import { ExpenseCreateButton } from "./expense-create-button";
import { ExpenseFilters } from "./expense-filters";
import { ExpenseRowActions } from "./expense-row-actions";

export const metadata = { title: "Pengeluaran" };
export const dynamic = "force-dynamic";

type SearchParams = { q?: string; category?: string; month?: string; page?: string };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePermission("expenses.manage");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : "";
  const category = typeof params.category === "string" ? params.category : "";
  const month = typeof params.month === "string" && /^\d{4}-\d{2}$/.test(params.month) ? params.month : wibMonthKey();
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [result, summary] = await Promise.all([
    listExpenses({ q, category, month, page, pageSize: 20 }),
    expenseSummary(month),
  ]);

  const filtered = Boolean(q.trim() || category);
  const topCategory = summary.byCategory[0];

  return (
    <>
      <PageHeader
        title="Pengeluaran"
        description="Catat biaya operasional (bahan, listrik, gaji, sewa, transportasi) untuk menghitung laba bersih."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Pengeluaran" }]}
        actions={<ExpenseCreateButton />}
      />

      <StatGrid className="mb-5">
        <StatCard
          label={`Pengeluaran ${month}`}
          value={formatIDR(summary.monthTotal)}
          hint={`${formatNumber(summary.monthCount)} transaksi`}
          icon={<TrendingDown className="h-4 w-4" />}
          tone="danger"
        />
        <StatCard
          label="Hari ini"
          value={formatIDR(summary.todayTotal)}
          hint="Sejak 00:00 WIB"
          icon={<CalendarDays className="h-4 w-4" />}
          tone="warning"
        />
        <StatCard
          label="Total tercatat"
          value={formatIDR(summary.totalAll)}
          hint="Seluruh periode"
          icon={<Wallet className="h-4 w-4" />}
          tone="neutral"
        />
        <StatCard
          label="Kategori terbesar"
          value={topCategory ? topCategory.category : "—"}
          hint={topCategory ? `${formatIDR(topCategory.total)} bulan ini` : "Belum ada pengeluaran"}
          icon={<ReceiptText className="h-4 w-4" />}
        />
      </StatGrid>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Rincian pengeluaran"
            description={`${formatNumber(result.total)} transaksi ${filtered ? "sesuai filter" : `pada ${month}`}.`}
          />
          <CardBody className="space-y-3">
            <ExpenseFilters
              initialQuery={q}
              initialCategory={category}
              initialMonth={month}
              categories={[...EXPENSE_CATEGORIES]}
            />
            <TableWrap>
              <Table>
                <thead>
                  <tr>
                    <Th>Tanggal</Th>
                    <Th>Kategori</Th>
                    <Th>Keterangan</Th>
                    <Th>Metode</Th>
                    <Th align="right">Nominal</Th>
                    <Th align="right">Aksi</Th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.length === 0 ? (
                    <EmptyRow
                      colSpan={6}
                      message={
                        filtered
                          ? "Tidak ada pengeluaran yang cocok dengan filter."
                          : "Belum ada pengeluaran pada periode ini."
                      }
                    />
                  ) : (
                    result.rows.map((row) => (
                      <tr key={row.id}>
                        <Td>
                          <span className="text-xs text-muted">{formatDate(row.date)}</span>
                        </Td>
                        <Td>
                          <span className="text-sm">{row.category}</span>
                        </Td>
                        <Td>
                          <p className="text-sm">{row.description}</p>
                          <p className="text-xs text-muted">
                            {row.note ? `${row.note} · ` : ""}
                            {row.createdByName}
                          </p>
                        </Td>
                        <Td>
                          <span className="text-xs">{paymentMethodLabel(row.method)}</span>
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatIDR(row.amount)}
                        </Td>
                        <Td align="right">
                          <ExpenseRowActions
                            expense={{ id: row.id, description: row.description, amount: row.amount }}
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

        <Card>
          <CardHeader title="Per kategori" description={`Distribusi pengeluaran ${month}.`} />
          <CardBody className="space-y-3">
            {summary.byCategory.length === 0 ? (
              <p className="text-xs text-muted">Belum ada data untuk periode ini.</p>
            ) : (
              summary.byCategory.map((row) => {
                const share = percent(row.total, summary.monthTotal);
                return (
                  <div key={row.category}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium">{row.category}</span>
                      <span className="shrink-0 tabular-nums text-muted">{formatIDR(row.total)}</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[rgb(var(--surface-muted))]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.min(share, 100)}%`, backgroundColor: "rgb(var(--brand))" }}
                      />
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {share}% · {formatNumber(row.count)} transaksi
                    </p>
                  </div>
                );
              })
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
