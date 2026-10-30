import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signTrackingToken } from "@/lib/signed-link";

const publicOrderPayment = vi.fn();
const getSettings = vi.fn();

vi.mock("@/lib/tracking", () => ({ publicOrderPayment }));
vi.mock("@/lib/settings", () => ({ getSettings }));

const { GET } = await import("@/app/api/qris/info/route");

const ORDER_A = "BL-ORD-20261024-0004";
const ORDER_B = "BL-ORD-20261024-0005";

function request(query: string, headers: Record<string, string> = {}): Request {
  return new Request(`http://localhost/api/qris/info${query}`, { headers });
}

function settings() {
  return {
    businessName: "Buna Laundry",
    qrisEnabled: true,
    qrisImage: "/api/qris/qris-123-abcd.png",
    qrisMerchantName: "Buna",
    qrisInstructions: "Scan QRIS.",
    qrisWhatsappNumber: "081234567890",
  };
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "unit-test-secret-value-0123456789");
  vi.stubEnv("TRACKING_TOKEN_SECRET", "");
  vi.stubEnv("TRACKING_TOKEN_SECRET_PREVIOUS", "");
  publicOrderPayment.mockReset();
  getSettings.mockReset();
  getSettings.mockResolvedValue(settings());
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/qris/info authorization", () => {
  it("rejects enumeration with a plain orderNo and never queries the database", async () => {
    const response = await GET(request(`?orderNo=${ORDER_A}`, { "x-forwarded-for": "10.0.0.1" }));
    expect(response.status).toBe(403);
    expect(publicOrderPayment).not.toHaveBeenCalled();
  });

  it("rejects an invalid/forged token instead of falling back to a valid orderNo", async () => {
    const response = await GET(
      request(`?t=v1.forged.signature&orderNo=${ORDER_A}`, { "x-forwarded-for": "10.0.0.2" }),
    );
    expect(response.status).toBe(403);
    expect(publicOrderPayment).not.toHaveBeenCalled();
  });

  it("rejects a token/orderNo conflict", async () => {
    const token = signTrackingToken(ORDER_A);
    const response = await GET(
      request(`?t=${encodeURIComponent(token)}&orderNo=${ORDER_B}`, {
        "x-forwarded-for": "10.0.0.3",
      }),
    );
    expect(response.status).toBe(400);
    expect(publicOrderPayment).not.toHaveBeenCalled();
  });

  it("rejects a missing token", async () => {
    const response = await GET(request("", { "x-forwarded-for": "10.0.0.4" }));
    expect(response.status).toBe(400);
  });

  it("rejects a mismatched header and query token", async () => {
    const response = await GET(
      request(`?t=${encodeURIComponent(signTrackingToken(ORDER_A))}`, {
        "x-forwarded-for": "10.0.0.5",
        "x-tracking-token": signTrackingToken(ORDER_B),
      }),
    );
    expect(response.status).toBe(400);
    expect(publicOrderPayment).not.toHaveBeenCalled();
  });

  it("returns financial data for the order bound to a valid token", async () => {
    publicOrderPayment.mockResolvedValue({
      orderNo: ORDER_A,
      total: 100000,
      paidAmount: 40000,
      dueAmount: 60000,
    });

    const token = signTrackingToken(ORDER_A);
    const response = await GET(
      request("", { "x-forwarded-for": "10.0.0.6", "x-tracking-token": token }),
    );
    const body = (await response.json()) as {
      data: { orderNo: string; outstanding: number; whatsappHref: string };
    };

    expect(response.status).toBe(200);
    expect(publicOrderPayment).toHaveBeenCalledWith(ORDER_A);
    expect(body.data.orderNo).toBe(ORDER_A);
    expect(body.data.outstanding).toBe(60000);
    expect(body.data.whatsappHref).not.toContain(token);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});