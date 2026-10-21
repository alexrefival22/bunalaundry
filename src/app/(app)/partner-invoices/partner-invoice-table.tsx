import Link from "next/link";
import { Badge, PartnerInvoiceStatusBadge } from "@/components/ui/badge";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { formatDate, formatIDR } from "@/lib/format";
import type { PartnerInvoiceRow } from "@/lib/partner-invoices";

/** Tabel daftar invoice rekap partner (server component). */
export function PartnerInvoiceTable({ rows, filtered }: { rows: PartnerInvoiceRow[]; filtered: boolean }) {
  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th>Invoice</Th>
            <Th>Partner</Th>
            <Th>Periode</Th>
            <Th>Jatuh tempo</Th>
            <Th align="right">Total</Th>
            <Th align="right">Dibayar</Th>
            <Th align="right">Sisa</Th>
            <Th>Status</Th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <EmptyRow
              colSpan={8}
              message={
                filtered ? "Tidak ada invoice yang cocok dengan filter." : "Belum ada invoice partner diterbitkan."
              }
            />
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <Td>
                  <Link href={`/partner-invoices/${row.id}`} className="font-medium hover:underline">
                    {row.invoiceNo}
                  </Link>
                  <p className="text-xs text-muted">
                    {row.orderCount} pesanan · terbit {formatDate(row.issuedAt)}
                  </p>
                </Td>
                <Td>
                  <p className="text-sm">{row.partnerName}</p>
                  <p className="text-xs text-muted">{row.partnerCode}</p>
                </Td>
                <Td>
                  <span className="text-xs">
                    {formatDate(row.periodStart)} – {formatDate(row.periodEnd)}
                  </span>
                </Td>
                <Td>
                  <span className="text-xs">{formatDate(row.dueAt)}</span>
                  {row.overdue ? (
                    <Badge tone="danger" className="ml-1">
                      Lewat
                    </Badge>
                  ) : null}
                </Td>
                <Td align="right" className="tabular-nums">
                  {formatIDR(row.total)}
                </Td>
                <Td align="right" className="tabular-nums">
                  {formatIDR(row.paidAmount)}
                </Td>
                <Td
                  align="right"
                  className="tabular-nums"
                  style={row.dueAmount > 0 ? { color: "rgb(var(--danger))" } : undefined}
                >
                  {/* Invoice VOID sudah dibatalkan, jadi tidak punya sisa tagihan. */}
                  {row.status === "VOID" ? "—" : formatIDR(row.dueAmount)}
                </Td>
                <Td>
                  <PartnerInvoiceStatusBadge status={row.status} />
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </TableWrap>
  );
}