import { PDFDocument, StandardFonts, rgb, type RGB } from "pdf-lib";
import { formatDateTime, formatQty } from "./format";
import {
  BOTTOM_LIMIT,
  CONTENT_WIDTH,
  HAIRLINE,
  INK,
  MARGIN,
  MUTED,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  SOFT,
  accentColor,
  drawAt,
  drawHeaderLogo,
  drawRightAt,
  embedLogo,
  pdfFileName,
  wrapText,
} from "./pdf-kit";
import type { IntakeBatchDetail } from "./partner-ops";

/**
 * Generator PDF rekap intake partner (A4) memakai `pdf-lib` + font standar.
 *
 * Template mengikuti `partner-invoice-pdf.ts` (kop header, aksen atas, tabel
 * baris) tetapi dokumen ini hanya berisi rekap barang yang masuk (`IntakeBatch`),
 * tanpa nominal, pembayaran, atau rincian penagihan.
 */

export type IntakePdfBusiness = {
  name: string;
  address: string;
  phone: string;
  email: string;
  accentColor: string;
  footer: string;
  logoUrl: string;
  showLogo: boolean;
};

export type IntakePdfInput = {
  detail: IntakeBatchDetail;
  business: IntakePdfBusiness;
  statusLabel: string;
};

/** Nama file unduhan yang aman untuk semua sistem operasi. */
export function intakePdfFileName(receiptNo: string): string {
  return pdfFileName(receiptNo, "intake-partner");
}

function statusColor(status: string): RGB {
  if (status === "DISPATCHED") return rgb(0.05, 0.48, 0.26);
  if (status === "PARTIALLY_DISPATCHED") return rgb(0.72, 0.42, 0.05);
  if (status === "PROCESSING") return rgb(0.29, 0.22, 0.64);
  return rgb(0.11, 0.41, 0.85);
}

/** Merender rekap intake menjadi PDF A4 (satu atau beberapa halaman). */
export async function renderIntakePdf(input: IntakePdfInput): Promise<Uint8Array> {
  const { detail, business, statusLabel } = input;
  const { batch } = detail;

  const doc = await PDFDocument.create();
  doc.setTitle(`Intake ${batch.receiptNo}`);
  doc.setSubject(`Rekap intake partner ${batch.partner.name}`);
  doc.setAuthor(business.name || "Buna Laundry");
  doc.setProducer("Buna Laundry");
  doc.setCreator("Buna Laundry");

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const accent = accentColor(business.accentColor);

  const cursor = { page: doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]), y: PAGE_HEIGHT - MARGIN };
  const newPage = () => {
    cursor.page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    cursor.y = PAGE_HEIGHT - MARGIN;
    cursor.page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 6, width: PAGE_WIDTH, height: 6, color: accent });
  };
  const ensure = (height: number) => {
    if (cursor.y - height < BOTTOM_LIMIT) newPage();
  };
  const hairline = (y: number, color: RGB = HAIRLINE) => {
    cursor.page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 0.6,
      color,
    });
  };

  cursor.page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 6, width: PAGE_WIDTH, height: 6, color: accent });

  // ---------------------------------------------------------------- kop dokumen
  const top = PAGE_HEIGHT - MARGIN;
  const logo = business.showLogo ? await embedLogo(doc, business.logoUrl) : null;
  const nameX = logo ? drawHeaderLogo(cursor.page, logo, MARGIN, top - 14) : MARGIN;
  drawAt(cursor.page, business.name || "Buna Laundry", nameX, top - 14, 19, bold);
  let headerY = top - 32;
  const contactLines = [business.address, [business.phone, business.email].filter(Boolean).join(" · ")].filter(Boolean);
  for (const contact of contactLines) {
    for (const lineText of wrapText(contact, regular, 8.5, 300)) {
      drawAt(cursor.page, lineText, nameX, headerY, 8.5, regular, MUTED);
      headerY -= 11;
    }
  }

  const rightEdge = PAGE_WIDTH - MARGIN;
  drawRightAt(cursor.page, "INTAKE PARTNER", rightEdge, top - 16, 18, bold, accent);
  drawRightAt(cursor.page, batch.receiptNo, rightEdge, top - 35, 10.5, bold);
  drawRightAt(cursor.page, `Diterima ${formatDateTime(batch.receivedAt)}`, rightEdge, top - 49, 8.5, regular, MUTED);
  if (batch.referenceNo) {
    drawRightAt(cursor.page, `Ref ${batch.referenceNo}`, rightEdge, top - 62, 8.5, regular, MUTED);
  }
  drawRightAt(cursor.page, statusLabel.toUpperCase(), rightEdge, top - 77, 8.5, bold, statusColor(batch.status));

  cursor.y = Math.min(headerY, top - 88) - 14;

  // ---------------------------------------------------------------- partner & penerima
  const columnWidth = (CONTENT_WIDTH - 24) / 2;
  const rightColumnX = MARGIN + columnWidth + 24;
  const blockTop = cursor.y;

  const drawBlock = (
    x: number,
    startY: number,
    entries: { text: string; size: number; bold?: boolean; muted?: boolean }[],
  ) => {
    let y = startY;
    for (const entry of entries) {
      const font = entry.bold ? bold : regular;
      for (const lineText of wrapText(entry.text, font, entry.size, columnWidth)) {
        drawAt(cursor.page, lineText, x, y, entry.size, font, entry.muted ? MUTED : INK);
        y -= entry.size + 3.5;
      }
    }
    return y;
  };

  drawAt(cursor.page, "DARI PARTNER", MARGIN, blockTop, 7.5, bold, MUTED);
  const partnerEntries: { text: string; size: number; bold?: boolean; muted?: boolean }[] = [
    { text: `${batch.partner.name} (${batch.partner.code})`, size: 10, bold: true },
  ];
  if (batch.partner.picName) partnerEntries.push({ text: `PIC: ${batch.partner.picName}`, size: 8.5 });
  if (batch.partner.phone) partnerEntries.push({ text: batch.partner.phone, size: 8.5, muted: true });
  const leftY = drawBlock(MARGIN, blockTop - 15, partnerEntries);

  drawAt(cursor.page, "DICATAT OLEH", rightColumnX, blockTop, 7.5, bold, MUTED);
  const rightY = drawBlock(rightColumnX, blockTop - 15, [
    { text: batch.receivedBy.name, size: 9 },
    { text: `${batch.items.length} baris item masuk`, size: 9, muted: true },
  ]);

  cursor.y = Math.min(leftY, rightY) - 4;
  hairline(cursor.y);
  cursor.y -= 18;

  // ---------------------------------------------------------------- tabel item
  const itemX = MARGIN + 8;
  const unitX = MARGIN + 272;
  const qtyRight = MARGIN + 384;
  const weightRight = PAGE_WIDTH - MARGIN - 8;
  const itemWidth = unitX - itemX - 12;

  const drawTableHeader = () => {
    cursor.page.drawRectangle({ x: MARGIN, y: cursor.y - 5, width: CONTENT_WIDTH, height: 19, color: SOFT });
    const baseline = cursor.y;
    drawAt(cursor.page, "Item", itemX, baseline, 8, bold, MUTED);
    drawAt(cursor.page, "Satuan", unitX, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Masuk", qtyRight, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Berat", weightRight, baseline, 8, bold, MUTED);
    cursor.y -= 21;
  };

  drawTableHeader();

  for (const item of batch.items) {
    const nameLines = wrapText(item.itemName, regular, 9, itemWidth);
    const meta = [item.condition, item.note].filter(Boolean).join(" · ");
    const metaLines = meta ? wrapText(meta, regular, 7, itemWidth) : [];
    const itemHeight = nameLines.length * 10.5 + metaLines.length * 8.5;

    if (cursor.y - itemHeight - 8 < BOTTOM_LIMIT) {
      newPage();
      drawTableHeader();
    }

    const itemY = cursor.y;
    nameLines.forEach((lineText, index) => {
      drawAt(cursor.page, lineText, itemX, itemY - index * 10.5, 9, regular);
    });
    metaLines.forEach((lineText, index) => {
      drawAt(cursor.page, lineText, itemX, itemY - nameLines.length * 10.5 - index * 8.5, 7, regular, MUTED);
    });
    drawAt(cursor.page, item.unit, unitX, itemY, 8.5, regular);
    drawRightAt(cursor.page, formatQty(item.quantity), qtyRight, itemY, 8.5, regular);
    drawRightAt(
      cursor.page,
      item.weightKg !== null && item.weightKg !== undefined ? `${formatQty(item.weightKg)} kg` : "-",
      weightRight,
      itemY,
      8.5,
      regular,
    );
    cursor.y = itemY - itemHeight - 2;

    hairline(cursor.y, rgb(0.92, 0.93, 0.95));
    cursor.y -= 10;
  }

  // ---------------------------------------------------------------- ringkasan
  const totalQty = batch.items.reduce((sum, item) => sum + item.quantity, 0);
  ensure(60);
  cursor.y -= 4;
  const labelX = PAGE_WIDTH - MARGIN - 220;
  const drawSummaryRow = (label: string, value: string, strong = false, muted = false) => {
    drawAt(cursor.page, label, labelX, cursor.y, strong ? 9.5 : 8.5, strong ? bold : regular, muted ? MUTED : INK);
    drawRightAt(
      cursor.page,
      value,
      PAGE_WIDTH - MARGIN - 8,
      cursor.y,
      strong ? 9.5 : 8.5,
      strong ? bold : regular,
      muted ? MUTED : INK,
    );
    cursor.y -= strong ? 16 : 14;
  };

  hairline(cursor.y);
  cursor.y -= 15;
  drawSummaryRow("Total baris item", String(batch.items.length), false, true);
  drawSummaryRow("Total masuk", formatQty(totalQty), true);

  // ---------------------------------------------------------------- catatan & footer
  const notes: string[] = [];
  if (batch.notes) notes.push(`Catatan: ${batch.notes}`);
  if (business.footer) notes.push(business.footer);

  if (notes.length > 0) {
    cursor.y -= 6;
    ensure(44);
    hairline(cursor.y);
    cursor.y -= 14;
    for (const note of notes) {
      const lines = wrapText(note, regular, 8, CONTENT_WIDTH);
      ensure(lines.length * 10 + 4);
      for (const lineText of lines) {
        drawAt(cursor.page, lineText, MARGIN, cursor.y, 8, regular, MUTED);
        cursor.y -= 10;
      }
      cursor.y -= 3;
    }
  }

  // ---------------------------------------------------------------- nomor halaman
  const pages = doc.getPages();
  pages.forEach((page, index) => {
    drawRightAt(page, `Halaman ${index + 1} dari ${pages.length}`, PAGE_WIDTH - MARGIN, 30, 7.5, regular, MUTED);
  });

  return doc.save();
}