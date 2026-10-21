/**
 * Small browser-side fetch helper.
 * Every API route answers with either `{ data }` or `{ error: { message } }`
 * so client components can rely on a single result shape.
 */

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string; details?: unknown; status: number };

export async function apiRequest<T = unknown>(
  input: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<ApiResult<T>> {
  const { json, headers, ...rest } = init;
  try {
    const response = await fetch(input, {
      ...rest,
      headers: {
        ...(json === undefined ? {} : { "content-type": "application/json" }),
        ...headers,
      },
      body: json === undefined ? rest.body : JSON.stringify(json),
    });

    const contentType = response.headers.get("content-type") ?? "";
    const payload = contentType.includes("application/json") ? await response.json() : null;

    if (!response.ok) {
      const message =
        payload && typeof payload === "object" && "error" in payload
          ? String((payload as { error?: { message?: string } }).error?.message ?? "Terjadi kesalahan.")
          : `Permintaan gagal (${response.status}).`;
      return {
        ok: false,
        message,
        details: (payload as { error?: { details?: unknown } } | null)?.error?.details,
        status: response.status,
      };
    }

    return { ok: true, data: (payload as { data?: T } | null)?.data as T };
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("fetch")
        ? "Tidak dapat menghubungi server. Periksa koneksi Anda."
        : "Terjadi kesalahan tak terduga.";
    return { ok: false, message, status: 0 };
  }
}

export const api = {
  get: <T>(url: string) => apiRequest<T>(url, { method: "GET", cache: "no-store" }),
  post: <T>(url: string, json?: unknown) => apiRequest<T>(url, { method: "POST", json }),
  patch: <T>(url: string, json?: unknown) => apiRequest<T>(url, { method: "PATCH", json }),
  put: <T>(url: string, json?: unknown) => apiRequest<T>(url, { method: "PUT", json }),
  del: <T>(url: string, json?: unknown) => apiRequest<T>(url, { method: "DELETE", json }),
};

/** Flattens a zod-style flattened error object into a readable message. */
export function describeFieldErrors(details: unknown): string | null {
  if (!details || typeof details !== "object") return null;
  const flat = details as { fieldErrors?: Record<string, string[]>; formErrors?: string[] };
  const parts: string[] = [];
  for (const [field, messages] of Object.entries(flat.fieldErrors ?? {})) {
    if (messages?.length) parts.push(`${field}: ${messages.join(", ")}`);
  }
  if (flat.formErrors?.length) parts.push(flat.formErrors.join(", "));
  return parts.length ? parts.join(" · ") : null;
}