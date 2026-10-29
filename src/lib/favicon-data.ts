import { cache } from "react";
import { createHash } from "crypto";
import { prisma } from "./db";

export const faviconLogo = cache(async () => {
  const row = await prisma.setting.findUnique({ where: { key: "business.logoUrl" }, select: { value: true } });
  return row?.value ?? "";
});
export function faviconVersion(logo: string) {
  return createHash("sha256").update(logo || "buna-fallback-v1").digest("hex").slice(0, 16);
}
