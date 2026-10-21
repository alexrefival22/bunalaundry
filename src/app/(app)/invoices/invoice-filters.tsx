"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";

/** Pencarian + filter bulan/status invoice (URL-driven). */
export function InvoiceFilters({
  initialQuery,
  initialMonth,
  initialStatus,
}: {
  initialQuery: string;
  initialMonth: string;
  initialStatus: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(initialQuery);
  const [month, setMonth] = useState(initialMonth);
  const [status, setStatus] = useState(initialStatus);

  function apply(next: { q: string; month: string; status: string }) {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = next.q.trim();
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    if (next.month) params.set("month", next.month);
    else params.delete("month");
    if (next.status) params.set("status", next.status);
    else params.delete("status");
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (q === initialQuery) return;
    const timer = setTimeout(() => apply({ q, month, status }), 350);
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
          placeholder="Cari nomor invoice, pesanan, atau pelanggan"
          aria-label="Cari invoice"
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
              apply({ q: "", month, status });
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <Input
        type="month"
        value={month}
        onChange={(event) => {
          setMonth(event.target.value);
          apply({ q, month: event.target.value, status });
        }}
        aria-label="Filter bulan terbit"
        className="sm:w-44"
      />
      <Select
        value={status}
        onChange={(event) => {
          setStatus(event.target.value);
          apply({ q, month, status: event.target.value });
        }}
        aria-label="Filter status pembayaran"
        className="sm:w-44"
      >
        <option value="">Semua status</option>
        <option value="UNPAID">Belum lunas</option>
        <option value="PAID">Lunas</option>
      </Select>
    </div>
  );
}
