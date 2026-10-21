import { NextResponse } from "next/server";
import { ZodError, type ZodTypeAny } from "zod";
import { getCurrentUser, type SessionUser } from "./auth";
import { can, type Permission } from "./constants";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

export function fail(status: number, message: string, details?: unknown): NextResponse {
  return NextResponse.json({ error: { message, details: details ?? null } }, { status });
}

/** Wraps a route handler with consistent error handling. */
export async function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof ApiError) return fail(error.status, error.message, error.details);
    if (error instanceof ZodError) return fail(422, "Data tidak valid.", error.flatten());
    if (typeof error === "object" && error && "code" in error) {
      const code = (error as { code?: string }).code;
      if (code === "P2002") return fail(409, "Data dengan nilai unik tersebut sudah ada.");
      if (code === "P2025") return fail(404, "Data tidak ditemukan.");
      if (code === "P2003") return fail(409, "Data masih terhubung dengan catatan lain.");
    }
    console.error("[api]", error instanceof Error ? `${error.name}: ${error.message}` : error);
    return fail(500, "Terjadi kesalahan pada server. Silakan coba lagi.");
  }
}

export async function requireApiUser(permission?: Permission): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Sesi berakhir. Silakan login kembali.");
  if (permission && !can(user.role, permission)) {
    throw new ApiError(403, "Anda tidak memiliki akses untuk tindakan ini.");
  }
  return user;
}

/** Partners may only ever touch their own partner id. */
export function assertPartnerScope(user: SessionUser, partnerId: string | null | undefined): void {
  if (user.role !== "PARTNER") return;
  if (!user.partnerId || user.partnerId !== partnerId) {
    throw new ApiError(403, "Anda hanya dapat mengakses data milik partner Anda.");
  }
}

export async function parseBody<S extends ZodTypeAny>(
  request: Request,
  schema: S,
): Promise<ReturnType<S["parse"]>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new ApiError(415, "Permintaan harus menggunakan Content-Type application/json.");
  }
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "Body JSON tidak valid.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(422, "Data tidak valid.", parsed.error.flatten());
  }
  return parsed.data;
}

/** Basic CSRF protection for cookie-authenticated mutations. */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) return; // same-origin fetch from server tools / curl
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, "Origin tidak valid.");
  }
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (originHost !== host) {
    throw new ApiError(403, "Permintaan lintas situs ditolak.");
  }
}

type Bucket = { count: number; resetAt: number };

const globalForLimit = globalThis as unknown as { __bunaRateLimit?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = globalForLimit.__bunaRateLimit ?? new Map();
globalForLimit.__bunaRateLimit = buckets;

export function rateLimit(key: string, limit = 12, windowMs = 60_000): void {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    throw new ApiError(429, "Terlalu banyak percobaan. Silakan tunggu beberapa saat lalu coba lagi.");
  }
}

export function getIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || null;
  return request.headers.get("x-real-ip");
}

/** Parses a query param as a positive integer with bounds. */
export function intParam(value: string | null, fallback: number, min = 0, max = 10_000): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.trunc(n), min), max);
}
