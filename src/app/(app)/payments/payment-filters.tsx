"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";
import { PAYMENT_METHODS } from "@/lib/constants";

/** Pencarian + filter metode/jenis pembayaran (URL-driven). */
export function PaymentFilters({
  initialQuery,
  initialMethod,
  initialType,
}: {
  initialQuery: string;
  initialMethod: string;
  initialType: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(initialQuery);
  const [method, setMethod] = useState(initialMethod);
  const [type, setType] = useState(initialType);

  function apply(next: { q: string; method: string; type: string }) {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = next.q.trim();
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    if (next.method) params.set("method", next.method);
    else params.delete("method");
    if (next.type) params.set("type", next.type);
    else params.delete("type");
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (q === initialQuery) return;
    const timer = setTimeout(() => apply({ q, method, type }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, initialQuery]);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <Input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Cari nomor kuitansi, pesanan, atau pelanggan"
          aria-label="Cari pembayaran"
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
              apply({ q: "", method, type });
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <Select
        value={method}
        onChange={(event) => {
          setMethod(event.target.value);
          apply({ q, method: event.target.value, type });
        }}
        aria-label="Filter metode pembayaran"
        className="sm:w-44"
      >
        <option value="">Semua metode</option>
        {PAYMENT_METHODS.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>
      <Select
        value={type}
        onChange={(event) => {
          setType(event.target.value);
          apply({ q, method, type: event.target.value });
        }}
        aria-label="Filter jenis transaksi"
        className="sm:w-40"
      >
        <option value="">Semua jenis</option>
        <option value="PAYMENT">Pembayaran</option>
        <option value="REFUND">Refund</option>
      </Select>
    </div>
  );
}
