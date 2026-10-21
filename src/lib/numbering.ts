import type { Prisma } from "@prisma/client";
import { wibDateKey } from "./format";

type Tx = Prisma.TransactionClient;

/** Atomic per-day sequence. Safe under concurrent requests. */
export async function nextSequence(tx: Tx, key: string): Promise<number> {
  const counter = await tx.counter.upsert({
    where: { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return counter.value;
}

export function dateStamp(date: Date = new Date()): string {
  return wibDateKey(date).replace(/-/g, "");
}

export type DocKind = "order" | "invoice" | "payment" | "intake" | "dispatch" | "partnerInvoice" | "customer" | "partner";

const FALLBACK_PREFIX: Record<DocKind, string> = {
  order: "BL-ORD",
  invoice: "BL-INV",
  payment: "BL-PAY",
  intake: "BL-IN",
  dispatch: "BL-OUT",
  partnerInvoice: "BL-PINV",
  customer: "CUS",
  partner: "PTR",
};

export type DocPrefixes = Partial<Record<DocKind, string>>;

/**
 * Builds a unique, human readable document number, e.g. BL-ORD-20261021-0001.
 * The sequence resets daily, the prefix is configurable in Settings.
 */
export async function nextDocNumber(
  tx: Tx,
  kind: DocKind,
  options: { date?: Date; prefixes?: DocPrefixes; pad?: number } = {},
): Promise<string> {
  const date = options.date ?? new Date();
  const stamp = dateStamp(date);
  const seq = await nextSequence(tx, `${kind}:${stamp}`);
  const prefix = options.prefixes?.[kind] ?? FALLBACK_PREFIX[kind];
  return `${prefix}-${stamp}-${String(seq).padStart(options.pad ?? 4, "0")}`;
}

/** Sequential code used for master data (CUS-0001, PTR-0001). */
export async function nextCode(tx: Tx, kind: "customer" | "partner", prefixes?: DocPrefixes): Promise<string> {
  const seq = await nextSequence(tx, `${kind}:code`);
  const prefix = prefixes?.[kind] ?? FALLBACK_PREFIX[kind];
  return `${prefix}-${String(seq).padStart(4, "0")}`;
}
