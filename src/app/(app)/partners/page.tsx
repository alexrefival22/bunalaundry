import { Building2, Handshake, UserPlus, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { can, BILLING_CYCLES } from "@/lib/constants";
import { formatDate, formatIDR, formatNumber, toDateInput } from "@/lib/format";
import { listPartners, partnerSummary } from "@/lib/partners";
import { PartnerActions } from "./partner-actions";
import { PartnerCreateButton } from "./partner-create-button";
import { PartnerFilters } from "./partner-filters";

export const metadata = { title: "Data Partner" };
export const dynamic = "force-dynamic";

type SearchParams = { q?: string; status?: string; page?: string };

export default async function PartnersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePermission("partners.view");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : "";
  const status = params.status === "ACTIVE" || params.status === "INACTIVE" ? params.status : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [result, summary] = await Promise.all([
    listPartners({ q, status, page, pageSize: 20 }),
    partnerSummary(),
  ]);

  const canManage = can(user.role, "partners.manage");
  const filtered = Boolean(q.trim() || status);

  return (
    <>
      <PageHeader
        title="Data Partner"
        description="Klien korporat (hotel, kos, salon, reseller) dengan harga khusus, termin pembayaran, dan limit kredit."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Data Partner" }]}
        actions={<PartnerCreateButton canManage={canManage} />}
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Total partner"
          value={formatNumber(summary.total)}
          hint={`${formatNumber(summary.active)} aktif · ${formatNumber(summary.inactive)} nonaktif`}
          icon={<Handshake className="h-4 w-4" />}
        />
        <StatCard
          label="Partner aktif"
          value={formatNumber(summary.active)}
          hint={`${formatNumber(summary.newThisMonth)} baru bulan ini`}
          icon={<Building2 className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Tagihan berjalan"
          value={formatIDR(summary.outstanding)}
          hint={`${formatNumber(summary.withDebt)} partner punya tagihan`}
          icon={<Wallet className="h-4 w-4" />}
          tone={summary.outstanding > 0 ? "warning" : "neutral"}
        />
        <StatCard
          label="Partner baru"
          value={formatNumber(summary.newThisMonth)}
          hint="Terdaftar sejak awal bulan"
          icon={<UserPlus className="h-4 w-4" />}
        />
      </StatGrid>

      <Card>
        <CardHeader
          title="Daftar partner"
          description={`${formatNumber(result.total)} partner ${filtered ? "sesuai filter" : "terdaftar"}.`}
        />
        <CardBody className="space-y-3">
          <PartnerFilters initialQuery={q} initialStatus={status} />
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Partner</Th>
                  <Th>Kontak</Th>
                  <Th>Kategori</Th>
                  <Th align="right">Pesanan</Th>
                  <Th align="right">Tagihan</Th>
                  <Th>Termin</Th>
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
                        ? "Tidak ada partner yang cocok dengan filter."
                        : page > 1
                          ? "Tidak ada data di halaman ini."
                          : "Belum ada partner. Tambahkan partner pertama Anda."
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
                        <p className="text-sm">{row.picName ?? "—"}</p>
                        <p className="text-xs text-muted">{row.phone ?? row.email ?? "Belum ada kontak"}</p>
                      </Td>
                      <Td>
                        <span className="text-xs">{row.category ?? "—"}</span>
                      </Td>
                      <Td align="right">
                        <p className="tabular-nums">{formatNumber(row.orderCount)}</p>
                        {row.activeOrders > 0 ? (
                          <p className="text-xs" style={{ color: "rgb(var(--brand))" }}>
                            {formatNumber(row.activeOrders)} berjalan
                          </p>
                        ) : null}
                      </Td>
                      <Td
                        align="right"
                        className="tabular-nums"
                        style={row.outstanding > 0 ? { color: "rgb(var(--danger))" } : undefined}
                      >
                        {formatIDR(row.outstanding)}
                      </Td>
                      <Td>
                        <p className="text-sm">{row.paymentTermDays} hari</p>
                        <p className="text-xs text-muted">
                          {BILLING_CYCLES.find((cycle) => cycle.value === row.billingCycle)?.label ?? row.billingCycle}
                        </p>
                      </Td>
                      <Td>
                        <Badge tone={row.status === "ACTIVE" ? "success" : "neutral"}>
                          {row.status === "ACTIVE" ? "Aktif" : "Nonaktif"}
                        </Badge>
                        {row.lastOrderAt ? (
                          <p className="mt-0.5 text-[11px] text-muted">Terakhir {formatDate(row.lastOrderAt)}</p>
                        ) : null}
                      </Td>
                      <Td align="right">
                        <PartnerActions
                          partner={{
                            id: row.id,
                            name: row.name,
                            picName: row.picName ?? "",
                            phone: row.phone ?? "",
                            email: row.email ?? "",
                            address: row.address ?? "",
                            category: row.category ?? "",
                            status: row.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
                            startDate: row.startDate ? toDateInput(row.startDate) : "",
                            paymentTermDays: String(row.paymentTermDays),
                            creditLimit: String(row.creditLimit),
                            billingCycle: row.billingCycle,
                            notes: row.notes ?? "",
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
