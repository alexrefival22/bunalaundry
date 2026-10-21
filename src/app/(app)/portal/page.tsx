import Link from "next/link";
import { redirect } from "next/navigation";
import { Banknote, Building2, CreditCard, FileText, Package, Receipt, Truck } from "lucide-react";
import { Badge, OrderStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, SectionTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";
import { homePathForRole, requireUser } from "@/lib/auth";
import { BILLING_CYCLES } from "@/lib/constants";
import { formatDate, formatIDR } from "@/lib/format";
import { partnerPortalStats, recentOrders } from "@/lib/stats";

export const metadata = { title: "Portal Partner" };
export const dynamic = "force-dynamic";

const INVOICE_TONES: Record<string, "neutral" | "warning" | "success" | "info"> = {
  UNPAID: "warning",
  PARTIAL: "info",
  PAID: "success",
  VOID: "neutral",
};

const INVOICE_LABELS: Record<string, string> = {
  UNPAID: "Belum dibayar",
  PARTIAL: "Dibayar sebagian",
  PAID: "Lunas",
  VOID: "Dibatalkan",
};

function cycleLabel(value: string | null): string {
  if (!value) return "-";
  return BILLING_CYCLES.find((item) => item.value === value)?.label ?? value;
}

export default async function PartnerPortalPage() {
  const user = await requireUser();
  if (user.role !== "PARTNER") redirect(homePathForRole(user.role));

  if (!user.partnerId) {
    return (
      <EmptyState
        icon={<Building2 className="h-5 w-5" />}
        title="Akun belum terhubung ke partner"
        description="Hubungi admin Buna Laundry agar akun Anda dihubungkan dengan data partner."
      />
    );
  }

  const [stats, latest] = await Promise.all([
    partnerPortalStats(user.partnerId),
    recentOrders({ partnerId: user.partnerId }, 5),
  ]);

  const remainingCredit = Math.max(stats.creditLimit - stats.creditUsed, 0);
  const creditRatio = stats.creditLimit > 0 ? Math.min((stats.creditUsed / stats.creditLimit) * 100, 100) : 0;

  return (
    <>
      <PageHeader
        title="Portal Partner"
        description={
          stats.profile
            ? `${stats.profile.name} · ${stats.profile.code}${
                stats.profile.category ? ` · ${stats.profile.category}` : ""
              }`
            : user.partnerName ?? ""
        }
        breadcrumb={[{ label: "Portal" }]}
        actions={
          <>
            <ButtonLink href="/portal/orders" variant="secondary" size="sm">
              <Receipt className="h-4 w-4" />
              Pesanan saya
            </ButtonLink>
            <ButtonLink href="/portal/invoices" size="sm">
              <FileText className="h-4 w-4" />
              Invoice saya
            </ButtonLink>
          </>
        }
      />

      <StatGrid>
        <StatCard
          label="Pesanan bulan ini"
          value={stats.month.orders}
          hint={`Periode ${stats.month.monthKey}`}
          icon={<Package className="h-4 w-4" />}
        />
        <StatCard
          label="Tagihan bulan ini"
          value={formatIDR(stats.month.billed)}
          hint={`Dibayar ${formatIDR(stats.month.paid)}`}
          icon={<Banknote className="h-4 w-4" />}
        />
        <StatCard
          label="Sisa tagihan"
          value={formatIDR(stats.outstandingAmount)}
          hint={`${stats.invoices.unpaid} invoice belum lunas`}
          icon={<CreditCard className="h-4 w-4" />}
          tone={stats.outstandingAmount > 0 ? "warning" : "success"}
        />
        <StatCard
          label="Pesanan diproses"
          value={stats.activeOrders}
          hint="Sedang dicuci, disetrika, atau diantar"
          icon={<Truck className="h-4 w-4" />}
        />
      </StatGrid>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Pesanan terbaru"
            actions={
              <Link href="/portal/orders" className="link text-xs font-medium">
                Lihat semua
              </Link>
            }
          />
          <CardBody className="px-0 py-0">
            <TableWrap className="rounded-none border-0">
              <Table>
                <thead>
                  <tr>
                    <Th>No. Pesanan</Th>
                    <Th>Diterima</Th>
                    <Th>Status</Th>
                    <Th align="right">Total</Th>
                    <Th align="right">Sisa</Th>
                  </tr>
                </thead>
                <tbody>
                  {latest.length === 0 ? (
                    <tr>
                      <Td colSpan={5}>
                        <EmptyState
                          icon={<Package className="h-5 w-5" />}
                          title="Belum ada pesanan"
                          description="Pesanan yang diterima Buna Laundry akan tampil di sini."
                        />
                      </Td>
                    </tr>
                  ) : (
                    latest.map((order) => (
                      <tr key={order.id}>
                        <Td>
                          <span className="font-medium">{order.orderNo}</span>
                          {order.customerName ? (
                            <span className="mt-0.5 block text-xs text-muted">{order.customerName}</span>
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
                        <Td align="right">{formatIDR(order.total)}</Td>
                        <Td align="right">
                          {order.dueAmount > 0 ? (
                            <span className="font-medium" style={{ color: "rgb(var(--warning))" }}>
                              {formatIDR(order.dueAmount)}
                            </span>
                          ) : (
                            <span className="text-xs text-muted">Lunas</span>
                          )}
                        </Td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </TableWrap>
          </CardBody>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Kredit & termin" description="Ringkasan fasilitas tagihan Anda" />
            <CardBody className="space-y-3">
              <Row label="Limit kredit" value={formatIDR(stats.creditLimit)} />
              <Row label="Terpakai" value={formatIDR(stats.creditUsed)} />
              <Row label="Sisa limit" value={formatIDR(remainingCredit)} strong />
              <div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: "rgb(var(--surface-muted))" }}
                  role="progressbar"
                  aria-valuenow={Math.round(creditRatio)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Pemakaian limit kredit"
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${creditRatio}%`,
                      backgroundColor: creditRatio >= 80 ? "rgb(var(--danger))" : "rgb(var(--brand))",
                    }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted">{Math.round(creditRatio)}% limit terpakai</p>
              </div>
              <div className="divider" />
              <Row label="Siklus tagihan" value={cycleLabel(stats.profile?.billingCycle ?? null)} />
              <Row label="Jatuh tempo" value={stats.profile ? `${stats.profile.paymentTermDays} hari` : "-"} />
              <Row label="Status partner" value={stats.profile?.status === "ACTIVE" ? "Aktif" : "Nonaktif"} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Invoice terbaru"
              actions={
                <Link href="/portal/invoices" className="link text-xs font-medium">
                  Semua invoice
                </Link>
              }
            />
            <CardBody className="space-y-3">
              {stats.latestInvoices.length === 0 ? (
                <EmptyState
                  icon={<FileText className="h-5 w-5" />}
                  title="Belum ada invoice"
                  description="Invoice akan terbit sesuai siklus tagihan partner Anda."
                />
              ) : (
                <ul className="space-y-2.5">
                  {stats.latestInvoices.map((invoice) => (
                    <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{invoice.invoiceNo}</p>
                        <p className="text-xs text-muted">
                          {formatDate(invoice.periodStart)} - {formatDate(invoice.periodEnd)} · JT{" "}
                          {formatDate(invoice.dueAt)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium">{formatIDR(invoice.total)}</p>
                        <Badge tone={INVOICE_TONES[invoice.status] ?? "neutral"} className="mt-0.5">
                          {INVOICE_LABELS[invoice.status] ?? invoice.status}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <section className="mt-6">
        <SectionTitle>Butuh bantuan?</SectionTitle>
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-xs text-muted">
              Simpan riwayat pesanan dan invoice Anda. Hubungi admin Buna Laundry bila ada selisih jumlah item, berat,
              atau nominal tagihan.
            </p>
            <ButtonLink href="/portal/reports" variant="secondary" size="sm">
              Lihat laporan saya
            </ButtonLink>
          </CardBody>
        </Card>
      </section>
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted">{label}</span>
      <span className={strong ? "font-semibold" : "font-medium"}>{value}</span>
    </div>
  );
}