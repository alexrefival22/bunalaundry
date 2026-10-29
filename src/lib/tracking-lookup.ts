import { verifyTrackingToken } from "./signed-link";

export type TrackingLookup =
  | { ok: true; orderNo: string; viaToken: boolean }
  | { ok: false; error: "missing" | "invalid_token" | "conflict" };

function normalizeOrderNo(value: string | null | undefined): string | null {
  const orderNo = (value ?? "").trim().toUpperCase();
  return orderNo || null;
}

/**
 * Resolves the order number from a signed tracking token (`?t=…`) or the legacy
 * plain `?orderNo=…` parameter. A token is authoritative: an invalid token never
 * falls back to `orderNo`, and a token/orderNo mismatch is rejected.
 */
export function resolveTrackingLookup(params: {
  token?: string | null;
  orderNo?: string | null;
}): TrackingLookup {
  const token = (params.token ?? "").trim();
  const providedOrderNo = normalizeOrderNo(params.orderNo);

  if (token) {
    const orderNo = verifyTrackingToken(token);
    if (!orderNo) return { ok: false, error: "invalid_token" };
    if (providedOrderNo && providedOrderNo !== orderNo) return { ok: false, error: "conflict" };
    return { ok: true, orderNo, viaToken: true };
  }

  if (!providedOrderNo) return { ok: false, error: "missing" };
  return { ok: true, orderNo: providedOrderNo, viaToken: false };
}

export type QrisAccess =
  | { ok: true; orderNo: string; token: string }
  | { ok: false; error: "missing_token" | "invalid_token" | "conflict" };

/**
 * Financial QRIS data is a capability: it requires a valid per-order token.
 * Rate limiting is transport protection only and never substitutes for this.
 */
export function resolveQrisAccess(params: {
  token?: string | null;
  orderNo?: string | null;
}): QrisAccess {
  const token = (params.token ?? "").trim();
  if (!token) return { ok: false, error: "missing_token" };

  const lookup = resolveTrackingLookup({ token, orderNo: params.orderNo });
  if (!lookup.ok) {
    return { ok: false, error: lookup.error === "missing" ? "missing_token" : lookup.error };
  }
  return { ok: true, orderNo: lookup.orderNo, token };
}