import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { formatQty } from "@/lib/format";
import type { OutstandingLine } from "@/lib/partner-ops";

type IntakeItemRow = {
  id: string;
  itemName: string;
  quantity: number;
  unit: string;
  weightKg: number | null;
  condition: string | null;
  note: string | null;
};

/** Rincian baris item batch intake beserta sisa & penyesuaiannya. */
export function IntakeLinesTable({ items, lines }: { items: IntakeItemRow[]; lines: OutstandingLine[] }) {
  function lineFor(item: IntakeItemRow): OutstandingLine | undefined {
    return lines.find(
      (row) =>
        row.itemName.toLowerCase() === item.itemName.toLowerCase() &&
        row.unit.toLowerCase() === item.unit.toLowerCase(),
    );
  }

  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th>Item</Th>
            <Th>Satuan</Th>
            <Th align="right">Masuk</Th>
            <Th align="right">Terkirim</Th>
            <Th align="right">Penyesuaian</Th>
            <Th align="right">Sisa</Th>
            <Th>Catatan</Th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <EmptyRow colSpan={7} message="Batch ini tidak memiliki item." />
          ) : (
            items.map((item) => {
              const line = lineFor(item);
              const outstanding = line?.outstandingQty ?? 0;
              const adjusted = line?.adjustedQty ?? 0;
              return (
                <tr key={item.id}>
                  <Td>
                    <span className="text-sm">{item.itemName}</span>
                  </Td>
                  <Td>
                    <span className="text-xs">{item.unit}</span>
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {formatQty(item.quantity)}
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {formatQty(line?.dispatchedQty ?? 0)}
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {adjusted === 0 ? "—" : `${adjusted > 0 ? "+" : ""}${formatQty(adjusted)}`}
                  </Td>
                  <Td
                    align="right"
                    className="tabular-nums font-medium"
                    style={outstanding > 0 ? { color: "rgb(var(--danger))" } : undefined}
                  >
                    {formatQty(outstanding)}
                  </Td>
                  <Td>
                    <span className="text-xs text-muted">
                      {[item.condition, item.note].filter(Boolean).join(" · ") || "—"}
                    </span>
                  </Td>
                </tr>
              );
            })
          )}
        </tbody>
      </Table>
    </TableWrap>
  );
}