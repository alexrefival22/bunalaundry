"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";

/** Pencarian + filter status treatment (URL-driven). */
export function TreatmentFilters({
  initialQuery,
  initialStatus,
}: {
  initialQuery: string;
  initialStatus: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(initialQuery);
  const [status, setStatus] = useState(initialStatus);

  function apply(nextQuery: string, nextStatus: string) {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = nextQuery.trim();
    if (trimmed) params.set("tq", trimmed);
    else params.delete("tq");
    if (nextStatus) params.set("tstatus", nextStatus);
    else params.delete("tstatus");
    params.delete("tpage");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (q === initialQuery) return;
    const timer = setTimeout(() => apply(q, status), 350);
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
          placeholder="Cari nama atau deskripsi treatment"
          aria-label="Cari treatment"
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
              apply("", status);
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
          apply(q, event.target.value);
        }}
        aria-label="Filter status treatment"
        className="sm:w-40"
      >
        <option value="">Semua status</option>
        <option value="active">Aktif</option>
        <option value="inactive">Nonaktif</option>
      </Select>
    </div>
  );
}
