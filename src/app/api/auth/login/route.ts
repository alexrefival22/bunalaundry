import type { NextResponse } from "next/server";
import { fail, getIp, handle, ok, parseBody, rateLimit } from "@/lib/api";
import { createSession, homePathForRole } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  clearLoginThrottle,
  evaluateLoginThrottle,
  loginFailureMessage,
  loginLockMessage,
  maybePruneLoginAttempts,
  readLoginThrottleState,
  recordLoginFailure,
} from "@/lib/login-throttle";
import { verifyPassword } from "@/lib/password";
import { loginSchema } from "@/lib/validation";
import type { Role } from "@/lib/constants";

/** 429 with a Retry-After header so browsers and scripts back off correctly. */
function lockedResponse(retryAfterMs: number): NextResponse {
  const response = fail(429, loginLockMessage(retryAfterMs));
  response.headers.set("Retry-After", String(Math.max(1, Math.ceil(retryAfterMs / 1000))));
  return response;
}

export async function POST(request: Request) {
  return handle(async () => {
    const ip = getIp(request);
    // Coarse per-IP guard for malformed traffic; the email + IP throttle below
    // is the actual password-guessing policy.
    rateLimit(`login:${ip ?? "local"}`, 30, 5 * 60_000);

    const body = await parseBody(request, loginSchema);

    const throttle = await readLoginThrottleState(body.email, ip);
    const decision = evaluateLoginThrottle(throttle);

    if (!decision.allowed) {
      await writeAudit({
        action: "LOGIN_LOCKED",
        entity: "User",
        actorName: body.email,
        ip,
        meta: {
          blocked: true,
          failures: decision.failures,
          retryAfterSeconds: Math.ceil(decision.retryAfterMs / 1000),
        },
      });
      return lockedResponse(decision.retryAfterMs);
    }

    const user = await prisma.user.findUnique({ where: { email: body.email } });
    const valid = user ? await verifyPassword(body.password, user.passwordHash) : false;

    if (!user || !valid || !user.active) {
      const reason = !user ? "unknown_email" : !valid ? "bad_password" : "inactive";
      const failure = await recordLoginFailure(body.email, ip);

      await writeAudit({
        action: "LOGIN_FAILED",
        entity: "User",
        entityId: user?.id ?? null,
        actorName: body.email,
        ip,
        meta: {
          reason,
          failures: failure.failures,
          remainingAttempts: failure.remainingAttempts,
        },
      });

      if (failure.lockedNow) {
        await writeAudit({
          action: "LOGIN_LOCKED",
          entity: "User",
          entityId: user?.id ?? null,
          actorName: body.email,
          ip,
          meta: {
            reason,
            failures: failure.failures,
            retryAfterSeconds: Math.ceil(failure.retryAfterMs / 1000),
          },
        });
      }

      void maybePruneLoginAttempts();
      return fail(401, loginFailureMessage(failure.remainingAttempts));
    }

    // A valid password clears the counter for this email + IP pair.
    await clearLoginThrottle(body.email, ip);

    await createSession(user.id, { ip, userAgent: request.headers.get("user-agent") });
    await writeAudit({
      action: "LOGIN",
      entity: "User",
      entityId: user.id,
      actorName: user.name,
      ip,
      meta: { role: user.role },
    });

    return ok({ role: user.role as Role, redirectTo: homePathForRole(user.role) });
  });
}