import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Empty state used by every list page (icon optional). */
export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 px-6 py-12 text-center", className)}>
      {icon ? (
        <span
          className="flex h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: "rgb(var(--surface-muted))", color: "rgb(var(--text-muted))" }}
        >
          {icon}
        </span>
      ) : null}
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {description ? <p className="mt-1 max-w-md text-xs text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4 w-full", className)} />;
}

export function CardSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="card p-5">
      <Skeleton className="mb-3 h-5 w-40" />
      <div className="space-y-2.5">
        {Array.from({ length: lines }).map((_, index) => (
          <Skeleton key={index} className={index === lines - 1 ? "w-2/3" : undefined} />
        ))}
      </div>
    </div>
  );
}