"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";

export function AuditFilters({
  initialQuery,
  initialEntity,
  entities,
}: {
  initialQuery: string;
  initialEntity: string;
  entities: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(initialQuery);
  const [entity, setEntity] = useState(initialEntity);

  function apply(nextQuery: string, nextEntity: string) {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = nextQuery.trim();
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    if (nextEntity) params.set("entity", nextEntity);
    else params.delete("entity");
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (q === initialQuery) return;
    const timer = setTimeout(() => apply(q, entity), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, initialQuery]);

  const options = Array.from(new Set([entity, ...entities].filter(Boolean)));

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
          placeholder="Cari aktor, aksi, entitas, atau ID"
          aria-label="Cari audit log"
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
              apply("", entity);
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <Select
        value={entity}
        onChange={(event) => {
          setEntity(event.target.value);
          apply(q, event.target.value);
        }}
        aria-label="Filter entitas"
        className="sm:w-48"
      >
        <option value="">Semua entitas</option>
        {options.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </Select>
    </div>
  );
}
