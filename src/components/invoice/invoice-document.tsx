import type { InvoiceSnapshot } from "@/lib/invoices";
import { PAYMENT_STATUS_LABELS, paymentMethodLabel, type PaymentStatus } from "@/lib/constants";
import { formatDate, formatDateTime, formatIDR, formatQty } from "@/lib/format";
import { publicTrackUrl } from "@/lib/signed-link";

export type InvoiceLive = { paid: number; due: number; paymentStatus: string };

const TONE_CLASS: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  PARTIAL: "bg-amber-50 text-amber-700 ring-amber-200",
  UNPAID: "bg-rose-50 text-rose-700 ring-rose-200",
  REFUNDED: "bg-slate-100 text-slate-600 ring-slate-200",
};

/**
 * Dokumen invoice/nota. Sengaja memakai warna terang tetap (bukan token tema)
 * supaya hasil cetak selalu sama, termasuk saat aplikasi dalam mode gelap.
 */
export function InvoiceDocument({ snapshot, live }: { snapshot: InvoiceSnapshot; live: InvoiceLive }) {
  const { business, customer, order, items, totals } = snapshot;
  const accent = business.accentColor || "#1d68d8";
  const grossSubtotal = totals.subtotal + totals.itemDiscount;
  let trackingUrl = "";
  try {
    trackingUrl = publicTrackUrl(order.orderNo);
  } catch {
    trackingUrl = "";
  }
  const statusLabel = PAYMENT_STATUS_LABELS[live.paymentStatus as PaymentStatus] ?? live.paymentStatus;
  const statusClass = TONE_CLASS[live.paymentStatus] ?? TONE_CLASS.UNPAID;
  const hasPayments = snapshot.payments.length > 0;

  return (
    <article className="invoice-sheet mx-auto w-full max-w-[210mm] overflow-hidden rounded-2xl bg-white text-slate-900 shadow-soft ring-1 ring-slate-200">
      <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />

      <div className="p-6 sm:p-10">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              {business.showLogo && business.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={business.logoUrl} alt={business.name} className="h-12 w-12 rounded-lg object-contain" />
              ) : (
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-xl text-lg font-bold text-white"
                  style={{ backgroundColor: accent }}
                  aria-hidden="true"
                >
                  {business.name.trim().charAt(0).toUpperCase() || "B"}
                </span>
              )}
              <p className="text-lg font-bold leading-tight">{business.name}</p>
            </div>
            {business.tagline ? <p className="text-xs text-slate-500">{business.tagline}</p> : null}
            <div className="mt-1.5 space-y-0.5 text-xs text-slate-600">
              {business.address ? <p className="max-w-[18rem] whitespace-pre-line">{business.address}</p> : null}
              {business.phone || business.whatsapp ? (
                <p>
                  {[business.phone, business.whatsapp ? `WA ${business.whatsapp}` : ""].filter(Boolean).join(" · ")}
                </p>
              ) : null}
              {business.email ? <p>{business.email}</p> : null}
            </div>
          </div>

          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em]" style={{ color: accent }}>
              Invoice
            </p>
            <p className="font-mono text-sm font-semibold">{snapshot.invoiceNo}</p>
            <p className="mt-1.5 text-[11px] uppercase tracking-wide text-slate-400">Tanggal terbit</p>
            <p className="text-xs font-medium">{formatDate(snapshot.issuedAt)}</p>
            <span
              className={`mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${statusClass}`}
            >
              {statusLabel}
            </span>
          </div>
        </header>

        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          <section className="rounded-xl bg-slate-50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Ditagihkan kepada</p>
            <p className="mt-1 text-sm font-semibold">{customer.name}</p>
            <div className="mt-0.5 space-y-0.5 text-xs text-slate-600">
              {customer.code ? <p className="font-mono text-[11px] text-slate-400">{customer.code}</p> : null}
              {customer.phone ? <p>{customer.phone}</p> : null}
              {customer.email ? <p>{customer.email}</p> : null}
              {customer.address ? <p className="whitespace-pre-line">{customer.address}</p> : null}
              {customer.partnerName ? <p className="text-slate-500">Partner: {customer.partnerName}</p> : null}
            </div>
          </section>

          <section className="rounded-xl bg-slate-50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Detail pesanan</p>
            <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              <dt className="text-slate-500">No. pesanan</dt>
              <dd className="font-mono font-medium">{order.orderNo}</dd>
              <dt className="text-slate-500">Jenis</dt>
              <dd>{order.type === "PARTNER" ? "Partner / korporat" : "Retail"}</dd>
              <dt className="text-slate-500">Diterima</dt>
              <dd>{formatDateTime(order.receivedAt)}</dd>
              <dt className="text-slate-500">Estimasi</dt>
              <dd>{order.estimatedDoneAt ? formatDateTime(order.estimatedDoneAt) : "-"}</dd>
              <dt className="text-slate-500">Kasir</dt>
              <dd>{order.cashier}</dd>
            </dl>
          </section>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-500">
                <th className="border-b border-slate-200 py-2 pr-2 text-left font-semibold">Layanan</th>
                <th className="border-b border-slate-200 px-2 py-2 text-right font-semibold">Qty</th>
                <th className="border-b border-slate-200 px-2 py-2 text-right font-semibold">Harga</th>
                <th className="border-b border-slate-200 px-2 py-2 text-right font-semibold">Diskon</th>
                <th className="border-b border-slate-200 py-2 pl-2 text-right font-semibold">Jumlah</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-xs text-slate-400">
                    Tidak ada item pada pesanan ini.
                  </td>
                </tr>
              ) : (
                items.map((item, index) => (
                  <tr key={`${item.name}-${index}`} className="align-top">
                    <td className="border-b border-slate-100 py-2.5 pr-2">
                      <p className="font-medium">{item.name}</p>
                      {item.note ? <p className="text-xs text-slate-500">{item.note}</p> : null}
                      {item.treatments.length > 0 ? (
                        <ul className="mt-0.5 space-y-0.5 text-xs text-slate-500">
                          {item.treatments.map((treatment, treatmentIndex) => (
                            <li key={`${treatment.name}-${treatmentIndex}`}>
                              + {treatment.name}
                              {treatment.quantity > 1 ? ` ×${formatQty(treatment.quantity)}` : ""} ·{" "}
                              {formatIDR(treatment.total)}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </td>
                    <td className="border-b border-slate-100 px-2 py-2.5 text-right tabular-nums">
                      {formatQty(item.quantity)} {item.unit}
                    </td>
                    <td className="border-b border-slate-100 px-2 py-2.5 text-right tabular-nums">
                      {formatIDR(item.unitPrice)}
                    </td>
                    <td className="border-b border-slate-100 px-2 py-2.5 text-right tabular-nums text-slate-500">
                      {item.discount > 0 ? `−${formatIDR(item.discount)}` : "—"}
                    </td>
                    <td className="border-b border-slate-100 py-2.5 pl-2 text-right font-medium tabular-nums">
                      {formatIDR(item.lineTotal)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-sm space-y-2 text-xs text-slate-600">
            {order.notes ? (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Catatan pesanan</p>
                <p className="whitespace-pre-line">{order.notes}</p>
              </div>
            ) : null}
            {business.paymentInfo ? (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Pembayaran</p>
                <p className="whitespace-pre-line">{business.paymentInfo}</p>
              </div>
            ) : null}
            {business.terms ? (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Ketentuan</p>
                <p className="whitespace-pre-line">{business.terms}</p>
              </div>
            ) : null}
          </div>

          <div className="w-full shrink-0 space-y-1.5 text-sm sm:w-80">
            <Row label="Subtotal" value={formatIDR(grossSubtotal)} />
            {totals.itemDiscount > 0 ? (
              <Row label="Diskon item" value={`−${formatIDR(totals.itemDiscount)}`} muted />
            ) : null}
            {totals.discountAmount > 0 ? (
              <Row
                label={`Diskon pesanan${totals.discountType === "PERCENT" ? ` (${totals.discountValue}%)` : ""}`}
                value={`−${formatIDR(totals.discountAmount)}`}
                muted
              />
            ) : null}
            {totals.pickupFee > 0 ? <Row label="Biaya antar-jemput" value={formatIDR(totals.pickupFee)} muted /> : null}
            {totals.deliveryFee > 0 ? (
              <Row label="Biaya pengantaran" value={formatIDR(totals.deliveryFee)} muted />
            ) : null}
            {totals.additionalFee > 0 ? (
              <Row label="Biaya tambahan" value={formatIDR(totals.additionalFee)} muted />
            ) : null}
            {totals.taxAmount > 0 ? (
              <Row label={`Pajak (${totals.taxRate}%)`} value={formatIDR(totals.taxAmount)} muted />
            ) : null}
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-2 text-base font-bold">
              <span>Total</span>
              <span className="tabular-nums">{formatIDR(totals.total)}</span>
            </div>
            <Row label="Dibayar" value={formatIDR(live.paid)} muted />
            <div
              className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm font-semibold"
              style={{
                backgroundColor: live.due > 0 ? "#fef2f2" : "#ecfdf5",
                color: live.due > 0 ? "#b91c1c" : "#047857",
              }}
            >
              <span>{live.due > 0 ? "Sisa tagihan" : "Lunas"}</span>
              <span className="tabular-nums">{formatIDR(live.due)}</span>
            </div>
          </div>
        </div>

        {hasPayments ? (
          <section className="mt-6">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Riwayat pembayaran</p>
            <table className="mt-1.5 w-full border-collapse text-xs">
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="border-b border-slate-200 py-1.5 pr-2 text-left font-semibold">Kuitansi</th>
                  <th className="border-b border-slate-200 px-2 py-1.5 text-left font-semibold">Tanggal</th>
                  <th className="border-b border-slate-200 px-2 py-1.5 text-left font-semibold">Metode</th>
                  <th className="border-b border-slate-200 py-1.5 pl-2 text-right font-semibold">Nominal</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.payments.map((payment) => (
                  <tr key={payment.receiptNo}>
                    <td className="border-b border-slate-100 py-1.5 pr-2 font-mono">{payment.receiptNo}</td>
                    <td className="border-b border-slate-100 px-2 py-1.5">{formatDateTime(payment.paidAt)}</td>
                    <td className="border-b border-slate-100 px-2 py-1.5">
                      {paymentMethodLabel(payment.method)}
                      {payment.reference ? <span className="text-slate-400"> · {payment.reference}</span> : null}
                    </td>
                    <td className="border-b border-slate-100 py-1.5 pl-2 text-right tabular-nums">
                      {payment.type === "REFUND" ? "−" : ""}
                      {formatIDR(payment.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        <footer className="mt-8 border-t border-slate-200 pt-3 text-center text-[11px] text-slate-500">
          {business.footer ? <p>{business.footer}</p> : null}
          {trackingUrl ? (
            <p className="mt-1 break-all">
              Lacak status pesanan:{" "}
              <a href={trackingUrl} className="underline">
                {trackingUrl}
              </a>
            </p>
          ) : null}
          <p className="mt-0.5">
            {business.name} · {snapshot.invoiceNo}
          </p>
        </footer>
      </div>
    </article>
  );
}

function Row({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={muted ? "text-slate-500" : ""}>{label}</span>
      <span className={`tabular-nums ${muted ? "text-slate-600" : "font-medium"}`}>{value}</span>
    </div>
  );
}
