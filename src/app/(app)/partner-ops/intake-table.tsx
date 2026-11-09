import Link from "next/link";
import { IntakeStatusBadge } from "@/components/ui/badge";
import { IntakeActions } from "./intake-actions";
import type { PartnerOptionLite } from "./intake-form";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { formatDateTime, formatQty } from "@/lib/format";
import type { IntakeRow } from "@/lib/partner-ops";

/** Tabel batch intake partner (server component). */
export function IntakeTable({ rows, filtered, partners, canDelete }: { rows: IntakeRow[]; filtered: boolean; partners: PartnerOptionLite[]; canDelete: boolean }) {
  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th>Intake</Th>
            <Th>Partner</Th>
            <Th>Diterima</Th>
            <Th align="right">Item</Th>
            <Th align="right">Qty masuk</Th>
            <Th align="right">Sisa</Th>
            <Th>Status</Th>
            <Th align="right">Aksi</Th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <EmptyRow
              colSpan={8}
              message={
                filtered
                  ? "Tidak ada batch intake yang cocok dengan filter."
                  : "Belum ada batch intake pada periode ini."
              }
            />
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <Td>
                  <Link href={`/partner-ops/${row.id}`} className="font-medium hover:underline">
                    {row.receiptNo}
                  </Link>
                  <p className="text-xs text-muted">
                    {row.referenceNo ? `Ref ${row.referenceNo}` : `${row.orderCount} pesanan terkait`}
                  </p>
                </Td>
                <Td>
                  <p className="text-sm">{row.partnerName}</p>
                  <p className="text-xs text-muted">{row.partnerCode}</p>
                </Td>
                <Td>
                  <span className="text-xs">{formatDateTime(row.receivedAt)}</span>
                </Td>
                <Td align="right" className="tabular-nums">
                  {row.itemCount}
                </Td>
                <Td align="right" className="tabular-nums">
                  {formatQty(row.intakeQty)}
                </Td>
                <Td
                  align="right"
                  className="tabular-nums"
                  style={row.outstandingQty > 0 ? { color: "rgb(var(--warning))" } : undefined}
                >
                  {row.outstandingQty > 0 ? formatQty(row.outstandingQty) : "—"}
                </Td>
                <Td>
                  <IntakeStatusBadge status={row.status} />
                </Td>
                <Td align="right">
                  <IntakeActions batchId={row.id} receiptNo={row.receiptNo} partners={partners} canDelete={canDelete} />
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </TableWrap>
  );
}