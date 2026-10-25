import { cn } from "@/lib/utils";

/** Brand mark: the uploaded logo when available, otherwise a letter tile. */
export function BrandMark({
  className,
  label,
  logoUrl,
  name,
}: {
  className?: string;
  label?: string;
  logoUrl?: string | null;
  name?: string;
}) {
  const title = label ?? name ?? "Logo";

  if (logoUrl) {
    return (
      <span
        className={cn("flex items-center justify-center overflow-hidden rounded-xl", className)}
        style={{ backgroundColor: "rgb(var(--surface-muted))" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt={title} className="h-full w-full object-contain" />
      </span>
    );
  }

  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      className={cn("flex items-center justify-center rounded-xl font-bold", className)}
      style={{ backgroundColor: "rgb(var(--brand))", color: "rgb(var(--on-brand))" }}
    >
      {(name?.trim().charAt(0) || "B").toUpperCase()}
    </span>
  );
}