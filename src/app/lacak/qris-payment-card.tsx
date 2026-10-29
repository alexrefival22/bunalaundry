"use client";

import { useState } from "react";
import { CheckCircle2, Download, MessageCircle, QrCode, Wallet } from "lucide-react";
import { formatIDR } from "@/lib/format";

export type QrisInfo = {
  orderNo: string;
  payable: boolean;
  reason: string | null;
  paymentStatus: string;
  total: number;
  paidAmount: number;
  outstanding: number;
  qrisImage: string | null;
  merchantName: string;
  instructions: string;
  whatsappHref: string | null;
};

/**
 * Customer QRIS payment card.
 * Amounts are rendered from the server payload only; this component never
 * computes or mutates payment state.
 */
export function QrisPaymentCard({ info }: { info: QrisInfo }) {
  const [open, setOpen] = useState(false);

  if (!info.payable) {
    if (info.outstanding <= 0) {
      return (
        <div className="card mt-4 p-5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5" style={{ color: "rgb(var(--success))" }} />
            <p className="text-sm font-semibold" style={{ color: "rgb(var(--success))" }}>
              Lunas
            </p>
          </div>
          <p className="mt-1 text-xs text-muted">
            Tagihan pesanan ini sudah dibayar penuh. Terima kasih.
          </p>
          <dl className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Total tagihan</dt>
              <dd className="mt-1 text-sm font-medium tabular-nums">{formatIDR(info.total)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Sudah dibayar</dt>
              <dd className="mt-1 text-sm font-medium tabular-nums">{formatIDR(info.paidAmount)}</dd>
            </div>
          </dl>
        </div>
      );
    }
    return null;
  }

  return (
    <div className="card mt-4 p-5 sm:p-6">
      <dl className="grid gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted">Total tagihan</dt>
          <dd className="mt-1 text-sm font-medium tabular-nums">{formatIDR(info.total)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Sudah dibayar</dt>
          <dd className="mt-1 text-sm font-medium tabular-nums">{formatIDR(info.paidAmount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Sisa tagihan</dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums">{formatIDR(info.outstanding)}</dd>
        </div>
      </dl>

      <div className="mt-4 flex items-start justify-between gap-3 border-t pt-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Sisa tagihan</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatIDR(info.outstanding)}</p>
          {info.paidAmount > 0 ? (
            <p className="mt-1 text-xs text-muted">
              Sudah dibayar {formatIDR(info.paidAmount)} dari {formatIDR(info.total)}
            </p>
          ) : null}
        </div>
        <Wallet className="h-6 w-6 shrink-0 text-muted" />
      </div>

      {!open ? (
        <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => setOpen(true)}>
          <QrCode className="h-4 w-4" />
          Bayar Sekarang
        </button>
      ) : (
        <div className="mt-5 border-t pt-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">QRIS</p>
            <span className="badge badge-info">{info.merchantName}</span>
          </div>

          {info.qrisImage ? (
            <div className="mt-3 overflow-hidden rounded-xl border bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={info.qrisImage}
                alt={`QRIS ${info.merchantName}`}
                className="mx-auto h-auto w-full max-w-xs object-contain"
              />
            </div>
          ) : (
            <p className="card-muted mt-3 px-4 py-3 text-sm text-muted">
              Gambar QRIS belum tersedia. Hubungi admin untuk menyelesaikan pembayaran.
            </p>
          )}

          <div className="mt-3 rounded-lg px-4 py-3 text-xs leading-relaxed" style={{ backgroundColor: "rgb(var(--warning-soft))", color: "rgb(var(--warning))" }}>
            <strong>Penting:</strong> QRIS ini bersifat statis. Nominal <strong>tidak otomatis terisi</strong> —
            masukkan sendiri sebesar <strong>{formatIDR(info.outstanding)}</strong>.
          </div>

          {info.instructions ? (
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted">{info.instructions}</p>
          ) : null}

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {info.qrisImage ? (
              <a href={info.qrisImage} download={`qris-${info.orderNo}.png`} className="btn btn-secondary">
                <Download className="h-4 w-4" />
                Simpan QRIS
              </a>
            ) : null}
            {info.whatsappHref ? (
              <a href={info.whatsappHref} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                <MessageCircle className="h-4 w-4" />
                Saya Sudah Bayar
              </a>
            ) : (
              <span className="btn btn-secondary cursor-not-allowed opacity-60" aria-disabled="true">
                <MessageCircle className="h-4 w-4" />
                WhatsApp admin belum diatur
              </span>
            )}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-muted">
            Setelah membuka WhatsApp, <strong>lampirkan screenshot bukti transfer</strong> secara manual. Pesanan
            akan ditandai <strong>Lunas</strong> setelah admin memverifikasi pembayaran — tombol ini tidak mengubah
            status secara otomatis.
          </p>
        </div>
      )}
    </div>
  );
}