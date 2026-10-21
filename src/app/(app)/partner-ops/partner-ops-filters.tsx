"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";
import { INTAKE_STATUSES, intakeStatusLabel } from "@/lib/constants";
import type { PartnerOptionLite } from "./intake-form";

/** Filter bersama untuk tab intake / pengiriman / rekonsiliasi operasional partner. */
export function PartnerOpsFilters({
  initialQuery,
  initialPartnerId,
  initialStatus,
  initialMonth,
  partners,
  showStatus = false,
  showMonth = true,
}: {
  initialQuery: string;
  initialPartnerId: string;
  initialStatus: string;
  initialMonth: string;
  partners: PartnerOptionLite[];
  showStatus?: boolean;
  showMonth?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(initialQuery);
  const [partnerId, setPartnerId] = useState(initialPartnerId);
  const [status, setStatus] = useState(initialStatus);
  const [month, setMonth] = useState(initialMonth);

  function apply(next: { q: string; partnerId: string; status: string; month: string }) {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = next.q.trim();
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    if (next.partnerId) params.set("partnerId", next.partnerId);
    else params.delete("partnerId");
    if (next.status) params.set("status", next.status);
    else params.delete("status");
    if (next.month) params.set("month", next.month);
    else params.delete("month");
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (q === initialQuery) return;
    const timer = setTimeout(() => apply({ q, partnerId, status, month }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, initialQuery]);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="relative flex-1 sm:min-w-[200px]">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <Input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Cari nomor intake, item, atau partner"
          aria-label="Cari data operasional partner"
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
              apply({ q: "", partnerId, status, month });
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      <Select
        value={partnerId}
        onChange={(event) => {
          setPartnerId(event.target.value);
          apply({ q, partnerId: event.target.value, status, month });
        }}
        aria-label="Filter partner"
        className="sm:w-52"
      >
        <option value="">Semua partner</option>
        {partners.map((partner) => (
          <option key={partner.id} value={partner.id}>
            {partner.name}
          </option>
        ))}
      </Select>

      {showStatus ? (
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            apply({ q, partnerId, status: event.target.value, month });
          }}
          aria-label="Filter status intake"
          className="sm:w-52"
        >
          <option value="">Semua status</option>
          {INTAKE_STATUSES.map((value) => (
            <option key={value} value={value}>
              {intakeStatusLabel(value)}
            </option>
          ))}
        </Select>
      ) : null}

      {showMonth ? (
        <Input
          type="month"
          value={month}
          onChange={(event) => {
            setMonth(event.target.value);
            apply({ q, partnerId, status, month: event.target.value });
          }}
          aria-label="Filter bulan"
          className="sm:w-44"
        />
      ) : null}
    </div>
  );
}