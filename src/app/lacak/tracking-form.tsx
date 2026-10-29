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
import { formatDate, formatIDR, formatQty } from "@/lib/format";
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

type LookupError = "invalid_token" | "conflict" | null;

const badgeFor = (tone: Tone) => `badge badge-${tone}`;

function initialErrorMessage(error: LookupError): string | null {
  if (error === "invalid_token") {
    return "Tautan pelacakan tidak valid atau sudah kedaluwarsa. Silakan masukkan nomor pesanan.";
  }
  if (error === "conflict") {
    return "Tautan pelacakan tidak konsisten. Silakan masukkan nomor pesanan.";
  }
  return null;
}

function StatusCard({
  result,
  qris,
  paymentRestricted,
}: {
  result: TrackResult;
  qris: QrisInfo | null;
  paymentRestricted: boolean;
}) {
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

      {qris ? <QrisPaymentCard info={qris} /> : null}

      {!qris && paymentRestricted ? (
        <p className="mt-4 border-t pt-4 text-xs leading-relaxed text-muted">
          Rincian pembayaran dan QRIS hanya tersedia melalui tautan aman yang dikirim admin melalui
          WhatsApp atau nota pesanan.
        </p>
      ) : null}
    </div>
  );
}

export function TrackingForm({
  initialOrderNo,
  initialToken,
  lookupError = null,
}: {
  initialOrderNo?: string;
  initialToken?: string | null;
  lookupError?: LookupError;
}) {
  const [orderNo, setOrderNo] = useState(initialOrderNo?.trim() ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialErrorMessage(lookupError));
  const [result, setResult] = useState<TrackResult | null>(null);
  const [qris, setQris] = useState<QrisInfo | null>(null);
  const [paymentRestricted, setPaymentRestricted] = useState(false);
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [tokenOrderNo, setTokenOrderNo] = useState<string | null>(null);

  const lookup = useCallback(async (value: string, token: string | null) => {
    const trimmed = value.trim();
    if (!trimmed && !token) {
      setError("Masukkan nomor pesanan terlebih dahulu.");
      setResult(null);
      setQris(null);
      setPaymentRestricted(false);
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    setQris(null);
    setPaymentRestricted(false);
    try {
      const response = await fetch(
        token ? "/api/track" : `/api/track?orderNo=${encodeURIComponent(trimmed)}`,
        token ? { headers: { "x-tracking-token": token } } : undefined,
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error?.message ?? "Terjadi kesalahan. Silakan coba lagi.");
        return;
      }
      const nextResult = (payload?.data as TrackResult | null) ?? null;
      setResult(nextResult);
      setPaymentRestricted(!token);

      if (!token) return;
      if (nextResult?.orderNo) setTokenOrderNo(nextResult.orderNo.toUpperCase());

      try {
        const qrisResponse = await fetch("/api/qris/info", {
          headers: { "x-tracking-token": token },
        });
        if (qrisResponse.ok) {
          const qrisPayload = await qrisResponse.json().catch(() => null);
          setQris((qrisPayload?.data as QrisInfo | undefined) ?? null);
        }
      } catch {
        /* payment info unavailable — tracking still works */
      }
    } catch {
      setError("Tidak dapat terhubung. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const token = initialToken?.trim() ?? "";
    const initial = initialOrderNo?.trim() ?? "";
    if (token) {
      setActiveToken(token);
      if (initial) {
        setOrderNo(initial);
        setTokenOrderNo(initial.toUpperCase());
      }
      void lookup(initial, token);
      return;
    }
    if (initial) {
      setOrderNo(initial);
      void lookup(initial, null);
    }
  }, [initialOrderNo, initialToken, lookup]);

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = orderNo.trim();
    const useToken = Boolean(
      activeToken && tokenOrderNo && trimmed.toUpperCase() === tokenOrderNo,
    );
    void lookup(trimmed, useToken ? activeToken : null);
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

      {result ? <StatusCard result={result} qris={qris} paymentRestricted={paymentRestricted} /> : null}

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