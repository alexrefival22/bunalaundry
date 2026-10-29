import sharp from "sharp";

export function uploadedLogoName(url: string): string | null {
  return /^\/api\/logo\/(logo-[A-Za-z0-9-]+\.(?:png|jpg|webp))$/.exec(url)?.[1] ?? null;
}

const FALLBACK = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="14" fill="#1d68d8"/><path d="M19 14h15c18 0 19 17 8 19 14 4 10 19-7 19H19zm9 8v8h6c7 0 7-8 0-8zm0 16v7h7c7 0 7-7 0-7z" fill="white"/></svg>');

export async function renderFavicon(input?: Buffer): Promise<Buffer> {
  try {
    return await sharp(input ?? FALLBACK, { limitInputPixels: 16_000_000 })
      .rotate().resize(64, 64, { fit: "contain", background: "#ffffff" }).png().toBuffer();
  } catch {
    return sharp(FALLBACK).png().toBuffer();
  }
}
