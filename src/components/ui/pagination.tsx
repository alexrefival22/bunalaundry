"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";
import { formatNumber } from "@/lib/format";

/**
 * URL-driven pagination (the `page` query param stays shareable/bookmarkable).
 */
export function Pagination({
  page,
  pageSize,
  total,
  param = "page",
  className,
}: {
  page: number;
  pageSize: number;
  total: number;
  param?: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const pageCount = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const current = Math.min(Math.max(1, page), pageCount);

  const goTo = (target: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (target <= 1) params.delete(param);
    else params.set(param, String(target));
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };

  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);

  const pages: number[] = [];
  const start = Math.max(1, Math.min(current - 2, pageCount - 4));
  for (let index = start; index < start + 5 && index <= pageCount; index += 1) pages.push(index);

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 pt-3 ${className ?? ""}`}>
      <p className="text-xs text-muted">
        Menampilkan {formatNumber(from)}-{formatNumber(to)} dari {formatNumber(total)} data
      </p>
      <div className="flex items-center gap-1.5">
        <Button variant="secondary" size="sm" onClick={() => goTo(current - 1)} disabled={current <= 1}>
          <ChevronLeft className="h-3.5 w-3.5" />
          Sebelumnya
        </Button>
        {pages.map((item) => (
          <Button
            key={item}
            size="sm"
            variant={item === current ? "primary" : "secondary"}
            onClick={() => goTo(item)}
            aria-current={item === current ? "page" : undefined}
          >
            {item}
          </Button>
        ))}
        <Button variant="secondary" size="sm" onClick={() => goTo(current + 1)} disabled={current >= pageCount}>
          Berikutnya
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}