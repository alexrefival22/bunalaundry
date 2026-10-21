import { prisma } from "./db";

/**
 * Login throttling.
 *
 * The policy lives in pure functions (`evaluateLoginThrottle`,
 * `registerLoginFailure`) so it can be unit tested without a database. State
 * is persisted in the `LoginAttempt` table keyed by (email, ip) so a lock
 * survives a server restart and is shared between app instances.
 *
 * Policy: 5 failed attempts inside a 15 minute window lock that email + IP
 * pair for 15 minutes. A successful login clears the counter. Locking is per
 * pair, so an attacker cannot lock a real user out from another address.
 */

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60_000;
export const LOGIN_LOCK_MS = 15 * 60_000;
export const LOGIN_ATTEMPT_RETENTION_MS = 24 * 60 * 60_000;

/** Chance of running the opportunistic table cleanup on a failed attempt. */
const LOGIN_PRUNE_PROBABILITY = 0.02;

export type LoginThrottleState = {
  failures: number;
  firstFailureAt: number | null;
  lockedUntil: number | null;
};

export type LoginThrottleDecision = {
  allowed: boolean;
  failures: number;
  remainingAttempts: number;
  retryAfterMs: number;
  lockedUntil: number | null;
};

export type LoginFailureResult = {
  state: LoginThrottleState;
  failures: number;
  remainingAttempts: number;
  lockedNow: boolean;
  retryAfterMs: number;
};

export const EMPTY_LOGIN_THROTTLE: LoginThrottleState = {
  failures: 0,
  firstFailureAt: null,
  lockedUntil: null,
};

export function normaliseLoginEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** IP-less requests (local tools, proxies without headers) share one bucket. */
export function normaliseLoginIp(ip: string | null | undefined): string {
  const trimmed = ip?.trim();
  return trimmed ? trimmed : "unknown";
}

/**
 * Decides whether an attempt may proceed. Expired locks and expired failure
 * windows are treated as a clean slate; the returned values are normalised so
 * callers never need to reset state themselves.
 */
export function evaluateLoginThrottle(
  state: LoginThrottleState,
  now: number = Date.now(),
): LoginThrottleDecision {
  if (state.lockedUntil !== null) {
    if (state.lockedUntil > now) {
      return {
        allowed: false,
        failures: Math.max(0, state.failures),
        remainingAttempts: 0,
        retryAfterMs: state.lockedUntil - now,
        lockedUntil: state.lockedUntil,
      };
    }
    // Lock elapsed: the next attempt starts from zero.
    return {
      allowed: true,
      failures: 0,
      remainingAttempts: LOGIN_MAX_FAILURES,
      retryAfterMs: 0,
      lockedUntil: null,
    };
  }

  const windowExpired =
    state.firstFailureAt === null || now - state.firstFailureAt >= LOGIN_WINDOW_MS;
  const failures = windowExpired ? 0 : Math.max(0, state.failures);
  const remainingAttempts = Math.max(0, LOGIN_MAX_FAILURES - failures);

  return {
    allowed: remainingAttempts > 0,
    failures,
    remainingAttempts,
    retryAfterMs: 0,
    lockedUntil: null,
  };
}

/** Applies one failed attempt and reports whether it tripped the lock. */
export function registerLoginFailure(
  state: LoginThrottleState,
  now: number = Date.now(),
): LoginFailureResult {
  const current = evaluateLoginThrottle(state, now);
  const failures = current.failures + 1;
  const firstFailureAt = current.failures === 0 ? now : (state.firstFailureAt ?? now);
  const lockedNow = failures >= LOGIN_MAX_FAILURES;

  return {
    state: {
      failures,
      firstFailureAt,
      lockedUntil: lockedNow ? now + LOGIN_LOCK_MS : null,
    },
    failures,
    remainingAttempts: Math.max(0, LOGIN_MAX_FAILURES - failures),
    lockedNow,
    retryAfterMs: lockedNow ? LOGIN_LOCK_MS : 0,
  };
}

/** Human friendly duration for "coba lagi dalam X" messages. */
export function formatRetryAfter(ms: number): string {
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  if (seconds < 60) return `${seconds} detik`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes} menit`;
  return `${Math.ceil(minutes / 60)} jam`;
}

export function loginLockMessage(retryAfterMs: number): string {
  return `Terlalu banyak percobaan login. Coba lagi dalam ${formatRetryAfter(retryAfterMs)}.`;
}

export function loginFailureMessage(remainingAttempts: number): string {
  if (remainingAttempts <= 0) {
    return "Email atau kata sandi salah. Batas percobaan tercapai, akun dikunci sementara.";
  }
  return `Email atau kata sandi salah. Sisa ${remainingAttempts} percobaan.`;
}

// ------------------------------------------------------------ persistence

type LoginAttemptRow = {
  failures: number;
  firstFailureAt: Date | null;
  lockedUntil: Date | null;
};

function toState(row: LoginAttemptRow | null): LoginThrottleState {
  if (!row) return { ...EMPTY_LOGIN_THROTTLE };
  return {
    failures: row.failures,
    firstFailureAt: row.firstFailureAt ? row.firstFailureAt.getTime() : null,
    lockedUntil: row.lockedUntil ? row.lockedUntil.getTime() : null,
  };
}

function toDate(ms: number | null): Date | null {
  return ms === null ? null : new Date(ms);
}

function attemptKey(email: string, ip: string | null | undefined) {
  return { email: normaliseLoginEmail(email), ip: normaliseLoginIp(ip) };
}

export async function readLoginThrottleState(
  email: string,
  ip: string | null | undefined,
): Promise<LoginThrottleState> {
  const row = await prisma.loginAttempt.findUnique({
    where: { email_ip: attemptKey(email, ip) },
    select: { failures: true, firstFailureAt: true, lockedUntil: true },
  });
  return toState(row);
}

/**
 * Reads, increments and stores the counter in one transaction so two parallel
 * attempts cannot both start from the same failure count.
 */
export async function recordLoginFailure(
  email: string,
  ip: string | null | undefined,
  now: number = Date.now(),
): Promise<LoginFailureResult> {
  const key = attemptKey(email, ip);

  return prisma.$transaction(async (tx) => {
    const row = await tx.loginAttempt.findUnique({
      where: { email_ip: key },
      select: { failures: true, firstFailureAt: true, lockedUntil: true },
    });
    const result = registerLoginFailure(toState(row), now);
    const data = {
      failures: result.state.failures,
      firstFailureAt: toDate(result.state.firstFailureAt),
      lockedUntil: toDate(result.state.lockedUntil),
    };

    await tx.loginAttempt.upsert({
      where: { email_ip: key },
      create: { ...key, ...data },
      update: data,
    });

    return result;
  });
}

/** A successful login wipes the counter for that email + IP pair. */
export async function clearLoginThrottle(
  email: string,
  ip: string | null | undefined,
): Promise<void> {
  await prisma.loginAttempt.deleteMany({ where: attemptKey(email, ip) });
}

/**
 * Deletes stale counters. Rows whose lock is still active are kept even if
 * they look old, so cleanup can never unlock an attacker early.
 */
export async function pruneLoginAttempts(now: number = Date.now()): Promise<number> {
  const { count } = await prisma.loginAttempt.deleteMany({
    where: {
      updatedAt: { lt: new Date(now - LOGIN_ATTEMPT_RETENTION_MS) },
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date(now) } }],
    },
  });
  return count;
}

/**
 * Runs the cleanup on a small fraction of failures so the table stays tidy
 * without a scheduler. Never throws: throttling must not break login.
 */
export async function maybePruneLoginAttempts(now: number = Date.now()): Promise<void> {
  if (Math.random() > LOGIN_PRUNE_PROBABILITY) return;
  try {
    await pruneLoginAttempts(now);
  } catch (error) {
    console.error(
      "[login-throttle] prune failed:",
      error instanceof Error ? error.message : error,
    );
  }
}
