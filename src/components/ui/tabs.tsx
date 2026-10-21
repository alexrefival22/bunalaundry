"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

export type TabItem = { value: string; label: string; count?: number };

/**
 * URL-driven tab bar. Each tab writes its value to a query param so the active
 * tab survives a reload and can be linked directly.
 */
export function TabNav({
  tabs,
  param,
  active,
  className,
}: {
  tabs: TabItem[];
  param: string;
  active: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const select = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set(param, value);
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div role="tablist" className={cn("mb-4 flex flex-wrap gap-1.5 border-b pb-2", className)}>
      {tabs.map((tab) => {
        const isActive = tab.value === active;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => select(tab.value)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              isActive ? "nav-item-active" : "nav-item",
            )}
          >
            {tab.label}
            {typeof tab.count === "number" ? <span className="ml-1.5 text-xs opacity-70">{tab.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}