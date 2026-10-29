import { createHmac } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  publicTrackUrl,
  signInvoiceToken,
  signTrackingToken,
  verifyTrackingToken,
} from "@/lib/signed-link";
import { resolveQrisAccess, resolveTrackingLookup } from "@/lib/tracking-lookup";

const SESSION_SECRET = "unit-test-secret-value-0123456789";
const ORDER_A = "BL-ORD-20261024-0004";
const ORDER_B = "BL-ORD-20261024-0005";

function legacyToken(orderNo: string, key: string): string {
  const payload = Buffer.from(orderNo, "utf8").toString("base64url");
  const sig = createHmac("sha256", key).update(`track:${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SESSION_SECRET);
  vi.stubEnv("TRACKING_TOKEN_SECRET", "");
  vi.stubEnv("TRACKING_TOKEN_SECRET_PREVIOUS", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("signTrackingToken / verifyTrackingToken", () => {
  it("round-trips an order number with a versioned token", () => {
    const token = signTrackingToken(ORDER_A);
    expect(token.startsWith("v1.")).toBe(true);
    expect(verifyTrackingToken(token)).toBe(ORDER_A);
  });

  it("normalises case so links are stable", () => {
    const token = signTrackingToken(" bl-ord-20261024-0004 ");
    expect(verifyTrackingToken(token)).toBe(ORDER_A);
  });

  it("rejects a tampered payload", () => {
    const token = signTrackingToken(ORDER_A);
    const [, , signature] = token.split(".");
    const forgedPayload = Buffer.from(ORDER_B, "utf8").toString("base64url");
    expect(verifyTrackingToken(`v1.${forgedPayload}.${signature}`)).toBeNull();
  });

  it("rejects a token signed with another secret", () => {
    const token = signTrackingToken(ORDER_A);
    vi.stubEnv("SESSION_SECRET", "a-totally-different-secret-value");
    expect(verifyTrackingToken(token)).toBeNull();
  });

  it("rejects malformed input and unknown token versions", () => {
    expect(verifyTrackingToken("")).toBeNull();
    expect(verifyTrackingToken("abc")).toBeNull();
    expect(verifyTrackingToken(".onlysig")).toBeNull();
    expect(verifyTrackingToken("v2.payload.signature")).toBeNull();
    expect(verifyTrackingToken(`v1.${Buffer.from(ORDER_A).toString("base64url")}`)).toBeNull();
  });

  it("still accepts legacy unversioned tokens issued before the upgrade", () => {
    expect(verifyTrackingToken(legacyToken(ORDER_A, SESSION_SECRET))).toBe(ORDER_A);
  });

  it("does not accept an invoice token as a tracking token", () => {
    const invoiceToken = signInvoiceToken("invoice-123");
    expect(verifyTrackingToken(invoiceToken)).toBeNull();
  });

  it("refuses to sign an empty or whitespace-bearing order number", () => {
    expect(() => signTrackingToken(" ")).toThrow();
    expect(() => signTrackingToken("BL ORD 1")).toThrow();
    expect(() => signTrackingToken("X".repeat(81))).toThrow();
  });
});

describe("publicTrackUrl", () => {
  it("builds a tokenized tracking URL without exposing orderNo", () => {
    vi.stubEnv("APP_URL", "https://staging.example");
    const url = new URL(publicTrackUrl(ORDER_A));
    expect(url.origin).toBe("https://staging.example");
    expect(url.pathname).toBe("/lacak");
    expect(url.searchParams.get("orderNo")).toBeNull();
    expect(verifyTrackingToken(url.searchParams.get("t") ?? "")).toBe(ORDER_A);
  });
});

describe("tracking token rotation", () => {
  it("keeps old links valid while the previous secret is configured", () => {
    vi.stubEnv("TRACKING_TOKEN_SECRET", "first-tracking-secret-0123456789");
    const oldToken = signTrackingToken(ORDER_A);

    vi.stubEnv("TRACKING_TOKEN_SECRET", "second-tracking-secret-012345678");
    vi.stubEnv("TRACKING_TOKEN_SECRET_PREVIOUS", "first-tracking-secret-0123456789");

    expect(verifyTrackingToken(oldToken)).toBe(ORDER_A);
    expect(verifyTrackingToken(signTrackingToken(ORDER_B))).toBe(ORDER_B);
  });

  it("revokes old links once the previous secret is removed", () => {
    vi.stubEnv("TRACKING_TOKEN_SECRET", "first-tracking-secret-0123456789");
    const oldToken = signTrackingToken(ORDER_A);

    vi.stubEnv("TRACKING_TOKEN_SECRET", "second-tracking-secret-012345678");
    vi.stubEnv("TRACKING_TOKEN_SECRET_PREVIOUS", "");

    expect(verifyTrackingToken(oldToken)).toBeNull();
  });

  it("uses the dedicated tracking secret independently of SESSION_SECRET", () => {
    vi.stubEnv("TRACKING_TOKEN_SECRET", "dedicated-tracking-secret-0123456789");
    const token = signTrackingToken(ORDER_A);

    vi.stubEnv("SESSION_SECRET", "rotated-session-secret-0123456789");
    expect(verifyTrackingToken(token)).toBe(ORDER_A);
  });

  it("rejects a configured secret that is too short", () => {
    vi.stubEnv("TRACKING_TOKEN_SECRET", "short");
    expect(() => signTrackingToken(ORDER_A)).toThrow(/minimal 16/);
  });
});

describe("resolveTrackingLookup", () => {
  it("prefers the signed token", () => {
    const token = signTrackingToken(ORDER_A);
    expect(resolveTrackingLookup({ token })).toEqual({
      ok: true,
      orderNo: ORDER_A,
      viaToken: true,
    });
  });

  it("accepts an orderNo that matches the token", () => {
    const token = signTrackingToken(ORDER_A);
    expect(resolveTrackingLookup({ token, orderNo: ORDER_A })).toEqual({
      ok: true,
      orderNo: ORDER_A,
      viaToken: true,
    });
  });

  it("keeps legacy orderNo links working", () => {
    expect(resolveTrackingLookup({ orderNo: " bl-ord-20261024-0004 " })).toEqual({
      ok: true,
      orderNo: ORDER_A,
      viaToken: false,
    });
  });

  it("does not fall back to orderNo when the token is present but invalid", () => {
    expect(resolveTrackingLookup({ token: "forged.tok", orderNo: ORDER_A })).toEqual({
      ok: false,
      error: "invalid_token",
    });
  });

  it("rejects a token/orderNo conflict instead of silently preferring one", () => {
    expect(
      resolveTrackingLookup({ token: signTrackingToken(ORDER_A), orderNo: ORDER_B }),
    ).toEqual({ ok: false, error: "conflict" });
  });

  it("reports missing input", () => {
    expect(resolveTrackingLookup({})).toEqual({ ok: false, error: "missing" });
  });
});

describe("resolveQrisAccess", () => {
  it("denies financial data when only an enumerable orderNo is supplied", () => {
    expect(resolveQrisAccess({ orderNo: ORDER_A })).toEqual({
      ok: false,
      error: "missing_token",
    });
  });

  it("denies an invalid or forged token even alongside a valid orderNo", () => {
    expect(resolveQrisAccess({ token: "forged.tok", orderNo: ORDER_A })).toEqual({
      ok: false,
      error: "invalid_token",
    });
  });

  it("denies a token/orderNo conflict", () => {
    expect(
      resolveQrisAccess({ token: signTrackingToken(ORDER_A), orderNo: ORDER_B }),
    ).toEqual({ ok: false, error: "conflict" });
  });

  it("allows the order bound to a valid token", () => {
    const token = signTrackingToken(ORDER_A);
    expect(resolveQrisAccess({ token })).toEqual({ ok: true, orderNo: ORDER_A, token });
  });
});