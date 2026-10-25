import { readFile } from "fs/promises";
import path from "path";
import { rgb, type PDFDocument, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";

/**
 * Primitif bersama untuk generator PDF (invoice pesanan & invoice partner).
 *
 * Semua teks harus melewati `pdfSafeText` karena font standar PDF hanya
 * mendukung WinAnsi (Latin-1): emoji/aksara di luar rentang dibuang dan tanda
 * baca tipografis dinormalkan supaya `drawText` tidak melempar error.
 */

export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;
export const MARGIN = 44;
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
export const BOTTOM_LIMIT = 64;

export const INK = rgb(0.11, 0.14, 0.18);
export const MUTED = rgb(0.42, 0.46, 0.51);
export const HAIRLINE = rgb(0.85, 0.87, 0.9);
export const SOFT = rgb(0.96, 0.97, 0.98);

const CHAR_MAP: Record<string, string> = {
  "\u2013": "-",
  "\u2014": "-",
  "\u2018": "'",
  "\u2019": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u2026": "...",
  "\u00a0": " ",
  "\u2022": "-",
};

/** Menormalkan teks agar aman untuk font WinAnsi. */
export function pdfSafeText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/[\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u00a0\u2022]/g, (char) => CHAR_MAP[char] ?? "")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "")
    .trim();
}

/** Warna aksen dari string hex; jatuh ke biru default bila tidak valid. */
export function accentColor(hex: string): RGB {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return rgb(0.11, 0.41, 0.85);
  const value = Number.parseInt(match[1], 16);
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

/** Memecah teks menjadi baris yang muat pada lebar tertentu. */
export function wrapText(value: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of pdfSafeText(value).split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      let chunk = word;
      while (font.widthOfTextAtSize(chunk, size) > maxWidth && chunk.length > 1) {
        let cut = chunk.length;
        while (cut > 1 && font.widthOfTextAtSize(chunk.slice(0, cut), size) > maxWidth) cut -= 1;
        lines.push(chunk.slice(0, cut));
        chunk = chunk.slice(cut);
      }
      current = chunk;
    }
    if (current) lines.push(current);
  }
  return lines;
}

export function drawAt(
  page: PDFPage,
  value: string,
  x: number,
  y: number,
  size: number,
  font: PDFFont,
  color: RGB = INK,
) {
  page.drawText(pdfSafeText(value), { x, y, size, font, color });
}

export function drawRightAt(
  page: PDFPage,
  value: string,
  right: number,
  y: number,
  size: number,
  font: PDFFont,
  color: RGB = INK,
) {
  const text = pdfSafeText(value);
  page.drawText(text, { x: right - font.widthOfTextAtSize(text, size), y, size, font, color });
}

/** Nama file unduhan yang aman untuk semua sistem operasi. */
export function pdfFileName(value: string, fallback = "invoice"): string {
  const safe = value.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return `${safe || fallback}.pdf`;
}

const LOGO_DIR = path.join(process.cwd(), "public", "uploads");

/** Ekstrak nama file lokal dari `business.logoUrl` yang mengarah ke unggahan sendiri. */
function localLogoName(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = /^\/(?:api\/logo|uploads)\/(logo-[A-Za-z0-9-]+\.(png|jpe?g))$/.exec(url.trim());
  return match ? match[1] : null;
}

export type EmbeddedLogo = { image: PDFImage; width: number; height: number };

/**
 * Menanamkan logo yang diunggah ke dokumen PDF. Hanya mendukung PNG/JPEG
 * (kemampuan `pdf-lib`); format lain atau file yang hilang diabaikan (null)
 * supaya render tidak pernah gagal karena logo.
 */
export async function embedLogo(
  doc: PDFDocument,
  logoUrl: string | null | undefined,
): Promise<EmbeddedLogo | null> {
  const name = localLogoName(logoUrl);
  if (!name) return null;
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  if (ext !== "png" && ext !== "jpg" && ext !== "jpeg") return null;
  try {
    const bytes = await readFile(path.join(LOGO_DIR, name));
    const image = ext === "png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    return { image, width: image.width, height: image.height };
  } catch {
    return null;
  }
}

/**
 * Menggambar logo di kiri atas kop dokumen (sejajar dengan nama bisnis) lalu
 * mengembalikan koordinat x untuk teks nama bisnis.
 */
export function drawHeaderLogo(
  page: PDFPage,
  logo: EmbeddedLogo,
  margin: number,
  nameBaselineY: number,
): number {
  const box = 36;
  const scale = Math.min(box / logo.width, box / logo.height);
  const width = logo.width * scale;
  const height = logo.height * scale;
  const centerY = nameBaselineY - 6;
  page.drawImage(logo.image, {
    x: margin + (box - width) / 2,
    y: centerY - height / 2,
    width,
    height,
  });
  return margin + box + 10;
}
