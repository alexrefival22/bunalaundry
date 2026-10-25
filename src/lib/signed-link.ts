import { createHmac, timingSafeEqual } from "crypto";

/**
 * Signed, read-only links for invoice sharing with customers.
 * The signature uses SESSION_SECRET so links cannot be enumerated or forged,
 * and they expose a single invoice only (no login, no other data).
 */

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 16) {
    throw new Error("SESSION_SECRET belum dikonfigurasi (minimal 16 karakter).");
  }
  return value;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function signInvoiceToken(invoiceId: string): string {
  const payload = Buffer.from(invoiceId, "utf8").toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyInvoiceToken(token: string): string | null {
  const [payload, signature] = (token ?? "").split(".");
  if (!payload || !signature) return null;
  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return Buffer.from(payload, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

export function publicInvoiceUrl(invoiceId: string): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}/i/${signInvoiceToken(invoiceId)}`;
}

/** Tautan lacak publik yang langsung mengisi nomor pesanan di /lacak. */
export function publicTrackUrl(orderNo: string): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}/lacak?orderNo=${encodeURIComponent(orderNo)}`;
}
