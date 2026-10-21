"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";

/** Pencarian + filter kategori/status, disimpan di URL agar bisa dibagikan. */
export function ServiceFilters({
  initialQuery,
  initialCategory,
  initialStatus,
  categories,
}: {
  initialQuery: string;
  initialCategory: string;
  initialStatus: string;
  categories: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [status, setStatus] = useState(initialStatus);

  function apply(next: { q: string; category: string; status: string }) {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = next.q.trim();
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    if (next.category) params.set("category", next.category);
    else params.delete("category");
    if (next.status) params.set("status", next.status);
    else params.delete("status");
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (q === initialQuery) return;
    const timer = setTimeout(() => apply({ q, category, status }), 350);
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
          placeholder="Cari nama, kode, atau deskripsi layanan"
          aria-label="Cari layanan"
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
              apply({ q: "", category, status });
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <Select
        value={category}
        onChange={(event) => {
          setCategory(event.target.value);
          apply({ q, category: event.target.value, status });
        }}
        aria-label="Filter kategori layanan"
        className="sm:w-44"
      >
        <option value="">Semua kategori</option>
        {categories.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </Select>
      <Select
        value={status}
        onChange={(event) => {
          setStatus(event.target.value);
          apply({ q, category, status: event.target.value });
        }}
        aria-label="Filter status layanan"
        className="sm:w-40"
      >
        <option value="">Semua status</option>
        <option value="active">Aktif</option>
        <option value="inactive">Nonaktif</option>
      </Select>
    </div>
  );
}
