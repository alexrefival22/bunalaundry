import { ClipboardList, PackageCheck, Receipt, Wallet } from "lucide-react";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { can, unitLabel } from "@/lib/constants";
import { formatDateTime, formatIDR, formatNumber, formatQty } from "@/lib/format";
import { orderSummary, orderWhere } from "@/lib/order-query";
import { listOrders } from "@/lib/orders";
import { OrderFilters } from "./order-filters";

export const metadata = { title: "Pesanan" };
export const dynamic = "force-dynamic";

type SearchParams = { q?: string; status?: string; payment?: string; page?: string };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePermission("orders.view");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : "";
  const status = typeof params.status === "string" ? params.status : "";
  const payment = typeof params.payment === "string" ? params.payment : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const partnerId = user.role === "PARTNER" ? (user.partnerId ?? "__none__") : null;
  const filters = { q, status, paymentStatus: payment, partnerId };

  const [result, summary] = await Promise.all([
    listOrders(orderWhere(filters), { take: 20, skip: (page - 1) * 20 }),
    orderSummary(partnerId),
  ]);

  const canCreate = can(user.role, "orders.create");
  const filtered = Boolean(q.trim() || status || payment);

  return (
    <>
      <PageHeader
        title="Pesanan"
        description="Pantau antrean laundry, status pengerjaan, dan sisa pembayaran."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Pesanan" }]}
        actions={
          canCreate ? (
            <ButtonLink href="/orders/new" size="sm">
              <Receipt className="h-4 w-4" />
              Pesanan baru
            </ButtonLink>
          ) : null
        }
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Pesanan berjalan"
          value={formatNumber(summary.active)}
          hint="Belum selesai / dibatalkan"
          icon={<ClipboardList className="h-4 w-4" />}
        />
        <StatCard
          label="Siap diambil"
          value={formatNumber(summary.ready)}
          hint="Menunggu pelanggan"
          icon={<PackageCheck className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Pesanan hari ini"
          value={formatNumber(summary.today)}
          hint="Diterima sejak 00:00 WIB"
          icon={<Receipt className="h-4 w-4" />}
        />
        <StatCard
          label="Omzet bulan ini"
          value={formatIDR(summary.monthRevenue)}
          hint={`Sisa tagihan ${formatIDR(summary.outstanding)}`}
          icon={<Wallet className="h-4 w-4" />}
          tone={summary.outstanding > 0 ? "warning" : "success"}
        />
      </StatGrid>

      <Card>
        <CardHeader
          title="Daftar pesanan"
          description={`${formatNumber(result.count)} pesanan ${filtered ? "sesuai filter" : "tercatat"}.`}
        />
        <CardBody className="space-y-3">
          <OrderFilters initialQuery={q} initialStatus={status} initialPayment={payment} />
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Pesanan</Th>
                  <Th>Pelanggan</Th>
                  <Th>Item</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Sisa</Th>
                  <Th>Status</Th>
                  <Th>Pembayaran</Th>
                  <Th align="right">Aksi</Th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <EmptyRow
                    colSpan={8}
                    message={
                      filtered
                        ? "Tidak ada pesanan yang cocok dengan filter."
                        : page > 1
                          ? "Tidak ada data di halaman ini."
                          : "Belum ada pesanan. Buat pesanan pertama Anda."
                    }
                  />
                ) : (
                  result.rows.map((row) => {
                    const itemCount = row.items.length;
                    const totalQty = row.items.reduce((sum, item) => sum + item.quantity, 0);
                    const unit = row.items[0]?.serviceUnit;
                    return (
                      <tr key={row.id}>
                        <Td>
                          <p className="font-mono text-sm font-medium">{row.orderNo}</p>
                          <p className="text-xs text-muted">{formatDateTime(row.receivedAt)}</p>
                        </Td>
                        <Td>
                          <p className="text-sm font-medium">
                            {row.customer?.name ?? row.partner?.name ?? "Pelanggan umum"}
                          </p>
                          <p className="text-xs text-muted">
                            {row.type === "PARTNER" ? "Partner" : (row.customer?.phone ?? "Retail")}
                          </p>
                        </Td>
                        <Td>
                          <p className="text-sm">{formatNumber(itemCount)} item</p>
                          <p className="text-xs text-muted">
                            {formatQty(totalQty)} {unit ? unitLabel(unit).replace(/\s*\(.*\)$/, "") : ""}
                          </p>
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatIDR(row.total)}
                        </Td>
                        <Td
                          align="right"
                          className="tabular-nums"
                          style={row.dueAmount > 0 ? { color: "rgb(var(--danger))" } : undefined}
                        >
                          {formatIDR(row.dueAmount)}
                        </Td>
                        <Td>
                          <OrderStatusBadge status={row.status} />
                        </Td>
                        <Td>
                          <PaymentStatusBadge status={row.paymentStatus} />
                        </Td>
                        <Td align="right">
                          <ButtonLink href={`/orders/${row.id}`} variant="secondary" size="sm">
                            Detail
                          </ButtonLink>
                        </Td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </Table>
          </TableWrap>

          <Pagination page={page} pageSize={20} total={result.count} />
        </CardBody>
      </Card>
    </>
  );
}

