import { readFile, stat } from "fs/promises";
import path from "path";
import { unstable_cache } from "next/cache";
import { faviconLogo } from "@/lib/favicon-data";
import { renderFavicon, uploadedLogoName } from "@/lib/favicon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const icon = unstable_cache(async (logo: string) => {
  const name = uploadedLogoName(logo);
  let bytes: Buffer | undefined;
  if (name) {
    try {
      const file = path.join(process.cwd(), "public", "uploads", name);
      if ((await stat(file)).size <= 2 * 1024 * 1024) bytes = await readFile(file);
    } catch { /* Deleted/unavailable upload: use the bundled fallback. */ }
  }
  return (await renderFavicon(bytes)).toString("base64");
}, ["favicon-png-v1"], { revalidate: 300 });

export async function GET() {
  const logo = await faviconLogo().catch(() => "");
  const data = await icon(logo);
  return new Response(new Uint8Array(Buffer.from(data, "base64")), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300, must-revalidate", "X-Content-Type-Options": "nosniff" },
  });
}
