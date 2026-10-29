/** Dedicated gateway transport. Never retries a POST, including on timeout. */
export const GATEWAY_BASE_URL = "https://wa-api.bunalaundry.com";
export const GATEWAY_TIMEOUT_MS = 70_000;
export type GatewayStatus = "QUEUED" | "SENT" | "UNKNOWN" | "UNCERTAIN" | "FAILED";
export type GatewayResult = { status: GatewayStatus; id?: string; error?: string };

export function gatewayToken(): string {
  return process.env.BUNA_SEND_TOKEN?.trim() ?? "";
}

async function request(path: string, body?: object): Promise<Response> {
  const token = gatewayToken();
  if (!token) throw new Error("Gateway token belum dikonfigurasi.");
  return fetch(`${GATEWAY_BASE_URL}/api/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
    redirect: "error",
    cache: "no-store",
  });
}

function decode(payload: unknown): GatewayResult {
  if (!payload || typeof payload !== "object") return { status: "UNKNOWN" };
  const p = payload as Record<string, unknown>;
  const id = typeof p.id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(p.id) ? p.id : undefined;
  if (!id) return { status: "UNKNOWN" };
  const statuses: Record<string, GatewayStatus> = {
    queued: "QUEUED", sending: "QUEUED", sent: "SENT", uncertain: "UNCERTAIN", failed: "FAILED", dead: "FAILED",
  };
  return { id, status: typeof p.status === "string" ? statuses[p.status] ?? "UNKNOWN" : "UNKNOWN" };
}

export async function submitGateway(to: string, body: string, idempotencyKey: string): Promise<GatewayResult> {
  if (!gatewayToken() || !/^62\d{7,15}$/.test(to) || !body.trim() || body.length > 4096) {
    return { status: "FAILED", error: "Konfigurasi atau isi pesan gateway tidak valid." };
  }
  try {
    const response = await request("messages", { kind: "text", to, body, idempotencyKey });
    if ([400, 401, 403, 413].includes(response.status)) {
      return { status: "FAILED", error: `Gateway menolak permintaan (HTTP ${response.status}).` };
    }
    if (!response.ok) return { status: "UNKNOWN", error: "Hasil pengiriman belum pasti; jangan kirim ulang." };
    return decode(await response.json());
  } catch {
    // Never store arbitrary remote/network errors: they can contain credentials or message data.
    return { status: "UNKNOWN", error: "Hasil pengiriman belum pasti; periksa gateway sebelum tindakan berikutnya." };
  }
}

export async function lookupGateway(id: string): Promise<GatewayResult> {
  try {
    const response = await request(`messages/${encodeURIComponent(id)}`);
    if (!response.ok) return { status: "UNKNOWN", id };
    const result = decode(await response.json());
    return result.id === id ? result : { status: "UNKNOWN", id };
  } catch { return { status: "UNKNOWN", id }; }
}

export async function gatewayConnection(): Promise<string> {
  try {
    const response = await request("connection");
    if (!response.ok) return "unknown";
    const payload = await response.json();
    return ["connected", "connecting", "qr_pending", "disconnected", "starting"].includes(payload?.state)
      ? payload.state : "unknown";
  } catch { return "unknown"; }
}
