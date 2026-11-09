import { groupInvoiceOrders } from "@/lib/partner-invoice-groups";
import { invoiceItemMeasurements } from "@/lib/invoice-measurements";
import { Fragment } from "react";
import { Badge } from "@/components/ui/badge";
import { Table, TableWrap, Td, Th } from "@/components/ui/table";
import { formatDate, formatIDR, formatQty } from "@/lib/format";
import type { PartnerInvoiceDetail } from "@/lib/partner-invoices";

type BusinessInfo = {
  name: string;
  address: string;
  phone: string;
  email: string;
  paymentInfo: string;
  footer: string;
  terms: string;
  accentColor: string;
  logoUrl?: string;
  showLogo?: boolean;
};

/** Dokumen invoice partner yang siap dicetak / disimpan sebagai PDF. */
export function PartnerInvoiceDocument({
  detail,
  business,
  statusLabel,
  statusTone = "neutral",
}: {
  detail: PartnerInvoiceDetail;
  business: BusinessInfo;
  statusLabel: string;
  statusTone?: "neutral" | "info" | "success" | "warning" | "danger" | "progress";
}) {
  const { invoice, partner, orders, payments, dueAmount } = detail;

  return (
    <section className="card mx-auto max-w-4xl p-6 print:rounded-none print:border-0 print:shadow-none">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            {business.showLogo && business.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={business.logoUrl}
                alt={business.name}
                className="h-12 w-12 shrink-0 rounded-lg object-contain"
              />
            ) : (
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-lg font-bold text-white"
                style={{ backgroundColor: business.accentColor }}
                aria-hidden="true"
              >
                {business.name.trim().charAt(0).toUpperCase() || "B"}
              </span>
            )}
            <h1 className="text-lg font-semibold" style={{ color: business.accentColor }}>
              {business.name}
            </h1>
          </div>
          {business.address ? <p className="mt-1 text-xs text-muted">{business.address}</p> : null}
          <p className="text-xs text-muted">{[business.phone, business.email].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold uppercase tracking-wide">Invoice Partner</p>
          <p className="mt-1 text-base font-semibold">{invoice.invoiceNo}</p>
          <p className="text-xs text-muted">
            Periode {formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd)}
          </p>
          <p className="text-xs text-muted">
            Terbit {formatDate(invoice.issuedAt)} · jatuh tempo {formatDate(invoice.dueAt)}
          </p>
          <div className="mt-2">
            <Badge tone={statusTone}>{statusLabel}</Badge>
          </div>
        </div>
      </header>

      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Ditagihkan kepada</p>
          <p className="mt-1 text-sm font-medium">
            {partner.name} ({partner.code})
          </p>
          {partner.picName ? <p className="text-xs text-muted">PIC: {partner.picName}</p> : null}
          {partner.address ? <p className="text-xs text-muted">{partner.address}</p> : null}
          <p className="text-xs text-muted">{[partner.phone, partner.email].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Ringkasan</p>
          <p className="mt-1 text-xs text-muted">{orders.length} pesanan pada periode ini</p>
          <p className="text-xs text-muted">Termin pembayaran {partner.paymentTermDays} hari</p>
          <p className="text-xs text-muted">Diterbitkan oleh {invoice.createdByName}</p>
        </div>
      </div>

      <TableWrap className="mb-4">
        <Table>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th align="right">Qty</Th>
              <Th align="right">Berat</Th>
              <Th align="right">Harga</Th>
              <Th align="right">Diskon</Th>
              <Th align="right">Jumlah</Th>
            </tr>
          </thead>
          <tbody>
            {groupInvoiceOrders(orders).map((group) => <Fragment key={group.name}>
              <tr><Td colSpan={6} className="font-semibold uppercase">{group.name}</Td></tr>
              {group.orders.map((order) => (
              <Fragment key={order.id}>
                <tr style={{ backgroundColor: "rgb(var(--surface-muted))" }}>
                  <Td colSpan={5}>
                    <span className="text-sm font-medium">{order.orderNo}</span>
                    <span className="block text-xs text-muted">
                      {formatDate(order.receivedAt)} · total {formatIDR(order.total)} · dibayar{" "}
                      {formatIDR(order.paidAmount)}
                    </span>
                  </Td>
                  <Td align="right" className="text-sm font-semibold tabular-nums">
                    {formatIDR(order.amount)}
                  </Td>
                </tr>
                {order.items.map((item, itemIndex) => (
                  <Fragment key={`${order.id}-${itemIndex}`}>
                    <tr>
                      <Td>
                        <span className="text-xs">{item.serviceName}</span>
                        {item.note ? <span className="block text-[11px] text-muted">{item.note}</span> : null}
                      </Td>
                      <Td align="right" className="whitespace-nowrap text-xs tabular-nums">
                        {invoiceItemMeasurements(item).quantity}
                      </Td>
                      <Td align="right" className="whitespace-nowrap text-xs tabular-nums">
                        {invoiceItemMeasurements(item).weight}
                      </Td>
                      <Td align="right" className="whitespace-nowrap text-xs tabular-nums">
                        {formatIDR(item.unitPrice)}
                      </Td>
                      <Td align="right" className="whitespace-nowrap text-xs tabular-nums">
                        {item.discount ? `-${formatIDR(item.discount)}` : "–"}
                      </Td>
                      <Td align="right" className="whitespace-nowrap text-xs tabular-nums">
                        {formatIDR(item.lineTotal)}
                      </Td>
                    </tr>
                    {(item.treatments ?? []).map((treatment, treatmentIndex) => (
                      <tr key={`${order.id}-${itemIndex}-t${treatmentIndex}`}>
                        <Td>
                          <span className="pl-3 text-[11px] text-muted">↳ {treatment.name}</span>
                        </Td>
                        <Td align="right" className="whitespace-nowrap text-[11px] text-muted tabular-nums">
                          {formatQty(treatment.quantity)}
                        </Td>
                        <Td align="right" className="text-[11px] text-muted">
                          –
                        </Td>
                        <Td align="right" className="whitespace-nowrap text-[11px] text-muted tabular-nums">
                          {formatIDR(treatment.price)}
                        </Td>
                        <Td align="right" className="text-[11px] text-muted">
                          –
                        </Td>
                        <Td align="right" className="whitespace-nowrap text-[11px] text-muted tabular-nums">
                          {formatIDR(treatment.total)}
                        </Td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </Fragment>
            ))}
              <tr><Td colSpan={5} className="font-semibold">Subtotal {group.name}</Td><Td align="right" className="font-semibold tabular-nums">{formatIDR(group.subtotal)}</Td></tr>
            </Fragment>)}
          </tbody>
        </Table>
      </TableWrap>
      <div className="flex flex-col items-end gap-1 border-t pt-3 text-sm">
        <div className="flex w-full max-w-xs items-center justify-between text-xs">
          <span className="text-muted">Subtotal</span>
          <span className="tabular-nums">{formatIDR(invoice.subtotal)}</span>
        </div>
        <div className="flex w-full max-w-xs items-center justify-between text-xs">
          <span className="text-muted">
            Diskon
            {invoice.discountType === "PERCENT" ? ` (${formatQty(invoice.discountValue)}%)` : ""}
          </span>
          <span className="tabular-nums">-{formatIDR(invoice.discount)}</span>
        </div>
        <div className="flex w-full max-w-xs items-center justify-between font-semibold">
          <span>Total tagihan</span>
          <span className="tabular-nums">{formatIDR(invoice.total)}</span>
        </div>
        <div className="flex w-full max-w-xs items-center justify-between text-xs">
          <span className="text-muted">Sudah dibayar</span>
          <span className="tabular-nums">{formatIDR(invoice.paidAmount)}</span>
        </div>
        <div className="flex w-full max-w-xs items-center justify-between font-semibold">
          <span>Sisa tagihan</span>
          <span className="tabular-nums">{formatIDR(dueAmount)}</span>
        </div>
      </div>

      {payments.length > 0 ? (
        <div className="mt-5 border-t pt-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Riwayat pembayaran</p>
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Kuitansi</Th>
                  <Th>Tanggal</Th>
                  <Th>Pesanan</Th>
                  <Th align="right">Nominal</Th>
                  <Th>Diterima oleh</Th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <Td>
                      <span className="text-xs">{payment.receiptNo}</span>
                    </Td>
                    <Td>
                      <span className="text-xs">{formatDate(payment.paidAt)}</span>
                    </Td>
                    <Td>
                      <span className="text-xs">{payment.orderNo ?? "Invoice"}</span>
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {formatIDR(payment.amount)}
                    </Td>
                    <Td>
                      <span className="text-xs text-muted">{payment.receivedByName}</span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        </div>
      ) : null}

      <footer className="mt-5 space-y-1 border-t pt-3 text-xs text-muted">
        {invoice.notes ? <p>Catatan: {invoice.notes}</p> : null}
        {business.paymentInfo ? <p>Pembayaran: {business.paymentInfo}</p> : null}
        {business.terms ? <p>{business.terms}</p> : null}
        {business.footer ? <p>{business.footer}</p> : null}
      </footer>
    </section>
  );
}
