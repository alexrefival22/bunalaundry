import { readUploadFile } from "@/lib/upload-paths";

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};

const NAME_PATTERN = /^qris-[A-Za-z0-9-]+\.(png|jpg|webp)$/;

/**
 * Serves the uploaded merchant QRIS image from the persistent upload directory
 * (or the legacy `public/uploads` fallback). The name whitelist prevents
 * traversal and arbitrary reads.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!NAME_PATTERN.test(name)) return new Response(null, { status: 404 });

  const ext = name.slice(name.lastIndexOf(".") + 1);
  const contentType = CONTENT_TYPE_BY_EXT[ext] ?? "application/octet-stream";

  const buffer = await readUploadFile(name);
  if (!buffer) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": contentType,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}