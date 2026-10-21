import { CalendarClock, FileText, ReceiptText, Wallet } from "lucide-react";
import { PaymentStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { formatDateTime, formatIDR, formatNumber } from "@/lib/format";
import { invoiceSummary, listInvoices } from "@/lib/invoices";
import { InvoiceFilters } from "./invoice-filters";

export const metadata = { title: "Invoice" };
export const dynamic = "force-dynamic";

type SearchParams = { q?: string; month?: string; status?: string; page?: string };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePermission("invoices.view");
  const params = await searchParams;

  const q = typeof params.q === "string" ? params.q : "";
  const month = typeof params.month === "string" && /^\d{4}-\d{2}$/.test(params.month) ? params.month : "";
  const status = params.status === "PAID" || params.status === "UNPAID" ? params.status : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [result, summary] = await Promise.all([
    listInvoices({ q, month, status, page, pageSize: 20 }),
    invoiceSummary(),
  ]);

  const filtered = Boolean(q.trim() || month || status);

  return (
    <>
      <PageHeader
        title="Invoice"
        description="Nota dan invoice pesanan yang sudah diterbitkan. Invoice membekukan harga saat diterbitkan sehingga riwayatnya tetap akurat."
        breadcrumb={[{ label: "Dashboard", href: "/dashboard" }, { label: "Invoice" }]}
        actions={
          <ButtonLink href="/orders" variant="secondary" size="sm">
            <ReceiptText className="h-4 w-4" />
            Buat dari pesanan
          </ButtonLink>
        }
      />

      <StatGrid className="mb-5">
        <StatCard
          label="Invoice diterbitkan"
          value={formatNumber(summary.total)}
          hint={`Nilai ${formatIDR(summary.invoicedValue)}`}
          icon={<FileText className="h-4 w-4" />}
          tone="neutral"
        />
        <StatCard
          label="Bulan ini"
          value={formatNumber(summary.monthCount)}
          hint={formatIDR(summary.monthValue)}
          icon={<CalendarClock className="h-4 w-4" />}
        />
        <StatCard
          label="Belum lunas"
          value={formatNumber(summary.unpaidCount)}
          hint="Termasuk pembayaran sebagian"
          icon={<ReceiptText className="h-4 w-4" />}
          tone={summary.unpaidCount > 0 ? "warning" : "success"}
        />
        <StatCard
          label="Sisa tagihan"
          value={formatIDR(summary.outstanding)}
          hint="Dari seluruh invoice aktif"
          icon={<Wallet className="h-4 w-4" />}
          tone={summary.outstanding > 0 ? "warning" : "success"}
        />
      </StatGrid>

      <Card>
        <CardHeader
          title="Daftar invoice"
          description={`${formatNumber(result.total)} invoice ${filtered ? "sesuai filter" : "tercatat"}.`}
        />
        <CardBody className="space-y-3">
          <InvoiceFilters initialQuery={q} initialMonth={month} initialStatus={status} />
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Invoice</Th>
                  <Th>Pesanan</Th>
                  <Th>Pelanggan</Th>
                  <Th>Status</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Sisa</Th>
                  <Th align="right">Aksi</Th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <EmptyRow
                    colSpan={7}
                    message={
                      filtered
                        ? "Tidak ada invoice yang cocok dengan filter."
                        : page > 1
                          ? "Tidak ada data di halaman ini."
                          : "Belum ada invoice. Terbitkan invoice dari halaman detail pesanan."
                    }
                  />
                ) : (
                  result.rows.map((row) => (
                    <tr key={row.id}>
                      <Td>
                        <p className="font-mono text-xs font-medium">{row.invoiceNo}</p>
                        <p className="text-xs text-muted">{formatDateTime(row.issuedAt)}</p>
                      </Td>
                      <Td>
                        <ButtonLink
                          href={`/orders/${row.order.id}`}
                          variant="ghost"
                          size="sm"
                          className="px-0 font-mono text-xs"
                        >
                          {row.order.orderNo}
                        </ButtonLink>
                        <p className="text-xs text-muted">{row.order.type === "PARTNER" ? "Partner" : "Retail"}</p>
                      </Td>
                      <Td className="text-sm">
                        {row.customerName}
                        {row.partnerName ? <p className="text-xs text-muted">{row.partnerName}</p> : null}
                      </Td>
                      <Td>
                        <PaymentStatusBadge status={row.order.paymentStatus} />
                      </Td>
                      <Td align="right" className="tabular-nums font-medium">
                        {formatIDR(row.order.total)}
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {row.order.dueAmount > 0 ? (
                          <span style={{ color: "rgb(var(--danger))" }}>{formatIDR(row.order.dueAmount)}</span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </Td>
                      <Td align="right">
                        <ButtonLink href={`/invoices/${row.id}`} variant="secondary" size="sm">
                          Lihat
                        </ButtonLink>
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
