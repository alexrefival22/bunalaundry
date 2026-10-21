"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { addDaysToKey, wibDateKey, wibMonthKey, wibMonthRange } from "@/lib/format";

function previousMonthKey(): string {
  const [year, month] = wibMonthKey().split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function ReportFilters({ initialFrom, initialTo }: { initialFrom: string; initialTo: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);

  function apply(nextFrom: string, nextTo: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextFrom) params.set("from", nextFrom);
    else params.delete("from");
    if (nextTo) params.set("to", nextTo);
    else params.delete("to");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function preset(nextFrom: string, nextTo: string) {
    setFrom(nextFrom);
    setTo(nextTo);
    apply(nextFrom, nextTo);
  }

  const today = wibDateKey();
  const monthStart = `${wibMonthKey()}-01`;
  const lastMonthKey = previousMonthKey();
  const lastMonthStart = `${lastMonthKey}-01`;
  const lastMonthEnd = wibDateKey(new Date(wibMonthRange(lastMonthKey).end.getTime() - 1));

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Field label="Dari tanggal" htmlFor="report-from" className="sm:w-44">
          <Input
            id="report-from"
            type="date"
            value={from}
            max={to}
            onChange={(event) => {
              setFrom(event.target.value);
              if (event.target.value) apply(event.target.value, to);
            }}
          />
        </Field>
        <Field label="Sampai tanggal" htmlFor="report-to" className="sm:w-44">
          <Input
            id="report-to"
            type="date"
            value={to}
            min={from}
            onChange={(event) => {
              setTo(event.target.value);
              if (event.target.value) apply(from, event.target.value);
            }}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
          <Button size="sm" variant="secondary" onClick={() => preset(monthStart, today)}>
            <CalendarRange className="h-3.5 w-3.5" />
            Bulan ini
          </Button>
          <Button size="sm" variant="secondary" onClick={() => preset(addDaysToKey(today, -6), today)}>
            7 hari
          </Button>
          <Button size="sm" variant="secondary" onClick={() => preset(addDaysToKey(today, -29), today)}>
            30 hari
          </Button>
          <Button size="sm" variant="secondary" onClick={() => preset(lastMonthStart, lastMonthEnd)}>
            Bulan lalu
          </Button>
        </div>
      </div>
    </div>
  );
}
