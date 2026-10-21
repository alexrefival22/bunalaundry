import Link from "next/link";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Handshake,
  Package,
  Plus,
  Receipt,
  Shirt,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { Badge, OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, SectionTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/constants";
import { formatDate, formatIDR } from "@/lib/format";
import { dashboardStats, recentOrders } from "@/lib/stats";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requirePermission("dashboard.view");
  const [stats, latest] = await Promise.all([dashboardStats(), recentOrders({}, 6)]);
  const pipelineTotal = stats.pipeline.reduce((sum, row) => sum + row.count, 0);

  return (
    <>
      <PageHeader
        title={`Halo, ${user.name.split(" ")[0]}`}
        description={`Ringkasan operasional untuk ${formatDate(new Date(stats.today.dateKey))}.`}
        breadcrumb={[{ label: "Dashboard" }]}
        actions={
          <>
            {can(user.role, "orders.create") ? (
              <ButtonLink href="/orders/new" size="sm">
                <Plus className="h-4 w-4" />
                Pesanan baru
              </ButtonLink>
            ) : null}
            {can(user.role, "partner.ops") ? (
              <ButtonLink href="/partner-ops" variant="secondary" size="sm">
                <Package className="h-4 w-4" />
                Terima dari partner
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <StatGrid>
        <StatCard
          label="Pesanan hari ini"
          value={stats.today.orders}
          hint={`${stats.today.completed} selesai diserahkan`}
          icon={<Receipt className="h-4 w-4" />}
        />
        <StatCard
          label="Pembayaran hari ini"
          value={formatIDR(stats.today.revenue)}
          hint={stats.today.refunds > 0 ? `Refund: ${formatIDR(stats.today.refunds)}` : "Tanpa refund"}
          icon={<Banknote className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Piutang berjalan"
          value={formatIDR(stats.outstanding.total)}
          hint={`${stats.outstanding.orders} pesanan belum lunas`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone={stats.outstanding.total > 0 ? "warning" : "neutral"}
        />
        <StatCard
          label="Antrian aktif"
          value={stats.activeOrders}
          hint={`${stats.readyCount} siap diambil · ${stats.onHoldCount} ditahan`}
          icon={<Shirt className="h-4 w-4" />}
        />
      </StatGrid>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Antrian produksi"
            description={pipelineTotal > 0 ? `${pipelineTotal} pesanan sedang diproses` : "Tidak ada pesanan aktif"}
            actions={
              <Link href="/orders" className="link text-xs font-medium">
                Lihat semua
              </Link>
            }
          />
          <CardBody>
            {pipelineTotal === 0 ? (
              <EmptyState
                icon={<Sparkles className="h-5 w-5" />}
                title="Antrean bersih"
                description="Semua pesanan sudah selesai. Pesanan baru akan muncul di sini."
              />
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {stats.pipeline
                  .filter((row) => row.count > 0)
                  .map((row) => (
                    <li
                      key={row.status}
                      className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5"
                      style={{ backgroundColor: "rgb(var(--surface-muted))" }}
                    >
                      <OrderStatusBadge status={row.status} />
                      <span className="text-sm font-semibold">{row.count}</span>
                    </li>
                  ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Bulan ini" description={`Periode ${stats.month.monthKey}`} />
          <CardBody className="space-y-3">
            <Metric label="Pesanan masuk" value={String(stats.month.orders)} />
            <Metric label="Pembayaran diterima" value={formatIDR(stats.month.revenue)} strong />
            <Metric
              label="Refund"
              value={formatIDR(stats.month.refunds)}
              tone={stats.month.refunds > 0 ? "danger" : undefined}
            />
            <div className="divider" />
            <Metric label="Piutang partner" value={formatIDR(stats.outstanding.partner)} />
            <Metric label="Piutang retail" value={formatIDR(stats.outstanding.retail)} />
            <div className="divider" />
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 text-muted">
                <Handshake className="h-4 w-4" /> Partner aktif
              </span>
              <span className="font-medium">
                {stats.partner.active}/{stats.partner.total}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 text-muted">
                <Users className="h-4 w-4" /> Pelanggan
              </span>
              <span className="font-medium">
                {stats.customers.total}
                <span className="ml-1 text-xs font-normal text-muted">
                  (+{stats.customers.newThisMonth} bulan ini)
                </span>
              </span>
            </div>
          </CardBody>
        </Card>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <SectionTitle>Pesanan terbaru</SectionTitle>
          <Link href="/orders" className="link text-xs font-medium">
            Buka daftar pesanan
          </Link>
        </div>

        <TableWrap>
          <Table>
            <thead>
              <tr>
                <Th>No. Pesanan</Th>
                <Th>Pelanggan / Partner</Th>
                <Th>Tanggal</Th>
                <Th>Status</Th>
                <Th>Pembayaran</Th>
                <Th align="right">Total</Th>
                <Th align="right">Sisa</Th>
              </tr>
            </thead>
            <tbody>
              {latest.length === 0 ? (
                <tr>
                  <Td colSpan={7}>
                    <EmptyState
                      icon={<Receipt className="h-5 w-5" />}
                      title="Belum ada pesanan"
                      description="Buat pesanan pertama untuk melihat ringkasannya di sini."
                      action={
                        can(user.role, "orders.create") ? (
                          <ButtonLink href="/orders/new" size="sm">
                            Buat pesanan
                          </ButtonLink>
                        ) : undefined
                      }
                    />
                  </Td>
                </tr>
              ) : (
                latest.map((order) => (
                  <tr key={order.id}>
                    <Td>
                      <Link href={`/orders/${order.id}`} className="link font-medium">
                        {order.orderNo}
                      </Link>
                      <span className="mt-0.5 block text-xs text-muted">
                        {order.type === "PARTNER" ? "Partner" : "Retail"}
                      </span>
                    </Td>
                    <Td>
                      <span className="block">{order.customerName ?? order.partnerName ?? "-"}</span>
                      {order.customerName && order.partnerName ? (
                        <span className="text-xs text-muted">{order.partnerName}</span>
                      ) : null}
                    </Td>
                    <Td>
                      <span className="block">{formatDate(order.receivedAt)}</span>
                      <span className="text-xs text-muted">
                        Est. {order.estimatedDoneAt ? formatDate(order.estimatedDoneAt) : "-"}
                      </span>
                    </Td>
                    <Td>
                      <OrderStatusBadge status={order.status} />
                    </Td>
                    <Td>
                      <PaymentStatusBadge status={order.paymentStatus} />
                    </Td>
                    <Td align="right">{formatIDR(order.total)}</Td>
                    <Td align="right">
                      {order.dueAmount > 0 ? (
                        <span className="font-medium" style={{ color: "rgb(var(--warning))" }}>
                          {formatIDR(order.dueAmount)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted">
                          <CheckCircle2 className="h-3.5 w-3.5" style={{ color: "rgb(var(--success))" }} />
                          Lunas
                        </span>
                      )}
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </TableWrap>
      </section>

      {stats.onHoldCount > 0 ? (
        <div
          className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border p-4"
          style={{ borderColor: "rgb(var(--warning))", backgroundColor: "rgb(var(--warning-soft))" }}
        >
          <AlertTriangle className="h-4 w-4" style={{ color: "rgb(var(--warning))" }} />
          <p className="text-xs">
            <strong className="font-semibold">{stats.onHoldCount} pesanan ditahan.</strong> Periksa catatan internal lalu
            hubungi pelanggan bila diperlukan.
          </p>
          <Badge tone="warning" className="ml-auto">
            Perlu tindakan
          </Badge>
        </div>
      ) : null}
    </>
  );
}

function Metric({
  label,
  value,
  strong,
  tone,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: "danger";
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted">{label}</span>
      <span
        className={strong ? "font-semibold" : "font-medium"}
        style={tone === "danger" ? { color: "rgb(var(--danger))" } : undefined}
      >
        {value}
      </span>
    </div>
  );
}