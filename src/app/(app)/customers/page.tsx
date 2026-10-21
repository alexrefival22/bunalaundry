import { UserCheck, UserPlus, Users, Wallet } from "lucide-react";
import { ActiveBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/constants";
import { customerSummary, listCustomers } from "@/lib/customers";
import { formatDate, formatIDR, formatNumber } from "@/lib/format";
import { CustomerActions } from "./customer-actions";
import { CustomerCreateButton } from "./customer-create-button";
import { CustomerFilters } from "./customer-filters";

export const metadata = { title: "Pelanggan" };
export const dynamic = "force-dynamic";

type SearchParams = { q?: string; status?: string; page?: string };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePermission("customers.view");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : "";
  const status = params.status === "active" || params.status === "inactive" ? params.status : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [result, summary] = await Promise.all([
    listCustomers({ q, status, page, pageSize: 20 }),
    customerSummary(),
  ]);

  const canManage = can(user.role, "customers.manage");
  const filtered = Boolean(q.trim() || status);

  return (
    <>
      <PageHeader
        title="Pelanggan"
        description="Kelola data pelanggan retail, riwayat belanja, dan sisa tagihan."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Pelanggan" }]}
        actions={<CustomerCreateButton canManage={canManage} />}
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Total pelanggan"
          value={formatNumber(summary.total)}
          hint={`${formatNumber(summary.active)} pelanggan aktif`}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Pelanggan aktif"
          value={formatNumber(summary.active)}
          hint={`${formatNumber(summary.total - summary.active)} nonaktif`}
          icon={<UserCheck className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Baru bulan ini"
          value={formatNumber(summary.newThisMonth)}
          hint="Terdaftar sejak awal bulan"
          icon={<UserPlus className="h-4 w-4" />}
        />
        <StatCard
          label="Sisa tagihan pelanggan"
          value={formatIDR(summary.dueAmount)}
          hint={`${formatNumber(summary.withDebt)} pelanggan punya tagihan`}
          icon={<Wallet className="h-4 w-4" />}
          tone={summary.dueAmount > 0 ? "warning" : "neutral"}
        />
      </StatGrid>

      <Card>
        <CardHeader
          title="Daftar pelanggan"
          description={`${formatNumber(result.total)} pelanggan ${filtered ? "sesuai filter" : "terdaftar"}.`}
        />
        <CardBody className="space-y-3">
          <CustomerFilters initialQuery={q} initialStatus={status} />
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Pelanggan</Th>
                  <Th>Kontak</Th>
                  <Th align="right">Pesanan</Th>
                  <Th align="right">Total belanja</Th>
                  <Th align="right">Sisa tagihan</Th>
                  <Th>Terakhir pesanan</Th>
                  <Th>Status</Th>
                  <Th align="right">Aksi</Th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <EmptyRow
                    colSpan={8}
                    message={
                      filtered
                        ? "Tidak ada pelanggan yang cocok dengan filter."
                        : page > 1
                          ? "Tidak ada data di halaman ini."
                          : "Belum ada pelanggan. Tambahkan pelanggan pertama Anda."
                    }
                  />
                ) : (
                  result.rows.map((row) => (
                    <tr key={row.id}>
                      <Td>
                        <p className="font-medium">{row.name}</p>
                        <p className="text-xs text-muted">{row.code}</p>
                      </Td>
                      <Td>
                        <p className="text-sm">{row.phone ?? "—"}</p>
                        {row.email ? <p className="text-xs text-muted">{row.email}</p> : null}
                      </Td>
                      <Td align="right">
                        <p className="tabular-nums">{formatNumber(row.orderCount)}</p>
                        {row.activeOrders > 0 ? (
                          <p className="text-xs" style={{ color: "rgb(var(--brand))" }}>
                            {formatNumber(row.activeOrders)} berjalan
                          </p>
                        ) : null}
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatIDR(row.totalSpent)}
                      </Td>
                      <Td
                        align="right"
                        className="tabular-nums"
                        style={row.dueAmount > 0 ? { color: "rgb(var(--danger))" } : undefined}
                      >
                        {formatIDR(row.dueAmount)}
                      </Td>
                      <Td>
                        <span className="text-xs text-muted">
                          {row.lastOrderAt ? formatDate(row.lastOrderAt) : "Belum pernah"}
                        </span>
                      </Td>
                      <Td>
                        <ActiveBadge active={row.active} />
                      </Td>
                      <Td align="right">
                        <CustomerActions
                          customer={{
                            id: row.id,
                            code: row.code,
                            name: row.name,
                            phone: row.phone ?? "",
                            email: row.email ?? "",
                            address: row.address ?? "",
                            notes: row.notes ?? "",
                            active: row.active,
                          }}
                          orderCount={row.orderCount}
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