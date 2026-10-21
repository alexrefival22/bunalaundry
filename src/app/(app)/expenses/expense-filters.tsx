"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";

export function ExpenseFilters({
  initialQuery,
  initialCategory,
  initialMonth,
  categories,
}: {
  initialQuery: string;
  initialCategory: string;
  initialMonth: string;
  categories: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [month, setMonth] = useState(initialMonth);

  function apply(nextQuery: string, nextCategory: string, nextMonth: string) {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = nextQuery.trim();
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    if (nextCategory) params.set("category", nextCategory);
    else params.delete("category");
    if (nextMonth) params.set("month", nextMonth);
    else params.delete("month");
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (q === initialQuery) return;
    const timer = setTimeout(() => apply(q, category, month), 350);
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
          placeholder="Cari keterangan atau catatan"
          aria-label="Cari pengeluaran"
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
              apply("", category, month);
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
          apply(q, event.target.value, month);
        }}
        aria-label="Filter kategori"
        className="sm:w-48"
      >
        <option value="">Semua kategori</option>
        {categories.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </Select>
      <Input
        type="month"
        value={month}
        onChange={(event) => {
          setMonth(event.target.value);
          apply(q, category, event.target.value);
        }}
        aria-label="Filter bulan"
        className="sm:w-44"
      />
    </div>
  );
}
