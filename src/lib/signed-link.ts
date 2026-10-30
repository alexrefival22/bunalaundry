import { createHmac, timingSafeEqual } from "crypto";

/**
 * Signed, read-only links for invoice sharing with customers.
 * The signature uses SESSION_SECRET so links cannot be enumerated or forged,
 * and they expose a single invoice only (no login, no other data).
 */

const MIN_SECRET_LENGTH = 16;
const TRACKING_VERSION = "v1";
const MAX_TRACKING_ORDER_NO_LENGTH = 80;

function secret(): string {
  const value = process.env.SESSION_SECRET?.trim();
  if (!value || value.length < MIN_SECRET_LENGTH) {
    throw new Error("SESSION_SECRET belum dikonfigurasi (minimal 16 karakter).");
  }
  return value;
}

function optionalSecret(name: string): string | null {
  const value = process.env[name]?.trim();
  if (!value) return null;
  if (value.length < MIN_SECRET_LENGTH) {
    throw new Error(`${name} minimal ${MIN_SECRET_LENGTH} karakter.`);
  }
  return value;
}

function signature(key: string, payload: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

function sameSignature(actual: string, expected: string): boolean {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function signInvoiceToken(invoiceId: string): string {
  const payload = Buffer.from(invoiceId, "utf8").toString("base64url");
  return `${payload}.${signature(secret(), payload)}`;
}

export function verifyInvoiceToken(token: string): string | null {
  const [payload, sig] = (token ?? "").split(".");
  if (!payload || !sig) return null;
  if (!sameSignature(sig, signature(secret(), payload))) return null;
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

/**
 * Tracking tokens are versioned (`v1.<payload>.<signature>`) and signed with a
 * dedicated secret when configured. `TRACKING_TOKEN_SECRET_PREVIOUS` keeps old
 * links valid during a rotation; removing it revokes every old link.
 */
function trackingSecrets(): string[] {
  const dedicated = optionalSecret("TRACKING_TOKEN_SECRET");
  const current = dedicated ?? secret();
  const previous = optionalSecret("TRACKING_TOKEN_SECRET_PREVIOUS");
  return previous && previous !== current ? [current, previous] : [current];
}

function normalizeOrderNo(value: string): string | null {
  const orderNo = value.trim().toUpperCase();
  if (!orderNo || orderNo.length > MAX_TRACKING_ORDER_NO_LENGTH) return null;
  if (/[\s\x00-\x1f\x7f]/.test(orderNo)) return null;
  return orderNo;
}

function decodeTrackingPayload(payload: string): string | null {
  try {
    return normalizeOrderNo(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function v1Signature(key: string, payload: string): string {
  return signature(key, `track:${TRACKING_VERSION}:${payload}`);
}

function legacySignature(key: string, payload: string): string {
  return signature(key, `track:${payload}`);
}

export function signTrackingToken(orderNo: string): string {
  const normalized = normalizeOrderNo(orderNo);
  if (!normalized) throw new Error("Nomor pesanan tidak valid untuk tautan pelacakan.");
  const payload = Buffer.from(normalized, "utf8").toString("base64url");
  return `${TRACKING_VERSION}.${payload}.${v1Signature(trackingSecrets()[0], payload)}`;
}

/** Returns the order number bound to a tracking token, or null when invalid. */
export function verifyTrackingToken(token: string): string | null {
  const parts = (token ?? "").trim().split(".");
  if (parts.length === 3 && parts[0] === TRACKING_VERSION) {
    const payload = parts[1];
    const sig = parts[2];
    if (!payload || !sig) return null;
    for (const key of trackingSecrets()) {
      if (sameSignature(sig, v1Signature(key, payload))) return decodeTrackingPayload(payload);
    }
    return null;
  }
  if (parts.length === 2) {
    const payload = parts[0];
    const sig = parts[1];
    if (!payload || !sig) return null;
    for (const key of trackingSecrets()) {
      if (sameSignature(sig, legacySignature(key, payload))) return decodeTrackingPayload(payload);
    }
  }
  return null;
}

/** Tautan lacak publik (token bertanda tangan) — tidak dapat ditebak. */
export function publicTrackUrl(orderNo: string): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}/lacak?t=${encodeURIComponent(signTrackingToken(orderNo))}`;
}
