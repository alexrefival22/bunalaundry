import Link from "next/link";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { formatDateTime, formatQty } from "@/lib/format";
import type { DispatchRow } from "@/lib/partner-ops";

/** Tabel batch pengiriman ke partner (server component). */
export function DispatchTable({ rows, filtered }: { rows: DispatchRow[]; filtered: boolean }) {
  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th>Pengiriman</Th>
            <Th>Partner</Th>
            <Th>Diserahkan</Th>
            <Th align="right">Item</Th>
            <Th align="right">Qty keluar</Th>
            <Th>Diterima oleh</Th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <EmptyRow
              colSpan={6}
              message={
                filtered
                  ? "Tidak ada pengiriman yang cocok dengan filter."
                  : "Belum ada pengiriman pada periode ini."
              }
            />
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <Td>
                  <p className="font-medium">{row.dispatchNo}</p>
                  <p className="text-xs text-muted">
                    {row.receiptNo ? (
                      row.intakeBatchId ? (
                        <Link href={`/partner-ops/${row.intakeBatchId}`} className="hover:underline">
                          {`Intake ${row.receiptNo}`}
                        </Link>
                      ) : (
                        `Intake ${row.receiptNo}`
                      )
                    ) : (
                      "Tanpa batch intake"
                    )}
                  </p>
                </Td>
                <Td>
                  <p className="text-sm">{row.partnerName}</p>
                  <p className="text-xs text-muted">
                    {row.items
                      .slice(0, 2)
                      .map((item) => `${item.itemName} ${formatQty(item.quantity)} ${item.unit}`)
                      .join(" · ")}
                    {row.items.length > 2 ? ` +${row.items.length - 2} item` : ""}
                  </p>
                </Td>
                <Td>
                  <span className="text-xs">{formatDateTime(row.dispatchedAt)}</span>
                </Td>
                <Td align="right" className="tabular-nums">
                  {row.itemCount}
                </Td>
                <Td align="right" className="tabular-nums">
                  {formatQty(row.totalQty)}
                </Td>
                <Td>
                  <p className="text-sm">{row.receivedByName ?? "—"}</p>
                  <p className="text-xs text-muted">Diserahkan oleh {row.handedOverByName}</p>
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </TableWrap>
  );
}