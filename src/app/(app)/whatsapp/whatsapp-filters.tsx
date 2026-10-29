"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";

export function WhatsappFilters({
  initialQuery,
  initialStatus,
  initialEvent,
  events,
}: {
  initialQuery: string;
  initialStatus: string;
  initialEvent: string;
  events: { value: string; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(initialQuery);
  const [status, setStatus] = useState(initialStatus);
  const [event, setEvent] = useState(initialEvent);

  function apply(nextQuery: string, nextStatus: string, nextEvent: string) {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = nextQuery.trim();
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    if (nextStatus) params.set("status", nextStatus);
    else params.delete("status");
    if (nextEvent) params.set("event", nextEvent);
    else params.delete("event");
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (q === initialQuery) return;
    const timer = setTimeout(() => apply(q, status, event), 350);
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
          onChange={(changeEvent) => setQ(changeEvent.target.value)}
          placeholder="Cari penerima, isi pesan, atau nomor pesanan"
          aria-label="Cari notifikasi"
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
              apply("", status, event);
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      <Select
        value={status}
        onChange={(changeEvent) => {
          setStatus(changeEvent.target.value);
          apply(q, changeEvent.target.value, event);
        }}
        aria-label="Filter status pengiriman"
        className="sm:w-40"
      >
        <option value="">Semua status</option>
        <option value="SENT">Terkirim</option>
        <option value="SIMULATED">Simulasi</option>
        <option value="FAILED">Gagal</option>
        <option value="PENDING">Menunggu</option><option value="QUEUED">Antrean gateway</option><option value="UNKNOWN">Belum pasti</option><option value="UNCERTAIN">Perlu verifikasi</option>
      </Select>
      <Select
        value={event}
        onChange={(changeEvent) => {
          setEvent(changeEvent.target.value);
          apply(q, status, changeEvent.target.value);
        }}
        aria-label="Filter kejadian"
        className="sm:w-48"
      >
        <option value="">Semua kejadian</option>
        {events.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
