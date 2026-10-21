import type { ReactNode } from "react";
import {
  INTAKE_STATUS_LABELS,
  INTAKE_STATUS_TONES,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  PARTNER_INVOICE_STATUS_LABELS,
  PARTNER_INVOICE_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
  type IntakeStatus,
  type OrderStatus,
  type PartnerInvoiceStatus,
  type PaymentStatus,
  type Tone,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

const TONES: Record<Tone, string> = {
  neutral: "badge-neutral",
  info: "badge-info",
  progress: "badge-progress",
  success: "badge-success",
  warning: "badge-warning",
  danger: "badge-danger",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return <span className={cn("badge", TONES[tone], className)}>{children}</span>;
}

export function OrderStatusBadge({ status, className }: { status: string; className?: string }) {
  const key = status as OrderStatus;
  return (
    <Badge tone={ORDER_STATUS_TONES[key] ?? "neutral"} className={className}>
      {ORDER_STATUS_LABELS[key] ?? status}
    </Badge>
  );
}

export function PaymentStatusBadge({ status, className }: { status: string; className?: string }) {
  const key = status as PaymentStatus;
  return (
    <Badge tone={PAYMENT_STATUS_TONES[key] ?? "neutral"} className={className}>
      {PAYMENT_STATUS_LABELS[key] ?? status}
    </Badge>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <Badge tone={active ? "success" : "neutral"}>{active ? "Aktif" : "Nonaktif"}</Badge>;
}

export function IntakeStatusBadge({ status, className }: { status: string; className?: string }) {
  const key = status as IntakeStatus;
  return (
    <Badge tone={INTAKE_STATUS_TONES[key] ?? "neutral"} className={className}>
      {INTAKE_STATUS_LABELS[key] ?? status}
    </Badge>
  );
}

export function PartnerInvoiceStatusBadge({ status, className }: { status: string; className?: string }) {
  const key = status as PartnerInvoiceStatus;
  return (
    <Badge tone={PARTNER_INVOICE_STATUS_TONES[key] ?? "neutral"} className={className}>
      {PARTNER_INVOICE_STATUS_LABELS[key] ?? status}
    </Badge>
  );
}