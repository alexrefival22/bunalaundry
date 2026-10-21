import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** KPI tile used on the dashboard and report pages. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "brand",
  trend,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: "brand" | "success" | "warning" | "danger" | "neutral";
  trend?: { value: number; label?: string };
  className?: string;
}) {
  const toneVar = tone === "brand" ? "--brand" : `--${tone}`;
  return (
    <div className={cn("card p-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        {icon ? (
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: `rgb(var(${toneVar}-soft))`, color: `rgb(var(${toneVar}))` }}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
        {hint ? <span>{hint}</span> : null}
        {trend ? (
          <span style={{ color: trend.value >= 0 ? "rgb(var(--success))" : "rgb(var(--danger))" }}>
            {trend.value >= 0 ? "▲" : "▼"} {Math.abs(trend.value)}%{trend.label ? ` ${trend.label}` : ""}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-4", className)}>{children}</div>;
}