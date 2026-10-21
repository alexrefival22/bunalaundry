"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui/field";

export function TargetFilters({ initialPeriodType }: { initialPeriodType: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function apply(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set("periodType", value);
    else params.delete("periodType");
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Select
        defaultValue={initialPeriodType}
        onChange={(event) => apply(event.target.value)}
        aria-label="Filter tipe periode"
        className="sm:w-52"
      >
        <option value="">Semua tipe periode</option>
        <option value="DAILY">Harian</option>
        <option value="MONTHLY">Bulanan</option>
        <option value="YEARLY">Tahunan</option>
      </Select>
    </div>
  );
}
