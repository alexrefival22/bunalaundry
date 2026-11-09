import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Lock } from "lucide-react";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { can, canTransition, ORDER_STATUSES, paymentMethodLabel, type OrderStatus } from "@/lib/constants";
import { formatDateTime, formatIDR, formatQty } from "@/lib/format";
import { getOrder } from "@/lib/orders";
import { InvoiceButton } from "./invoice-button";
import { OrderActions } from "./order-actions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const { id } = await params;
  const order = await getOrder(id);
  return { title: order ? `Pesanan ${order.orderNo}` : "Pesanan" };
}

export default async function OrderDetailPage({ params }: Params) {
  const user = await requirePermission("orders.view");
  const { id } = await params;
  const order = await getOrder(id);
  if (!order) notFound();
  if (user.role === "PARTNER" && order.partnerId !== user.partnerId) notFound();

  const status = order.status as OrderStatus;
  const allowedStatuses = ORDER_STATUSES.filter(
    (item) => item !== status && item !== "CANCELLED" && canTransition(status, item, user.role),
  );
  const canCancel =
    can(user.role, "orders.cancel") &&
    status !== "CANCELLED" &&
    (status !== "COMPLETED" || user.role === "OWNER" || user.role === "ADMIN");
  const canPay = can(user.role, "payments.create") && status !== "CANCELLED";
  const canIssueInvoice =
    can(user.role, "invoices.view") &&
    user.role !== "PARTNER" &&
    order.type !== "PARTNER" &&
    status !== "CANCELLED" &&
    !order.invoice;
  // Hapus permanen hanya untuk Owner dan hanya bila tidak ada jejak keuangan
  // atau dokumen (server memeriksa ulang aturan yang sama).
  const canDelete =
    can(user.role, "orders.delete") &&
    status === "CANCELLED" &&
    order.payments.length === 0 &&
    !order.invoice &&
    order.invoiceLinks.length === 0;

  return (
    <>
      {order.serviceCategoryName && <p className="mb-2 text-sm font-semibold">Kategori layanan: {order.serviceCategoryName}</p>}
      <PageHeader
        title={order.orderNo}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
            <span className="text-xs text-muted">
              {order.type === "PARTNER" ? "Pesanan partner" : "Pesanan retail"} ·{" "}
              {formatDateTime(order.receivedAt)}
            </span>
          </span>
        }
        breadcrumb={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Pesanan", href: "/orders" },
          { label: order.orderNo },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {order.invoice ? (
              <ButtonLink href={`/invoices/${order.invoice.id}`} variant="secondary" size="sm">
                <FileText className="h-4 w-4" />
                {order.invoice.invoiceNo}
              </ButtonLink>
            ) : canIssueInvoice ? (
              <InvoiceButton orderId={order.id} />
            ) : null}
            <OrderActions
              orderId={order.id}
              orderNo={order.orderNo}
              status={order.status}
              dueAmount={order.dueAmount}
              paidAmount={order.paidAmount}
              allowedStatuses={allowedStatuses}
              canCancel={canCancel}
              canPay={canPay}
              canDelete={canDelete}
            />
          </div>
        }
      />
      {order.intakeItems.length > 0 && <Card className="mb-4"><CardHeader title="List barang" description="Barang dari batch intake yang termasuk dalam pesanan ini." /><CardBody><TableWrap><Table><thead><tr><Th>Barang</Th><Th>Jumlah</Th><Th>Berat</Th><Th>Catatan</Th></tr></thead><tbody>{order.intakeItems.map((item) => <tr key={item.id}><Td>{item.itemName}</Td><Td>{formatQty(item.quantity)} {item.unit}</Td><Td>{item.weightKg == null ? "–" : formatQty(item.weightKg) + " kg"}</Td><Td>{item.note || "–"}</Td></tr>)}</tbody></Table></TableWrap></CardBody></Card>}

      {order.status === "CANCELLED" ? (
        <div
          className="mb-4 rounded-xl border px-4 py-3 text-sm"
          style={{ backgroundColor: "rgb(var(--danger-soft))", color: "rgb(var(--danger))" }}
        >
          Pesanan dibatalkan {formatDateTime(order.cancelledAt)}
          {order.cancelReason ? ` · ${order.cancelReason}` : ""}
        </div>
      ) : null}

      {order.invoiceLinks.length > 0 ? (
        <div
          className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border px-4 py-3 text-xs"
          style={{ backgroundColor: "rgb(var(--warning-soft))", color: "rgb(var(--warning))" }}
        >
          <Lock className="h-4 w-4 shrink-0" />
          <span>Sudah ditagihkan ke invoice partner:</span>
          {order.invoiceLinks.map((link) => (
            <Link
              key={link.invoiceId}
              href={`/partner-invoices/${link.invoiceId}`}
              className="font-semibold underline"
            >
              {link.invoice?.invoiceNo ?? "Lihat invoice"}
            </Link>
          ))}
          <span>Nilai pesanan terkunci; VOID invoice tersebut bila perlu diubah.</span>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Item pesanan"
              description={`${order.items.length} baris · estimasi selesai ${formatDateTime(order.estimatedDoneAt)}`}
            />
            <CardBody>
              <TableWrap>
                <Table>
                  <thead>
                    <tr>
                      <Th>Layanan</Th>
                      <Th align="right">Qty</Th>
                      <Th align="right">Harga</Th>
                      <Th align="right">Diskon</Th>
                      <Th align="right">Total</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => (
                      <tr key={item.id}>
                        <Td>
                          <p className="text-sm font-medium">{item.serviceName}</p>
                          {item.treatments.length > 0 ? (
                            <p className="text-xs text-muted">
                              + {item.treatments.map((row) => `${row.name} (${row.quantity})`).join(", ")}
                            </p>
                          ) : null}
                          {item.note ? <p className="text-xs text-muted">{item.note}</p> : null}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatQty(item.quantity)} {item.serviceUnit}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {formatIDR(item.unitPrice)}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {item.discount > 0 ? `−${formatIDR(item.discount)}` : "—"}
                        </Td>
                        <Td align="right" className="tabular-nums font-medium">
                          {formatIDR(item.lineTotal)}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Pembayaran"
              description={`Diterima ${formatIDR(order.paidAmount)} dari total ${formatIDR(order.total)}.`}
            />
            <CardBody>
              {order.payments.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted">Belum ada pembayaran tercatat.</p>
              ) : (
                <TableWrap>
                  <Table>
                    <thead>
                      <tr>
                        <Th>Kuitansi</Th>
                        <Th>Waktu</Th>
                        <Th>Metode</Th>
                        <Th>Kasir</Th>
                        <Th align="right">Nominal</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.payments.map((payment) => (
                        <tr key={payment.id}>
                          <Td>
                            <p className="font-mono text-xs">{payment.receiptNo}</p>
                            {payment.note ? <p className="text-xs text-muted">{payment.note}</p> : null}
                          </Td>
                          <Td className="text-xs text-muted">{formatDateTime(payment.paidAt)}</Td>
                          <Td className="text-sm">
                            {paymentMethodLabel(payment.method)}
                            {payment.reference ? (
                              <span className="block text-xs text-muted">{payment.reference}</span>
                            ) : null}
                          </Td>
                          <Td className="text-sm">{payment.receivedBy.name}</Td>
                          <Td
                            align="right"
                            className="tabular-nums"
                            style={payment.type === "REFUND" ? { color: "rgb(var(--danger))" } : undefined}
                          >
                            {payment.type === "REFUND" ? "−" : ""}
                            {formatIDR(payment.amount)}
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </TableWrap>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Riwayat status" description="Jejak perubahan status beserta petugas." />
            <CardBody>
              <ol className="space-y-3">
                {order.statusHistory.map((entry) => (
                  <li key={entry.id} className="flex gap-3">
                    <span
                      className="mt-1 h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: "rgb(var(--brand))" }}
                    />
                    <div className="min-w-0">
                      <p className="text-sm">
                        {entry.fromStatus ? <span className="text-muted">{entry.fromStatus} → </span> : null}
                        <span className="font-medium">{entry.toStatus}</span>
                      </p>
                      <p className="text-xs text-muted">
                        {formatDateTime(entry.createdAt)} · {entry.changedBy.name}
                        {entry.note ? ` · ${entry.note}` : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>


        <div className="space-y-4">
          <Card>
            <CardHeader title="Pelanggan" />
            <CardBody className="space-y-1.5 text-sm">
              {order.partner ? (
                <>
                  <p className="font-medium">{order.partner.name}</p>
                  <p className="text-xs text-muted">Partner · {order.partner.code}</p>
                </>
              ) : order.customer ? (
                <>
                  <p className="font-medium">{order.customer.name}</p>
                  <p className="text-xs text-muted">
                    {order.customer.code}
                    {order.customer.phone ? ` · ${order.customer.phone}` : ""}
                  </p>
                  {order.customer.email ? <p className="text-xs text-muted">{order.customer.email}</p> : null}
                  {order.customer.address ? (
                    <p className="text-xs text-muted">{order.customer.address}</p>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-muted">Pelanggan umum (tanpa data pelanggan).</p>
              )}
              <div className="mt-2 space-y-1 border-t pt-2 text-xs text-muted">
                <p>Dibuat oleh {order.createdBy.name}</p>
                <p>Diterima {formatDateTime(order.receivedAt)}</p>
                <p>Estimasi {formatDateTime(order.estimatedDoneAt)}</p>
                {order.completedAt ? <p>Selesai {formatDateTime(order.completedAt)}</p> : null}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Rincian biaya" />
            <CardBody className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Subtotal</span>
                <span className="tabular-nums">{formatIDR(order.subtotal)}</span>
              </div>
              {order.itemDiscount > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Diskon item</span>
                  <span className="tabular-nums">−{formatIDR(order.itemDiscount)}</span>
                </div>
              ) : null}
              {order.discountAmount > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">
                    Diskon pesanan
                    {order.discountType === "PERCENT" ? ` (${order.discountValue}%)` : ""}
                  </span>
                  <span className="tabular-nums">−{formatIDR(order.discountAmount)}</span>
                </div>
              ) : null}
              {order.pickupFee > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Antar-jemput</span>
                  <span className="tabular-nums">{formatIDR(order.pickupFee)}</span>
                </div>
              ) : null}
              {order.deliveryFee > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Pengantaran</span>
                  <span className="tabular-nums">{formatIDR(order.deliveryFee)}</span>
                </div>
              ) : null}
              {order.additionalFee > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Biaya tambahan</span>
                  <span className="tabular-nums">{formatIDR(order.additionalFee)}</span>
                </div>
              ) : null}
              {order.taxAmount > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Pajak ({order.taxRate}%)</span>
                  <span className="tabular-nums">{formatIDR(order.taxAmount)}</span>
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-3 border-t pt-2 text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatIDR(order.total)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Dibayar</span>
                <span className="tabular-nums" style={{ color: "rgb(var(--success))" }}>
                  {formatIDR(order.paidAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Sisa tagihan</span>
                <span
                  className="tabular-nums font-semibold"
                  style={{ color: order.dueAmount > 0 ? "rgb(var(--danger))" : "rgb(var(--success))" }}
                >
                  {formatIDR(order.dueAmount)}
                </span>
              </div>
            </CardBody>
          </Card>

          {order.notes || order.internalNotes ? (
            <Card>
              <CardHeader title="Catatan" />
              <CardBody className="space-y-2 text-sm">
                {order.notes ? (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">Untuk pelanggan</p>
                    <p className="whitespace-pre-line">{order.notes}</p>
                  </div>
                ) : null}
                {order.internalNotes ? (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">Internal</p>
                    <p className="whitespace-pre-line text-muted">{order.internalNotes}</p>
                  </div>
                ) : null}
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}

