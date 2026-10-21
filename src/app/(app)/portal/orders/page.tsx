import { Building2 } from "lucide-react";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { EmptyRow, Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/lib/constants";
import { formatDate, formatIDR, formatQty } from "@/lib/format";
import { portalOrders } from "@/lib/portal";
import { PortalOrderFilters } from "./portal-order-filters";

export const metadata = { title: "Pesanan Saya" };
export const dynamic = "force-dynamic";

type SearchParams = { status?: string; page?: string };

export default async function PortalOrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  if (!user.partnerId) {
    return (
      <EmptyState
        icon={<Building2 className="h-5 w-5" />}
        title="Akun belum terhubung ke partner"
        description="Hubungi admin Buna Laundry agar akun Anda dihubungkan dengan data partner."
      />
    );
  }

  const params = await searchParams;
  const status = ORDER_STATUSES.find((value) => value === params.status) ?? "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const result = await portalOrders(user.partnerId, { status, page, pageSize: 20 });

  return (
    <>
      <PageHeader
        title="Pesanan Saya"
        description="Semua pesanan yang tercatat atas nama partner Anda, beserta status produksi dan pembayarannya."
        breadcrumb={[{ label: "Portal", href: "/portal" }, { label: "Pesanan Saya" }]}
      />

      <Card>
        <CardHeader
          title="Riwayat pesanan"
          description={`${result.total} pesanan ${status ? `berstatus ${ORDER_STATUS_LABELS[status as keyof typeof ORDER_STATUS_LABELS] ?? status}` : "tercatat"}.`}
        />
        <CardBody className="space-y-3">
          <PortalOrderFilters initialStatus={status} />
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Pesanan</Th>
                  <Th>Status</Th>
                  <Th>Item</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Sisa</Th>
                  <Th>Invoice</Th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <EmptyRow
                    colSpan={6}
                    message={
                      status
                        ? "Tidak ada pesanan dengan status tersebut."
                        : page > 1
                          ? "Tidak ada data di halaman ini."
                          : "Belum ada pesanan atas nama partner Anda."
                    }
                  />
                ) : (
                  result.rows.map((row) => (
                    <tr key={row.id}>
                      <Td>
                        <p className="font-medium">{row.orderNo}</p>
                        <p className="text-xs text-muted">
                          {formatDate(row.receivedAt)}
                          {row.completedAt ? ` · selesai ${formatDate(row.completedAt)}` : ""}
                        </p>
                      </Td>
                      <Td>
                        <div className="flex flex-col gap-1">
                          <OrderStatusBadge status={row.status} />
                          <PaymentStatusBadge status={row.paymentStatus} />
                        </div>
                      </Td>
                      <Td>
                        <details>
                          <summary className="cursor-pointer text-xs">
                            {row.items.length} item
                          </summary>
                          <ul className="mt-1 space-y-0.5">
                            {row.items.map((item, index) => (
                              <li key={`${row.id}-${index}`} className="text-xs text-muted">
                                {item.name} · {formatQty(item.quantity)} {item.unit.toLowerCase()} ·{" "}
                                {formatIDR(item.lineTotal)}
                              </li>
                            ))}
                          </ul>
                        </details>
                      </Td>
                      <Td align="right" className="tabular-nums">
                        {formatIDR(row.total)}
                        <p className="text-xs text-muted">dibayar {formatIDR(row.paidAmount)}</p>
                      </Td>
                      <Td
                        align="right"
                        className="tabular-nums"
                        style={row.dueAmount > 0 ? { color: "rgb(var(--danger))" } : undefined}
                      >
                        {formatIDR(row.dueAmount)}
                      </Td>
                      <Td>
                        {row.invoiceNo ? (
                          <span className="text-xs">{row.invoiceNo}</span>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </TableWrap>

          <Pagination page={result.page} pageSize={result.pageSize} total={result.total} />
        </CardBody>
      </Card>
    </>
  );
}
