import { unstable_cache } from "next/cache";
import { faviconLogo } from "@/lib/favicon-data";
import { renderFavicon, uploadedLogoName } from "@/lib/favicon";
import { readUploadFile } from "@/lib/upload-paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const icon = unstable_cache(async (logo: string) => {
  const name = uploadedLogoName(logo);
  let bytes: Buffer | undefined;
  if (name) {
    try {
      const file = await readUploadFile(name);
      if (file && file.length <= 2 * 1024 * 1024) bytes = file;
    } catch { /* Deleted/unavailable upload: use the bundled fallback. */ }
  }
  return (await renderFavicon(bytes)).toString("base64");
}, ["favicon-png-v2"], { revalidate: 300 });

export async function GET() {
  const logo = await faviconLogo().catch(() => "");
  const data = await icon(logo);
  return new Response(new Uint8Array(Buffer.from(data, "base64")), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300, must-revalidate", "X-Content-Type-Options": "nosniff" },
  });
}
