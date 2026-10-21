"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui/field";
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/lib/constants";

export function PortalOrderFilters({ initialStatus }: { initialStatus: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function apply(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set("status", value);
    else params.delete("status");
    params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <Select
      defaultValue={initialStatus}
      onChange={(event) => apply(event.target.value)}
      aria-label="Filter status pesanan"
      className="sm:w-56"
    >
      <option value="">Semua status</option>
      {ORDER_STATUSES.map((status) => (
        <option key={status} value={status}>
          {ORDER_STATUS_LABELS[status]}
        </option>
      ))}
    </Select>
  );
}
