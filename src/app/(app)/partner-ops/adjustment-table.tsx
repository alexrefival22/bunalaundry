import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { formatDateTime, formatQty } from "@/lib/format";
import type { AdjustmentRow } from "@/lib/partner-ops";

/** Riwayat penyesuaian rekonsiliasi (server component). */
export function AdjustmentTable({ rows }: { rows: AdjustmentRow[] }) {
  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th>Waktu</Th>
            <Th>Batch / partner</Th>
            <Th>Item</Th>
            <Th align="right">Selisih</Th>
            <Th>Alasan</Th>
            <Th>Dicatat oleh</Th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <EmptyRow colSpan={6} message="Belum ada penyesuaian rekonsiliasi." />
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <Td>
                  <span className="text-xs">{formatDateTime(row.createdAt)}</span>
                </Td>
                <Td>
                  <p className="text-sm">{row.receiptNo ?? "Tanpa batch"}</p>
                  <p className="text-xs text-muted">{row.partnerName}</p>
                </Td>
                <Td>
                  <span className="text-sm">{row.itemName}</span>
                </Td>
                <Td
                  align="right"
                  className="tabular-nums"
                  style={{ color: row.quantity < 0 ? "rgb(var(--danger))" : "rgb(var(--success))" }}
                >
                  {row.quantity > 0 ? "+" : ""}
                  {formatQty(row.quantity)}
                </Td>
                <Td>
                  <span className="text-xs">{row.reason}</span>
                </Td>
                <Td>
                  <span className="text-xs">{row.createdByName}</span>
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </TableWrap>
  );
}