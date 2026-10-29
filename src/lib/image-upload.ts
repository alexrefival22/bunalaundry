/**
 * Image upload helpers shared by the QRIS (and any future) settings upload route.
 * Pure functions — no Next.js imports, so they are safe in route handlers and tests.
 */

export const ALLOWED_IMAGE_EXTENSIONS = ["png", "jpg", "webp"] as const;
export type ImageExtension = (typeof ALLOWED_IMAGE_EXTENSIONS)[number];

const EXTENSION_BY_MIME: Record<string, ImageExtension> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** Maps a browser MIME type to the stored file extension, or null when unsupported. */
export function extensionForMime(mime: string): ImageExtension | null {
  return EXTENSION_BY_MIME[mime] ?? null;
}

/**
 * Magic-byte check so a mislabelled upload cannot be stored as an image.
 * Returns the detected format or null when the bytes are not a supported image.
 */
export function sniffImageExtension(buffer: Uint8Array): ImageExtension | null {
  const b = buffer;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (
    b.length >= 12 &&
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}