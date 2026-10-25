import { readFile } from "fs/promises";
import path from "path";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};

const NAME_PATTERN = /^logo-[A-Za-z0-9-]+\.(png|jpg|webp)$/;

/**
 * Serves an uploaded logo stored under `public/uploads`. Uploaded files are not
 * part of the build-time static manifest, so they must be read from disk (not
 * served by the `public/` static handler) to work in production `next start`.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!NAME_PATTERN.test(name)) return new Response(null, { status: 404 });

  const ext = name.slice(name.lastIndexOf(".") + 1);
  const contentType = CONTENT_TYPE_BY_EXT[ext] ?? "application/octet-stream";

  try {
    const buffer = await readFile(path.join(UPLOAD_DIR, name));
    return new Response(buffer, {
      headers: {
        "content-type": contentType,
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}