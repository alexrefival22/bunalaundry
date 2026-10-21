"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
} from "@/lib/constants";

/** Pencarian + filter status pesanan/pembayaran (URL-driven). */
export function OrderFilters({
  initialQuery,
  initialStatus,
  initialPayment,
}: {
  initialQuery: string;
  initialStatus: string;
  initialPayment: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(initialQuery);
  const [status, setStatus] = useState(initialStatus);
  const [payment, setPayment] = useState(initialPayment);

  function apply(next: { q: string; status: string; payment: string }) {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = next.q.trim();
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    if (next.status) params.set("status", next.status);
    else params.delete("status");
    if (next.payment) params.set("payment", next.payment);
    else params.delete("payment");
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (q === initialQuery) return;
    const timer = setTimeout(() => apply({ q, status, payment }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, initialQuery]);

  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
      <div className="relative flex-1">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <Input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Cari nomor pesanan, pelanggan, atau telepon"
          aria-label="Cari pesanan"
          className="pl-9 pr-9"
          autoComplete="off"
        />
        {q ? (
          <button
            type="button"
            aria-label="Bersihkan pencarian"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:opacity-70"
            onClick={() => {
              setQ("");
              apply({ q: "", status, payment });
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <Select
        value={status}
        onChange={(event) => {
          setStatus(event.target.value);
          apply({ q, status: event.target.value, payment });
        }}
        aria-label="Filter status pesanan"
        className="lg:w-52"
      >
        <option value="">Semua status</option>
        <option value="active">Sedang berjalan</option>
        <option value="unpaid">Belum lunas</option>
        {ORDER_STATUSES.map((item) => (
          <option key={item} value={item}>
            {ORDER_STATUS_LABELS[item]}
          </option>
        ))}
      </Select>
      <Select
        value={payment}
        onChange={(event) => {
          setPayment(event.target.value);
          apply({ q, status, payment: event.target.value });
        }}
        aria-label="Filter status pembayaran"
        className="lg:w-48"
      >
        <option value="">Semua pembayaran</option>
        {PAYMENT_STATUSES.map((item) => (
          <option key={item} value={item}>
            {PAYMENT_STATUS_LABELS[item]}
          </option>
        ))}
      </Select>
    </div>
  );
}
