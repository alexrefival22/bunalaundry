/**
 * Password hashing helpers.
 *
 * Kept free of Next.js imports so they can be used from scripts (seed, CLI
 * maintenance) as well as from server code. Format: `scrypt:<salt>:<digest>`
 * with a 16-byte random salt and a 64-byte derived key.
 */

import { randomBytes, scryptSync, timingSafeEqual } from "crypto";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, digest] = (stored ?? "").split(":");
  if (scheme !== "scrypt" || !salt || !digest) return false;
  const expected = Buffer.from(digest, "hex");
  const candidate = scryptSync(password, salt, 64);
  if (expected.length !== candidate.length) return false;
  return timingSafeEqual(expected, candidate);
}
