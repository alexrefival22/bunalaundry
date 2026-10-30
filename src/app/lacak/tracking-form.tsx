"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, PackageSearch } from "lucide-react";
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
  type OrderStatus,
  type PaymentStatus,
  type Tone,
} from "@/lib/constants";
import { formatDate, formatQty } from "@/lib/format";
import { QrisPaymentCard, type QrisInfo } from "./qris-payment-card";

type TrackItem = { name: string; quantity: number; unit: string };

type TrackResult = {
  orderNo: string;
  status: string;
  receivedAt: string;
  estimatedDoneAt: string | null;
  completedAt: string | null;
  paymentStatus: string;
  customerName: string | null;
  items: TrackItem[];
};

const badgeFor = (tone: Tone) => `badge badge-${tone}`;

function StatusCard({ result }: { result: TrackResult }) {
  const status = result.status as OrderStatus;
  const paymentStatus = result.paymentStatus as PaymentStatus;
  const rows: { label: string; value: string }[] = [
    { label: "Diterima", value: formatDate(result.receivedAt) },
    { label: "Estimasi selesai", value: result.estimatedDoneAt ? formatDate(result.estimatedDoneAt) : "-" },
    ...(result.completedAt ? [{ label: "Selesai", value: formatDate(result.completedAt) }] : []),
  ];

  return (
    <div className="card mt-6 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Nomor pesanan</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{result.orderNo}</p>
        </div>
        <span className={badgeFor(ORDER_STATUS_TONES[status])}>{ORDER_STATUS_LABELS[status] ?? status}</span>
      </div>

      {result.customerName ? (
        <p className="mt-4 text-sm text-muted">
          Atas nama <span className="font-medium" style={{ color: "rgb(var(--text))" }}>{result.customerName}</span>
        </p>
      ) : null}

      <dl className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-3">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="text-xs text-muted">{row.label}</dt>
            <dd className="mt-1 text-sm font-medium">{row.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 border-t pt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Rincian layanan</p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {result.items.map((item, index) => (
            <li key={`${item.name}-${index}`} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words">{item.name}</span>
              <span className="shrink-0 whitespace-nowrap text-muted">
                {formatQty(item.quantity)} {item.unit}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-4 flex items-center justify-between border-t pt-4 text-sm">
        <span className="text-muted">Status pembayaran</span>
        <span className={badgeFor(PAYMENT_STATUS_TONES[paymentStatus])}>
          {PAYMENT_STATUS_LABELS[paymentStatus] ?? paymentStatus}
        </span>
      </div>
    </div>
  );
}

export function TrackingForm({
  initialOrderNo,
  tokenInvalid = false,
  token,
}: {
  initialOrderNo?: string;
  tokenInvalid?: boolean;
  token?: string;
}) {
  const [orderNo, setOrderNo] = useState(initialOrderNo?.trim() ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    tokenInvalid ? "Tautan pelacakan tidak valid atau sudah tidak berlaku. Silakan masukkan nomor pesanan secara manual." : null,
  );
  const [result, setResult] = useState<TrackResult | null>(null);
  const [qrisInfo, setQrisInfo] = useState<QrisInfo | null>(null);

  const lookup = useCallback(async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setError("Masukkan nomor pesanan terlebih dahulu.");
      setResult(null);
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`/api/track?orderNo=${encodeURIComponent(trimmed)}`);
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error?.message ?? "Terjadi kesalahan. Silakan coba lagi.");
        return;
      }
      setResult(payload?.data ?? null);
      // QRIS payment info is token-gated: only fetched when the user arrived
      // via a signed tracking link (?t=...). Plain orderNo lookups never get
      // financial data (anti-enumeration rule of /api/qris/info).
      setQrisInfo(null);
      if (token && response.ok) {
        try {
          const qrisResponse = await fetch("/api/qris/info?orderNo=" + encodeURIComponent(trimmed), {
            headers: { "x-tracking-token": token },
          });
          if (qrisResponse.ok) {
            const qrisPayload = await qrisResponse.json().catch(() => null);
            setQrisInfo(qrisPayload?.data ?? null);
          }
        } catch {
          // QRIS panel is supplementary; never block the status result on it.
        }
      }
    } catch {
      setError("Tidak dapat terhubung. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const initial = initialOrderNo?.trim();
    if (initial) {
      setOrderNo(initial);
      void lookup(initial);
    }
  }, [initialOrderNo, lookup]);

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    void lookup(orderNo);
  }

  return (
    <div className="mx-auto w-full max-w-xl">
      <form onSubmit={onSubmit} className="card p-5 sm:p-6" noValidate>
        <label htmlFor="track-order-no" className="label">
          Nomor pesanan
        </label>
        <div className="flex gap-2">
          <input
            id="track-order-no"
            name="orderNo"
            type="text"
            value={orderNo}
            onChange={(event) => setOrderNo(event.target.value)}
            placeholder="Contoh: BL-ORD-20261021-0001"
            autoComplete="off"
            className="input"
            disabled={loading}
          />
          <button type="submit" className="btn btn-primary shrink-0" disabled={loading}>
            {loading ? "Mencari…" : "Lacak"}
            {!loading ? <ArrowRight className="h-4 w-4" /> : null}
          </button>
        </div>
        <p className="hint">Gunakan nomor yang tertera pada nota atau konfirmasi pesanan Anda.</p>
      </form>

      {error ? (
        <div className="card-muted mt-4 px-5 py-4 text-sm" style={{ color: "rgb(var(--danger))" }}>
          {error}
        </div>
      ) : null}

      {result ? <StatusCard result={result} /> : null}
      {result && qrisInfo ? <QrisPaymentCard info={qrisInfo} /> : null}

      {!result && !error ? (
        <div className="card-muted mt-6 flex flex-col items-center px-6 py-10 text-center">
          <PackageSearch className="h-8 w-8 text-muted" />
          <p className="mt-3 text-sm font-medium">Belum ada pesanan yang dicari</p>
          <p className="mt-1 max-w-sm text-xs text-muted">
            Masukkan nomor pesanan untuk melihat status cucian, estimasi selesai, dan status pembayaran.
          </p>
        </div>
      ) : null}
    </div>
  );
}