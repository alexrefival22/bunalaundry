import { Banknote, CalendarClock, ReceiptText, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { paymentMethodLabel } from "@/lib/constants";
import { formatDateTime, formatIDR, formatNumber } from "@/lib/format";
import { listPayments, paymentSummary } from "@/lib/payments";
import { PaymentFilters } from "./payment-filters";

export const metadata = { title: "Pembayaran" };
export const dynamic = "force-dynamic";

type SearchParams = { q?: string; method?: string; type?: string; page?: string };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePermission("payments.create");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : "";
  const method = typeof params.method === "string" ? params.method : "";
  const type = params.type === "PAYMENT" || params.type === "REFUND" ? params.type : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const partnerId = user.role === "PARTNER" ? (user.partnerId ?? "__none__") : null;

  const [result, summary] = await Promise.all([
    listPayments({ q, method, type, partnerId, page, pageSize: 20 }),
    paymentSummary(partnerId),
  ]);

  const filtered = Boolean(q.trim() || method || type);

  return (
    <>
      <PageHeader
        title="Pembayaran"
        description="Riwayat penerimaan pembayaran dan refund. Pencatatan pembayaran dilakukan dari halaman pesanan."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Pembayaran" }]}
        actions={
          <ButtonLink href="/orders?status=unpaid" variant="secondary" size="sm">
            <ReceiptText className="h-4 w-4" />
            Pesanan belum lunas
          </ButtonLink>
        }
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Kas masuk hari ini"
          value={formatIDR(summary.todayNet)}
          hint={`${formatNumber(summary.todayCount)} transaksi`}
          icon={<Banknote className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Kas masuk bulan ini"
          value={formatIDR(summary.monthNet)}
          hint="Setelah dikurangi refund"
          icon={<CalendarClock className="h-4 w-4" />}
        />
        <StatCard
          label="Sisa tagihan"
          value={formatIDR(summary.outstanding)}
          hint="Semua pesanan berjalan"
          icon={<Wallet className="h-4 w-4" />}
          tone={summary.outstanding > 0 ? "warning" : "neutral"}
        />
        <StatCard
          label="Transaksi hari ini"
          value={formatNumber(summary.todayCount)}
          hint="Termasuk refund"
          icon={<ReceiptText className="h-4 w-4" />}
          tone="neutral"
        />
      </StatGrid>

      <Card>
        <CardHeader
          title="Riwayat pembayaran"
          description={`${formatNumber(result.total)} transaksi ${filtered ? "sesuai filter" : "tercatat"}.`}
        />
        <CardBody className="space-y-3">
          <PaymentFilters initialQuery={q} initialMethod={method} initialType={type} />
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Kuitansi</Th>
                  <Th>Pesanan</Th>
                  <Th>Waktu</Th>
                  <Th>Metode</Th>
                  <Th>Kasir</Th>
                  <Th align="right">Nominal</Th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <EmptyRow
                    colSpan={6}
                    message={
                      filtered
                        ? "Tidak ada pembayaran yang cocok dengan filter."
                        : page > 1
                          ? "Tidak ada data di halaman ini."
                          : "Belum ada pembayaran tercatat."
                    }
                  />
                ) : (
                  result.rows.map((row) => (
                    <tr key={row.id}>
                      <Td>
                        <p className="font-mono text-xs font-medium">{row.receiptNo}</p>
                        {row.note ? <p className="text-xs text-muted">{row.note}</p> : null}
                        {row.type === "REFUND" ? (
                          <Badge tone="danger" className="mt-1">
                            Refund
                          </Badge>
                        ) : null}
                      </Td>
                      <Td>
                        {row.order ? (
                          <ButtonLink
                            href={`/orders/${row.order.id}`}
                            variant="ghost"
                            size="sm"
                            className="px-0 font-mono text-xs"
                          >
                            {row.order.orderNo}
                          </ButtonLink>
                        ) : row.partnerInvoice ? (
                          <span className="font-mono text-xs">{row.partnerInvoice.invoiceNo}</span>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                        <p className="text-xs text-muted">{row.order?.customer?.name ?? "Partner"}</p>
                      </Td>
                      <Td className="text-xs text-muted">{formatDateTime(row.paidAt)}</Td>
                      <Td className="text-sm">
                        {paymentMethodLabel(row.method)}
                        {row.reference ? (
                          <span className="block text-xs text-muted">{row.reference}</span>
                        ) : null}
                      </Td>
                      <Td className="text-sm">{row.receivedBy.name}</Td>
                      <Td
                        align="right"
                        className="tabular-nums font-medium"
                        style={row.type === "REFUND" ? { color: "rgb(var(--danger))" } : undefined}
                      >
                        {row.type === "REFUND" ? "−" : ""}
                        {formatIDR(row.amount)}
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableWrap>

          <Pagination page={page} pageSize={20} total={result.total} />
        </CardBody>
      </Card>
    </>
  );
}

