import Link from "next/link";
import { OrderStatusBadge } from "@/components/ui/badge";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { formatDateTime, formatIDR, formatQty } from "@/lib/format";
import type { IntakeBatchDetail } from "@/lib/partner-ops";

type Dispatches = IntakeBatchDetail["dispatches"];
type Adjustments = IntakeBatchDetail["adjustments"];
type RelatedOrder = IntakeBatchDetail["orders"][number];

/** Riwayat pengiriman (dispatch) untuk satu batch intake. */
export function DispatchHistory({ dispatches }: { dispatches: Dispatches }) {
  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th>Pengiriman</Th>
            <Th>Waktu</Th>
            <Th>Item</Th>
            <Th>Diterima oleh</Th>
            <Th>Diserahkan oleh</Th>
          </tr>
        </thead>
        <tbody>
          {dispatches.length === 0 ? (
            <EmptyRow colSpan={5} message="Belum ada pengiriman untuk batch ini." />
          ) : (
            dispatches.map((dispatch) => (
              <tr key={dispatch.id}>
                <Td>
                  <span className="text-sm font-medium">{dispatch.dispatchNo}</span>
                </Td>
                <Td>
                  <span className="text-xs">{formatDateTime(dispatch.dispatchedAt)}</span>
                </Td>
                <Td>
                  <span className="text-xs">
                    {dispatch.items
                      .map((item) => `${item.itemName} ${formatQty(item.quantity)} ${item.unit}`)
                      .join(" · ")}
                  </span>
                </Td>
                <Td>
                  <span className="text-xs">{dispatch.receivedByName ?? "—"}</span>
                </Td>
                <Td>
                  <span className="text-xs text-muted">{dispatch.handedOverBy.name}</span>
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </TableWrap>
  );
}

/** Riwayat penyesuaian rekonsiliasi untuk satu batch intake. */
export function AdjustmentHistory({ adjustments }: { adjustments: Adjustments }) {
  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th>Waktu</Th>
            <Th>Item</Th>
            <Th align="right">Selisih</Th>
            <Th>Alasan</Th>
            <Th>Dicatat oleh</Th>
          </tr>
        </thead>
        <tbody>
          {adjustments.length === 0 ? (
            <EmptyRow colSpan={5} message="Belum ada penyesuaian untuk batch ini." />
          ) : (
            adjustments.map((adjustment) => (
              <tr key={adjustment.id}>
                <Td>
                  <span className="text-xs">{formatDateTime(adjustment.createdAt)}</span>
                </Td>
                <Td>
                  <span className="text-sm">{adjustment.itemName}</span>
                </Td>
                <Td
                  align="right"
                  className="tabular-nums"
                  style={{ color: adjustment.quantity < 0 ? "rgb(var(--danger))" : "rgb(var(--success))" }}
                >
                  {adjustment.quantity > 0 ? "+" : ""}
                  {formatQty(adjustment.quantity)}
                </Td>
                <Td>
                  <span className="text-xs">{adjustment.reason}</span>
                </Td>
                <Td>
                  <span className="text-xs text-muted">{adjustment.createdBy.name}</span>
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </TableWrap>
  );
}

/** Pesanan partner yang ditautkan ke batch intake ini. */
export function RelatedOrders({ orders }: { orders: RelatedOrder[] }) {
  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <Th>Pesanan</Th>
            <Th>Tanggal</Th>
            <Th>Status</Th>
            <Th align="right">Total</Th>
            <Th align="right">Sisa tagihan</Th>
          </tr>
        </thead>
        <tbody>
          {orders.length === 0 ? (
            <EmptyRow colSpan={5} message="Belum ada pesanan yang ditautkan ke batch ini." />
          ) : (
            orders.map((order) => (
              <tr key={order.id}>
                <Td>
                  <Link href={`/orders/${order.id}`} className="text-sm font-medium hover:underline">
                    {order.orderNo}
                  </Link>
                </Td>
                <Td>
                  <span className="text-xs">{formatDateTime(order.receivedAt)}</span>
                </Td>
                <Td>
                  <OrderStatusBadge status={order.status} />
                </Td>
                <Td align="right" className="tabular-nums">
                  {formatIDR(order.total)}
                </Td>
                <Td align="right" className="tabular-nums">
                  {formatIDR(order.dueAmount)}
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </TableWrap>
  );
}