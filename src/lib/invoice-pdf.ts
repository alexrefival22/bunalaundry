import { PDFDocument, StandardFonts, rgb, type RGB } from "pdf-lib";
import { formatDate, formatDateTime, formatIDR, formatQty } from "./format";
import { PAYMENT_STATUS_LABELS, paymentMethodLabel, type PaymentStatus } from "./constants";
import type { InvoiceSnapshot } from "./invoices";
import { publicTrackUrl } from "./signed-link";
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

// `pdfSafeText` tetap diekspor dari modul ini agar pemanggil lama tidak berubah.
export { pdfSafeText } from "./pdf-kit";

/**
 * Generator PDF invoice pesanan (A4) memakai `pdf-lib` + font standar Helvetica.
 *
 * Isi dokumen diambil dari snapshot invoice (bukan data hidup), sehingga PDF
 * yang diunduh hari ini sama dengan dokumen saat diterbitkan. Hanya status
 * pembayaran dan sisa tagihan yang memakai nilai terbaru (`live`).
 *
 * Catatan encoding: font standar hanya mendukung WinAnsi, jadi karakter di luar
 * Latin-1 (emoji, aksara CJK) dibuang dan tanda baca tipografis dinormalkan.
 */

export type InvoicePdfInput = {
  snapshot: InvoiceSnapshot;
  live: { paid: number; due: number; paymentStatus: string };
};

/** Nama file unduhan yang aman untuk semua sistem operasi. */
export function invoicePdfFileName(invoiceNo: string): string {
  return pdfFileName(invoiceNo, "invoice");
}

function trackingUrlFor(orderNo: string): string {
  try {
    return publicTrackUrl(orderNo);
  } catch {
    return "";
  }
}

/** Merender invoice menjadi PDF A4 (satu atau beberapa halaman). */
export async function renderInvoicePdf(input: InvoicePdfInput): Promise<Uint8Array> {
  const { snapshot, live } = input;
  const { business, customer, order, totals } = snapshot;

  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice ${snapshot.invoiceNo}`);
  doc.setSubject(`Invoice pesanan ${order.orderNo}`);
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

  // Halaman pertama sudah dibuat di atas; beri aksen tanpa menambah halaman baru.
  cursor.page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 6, width: PAGE_WIDTH, height: 6, color: accent });

  // ---------------------------------------------------------------- kop dokumen
  const top = PAGE_HEIGHT - MARGIN;
  const logo = business.showLogo ? await embedLogo(doc, business.logoUrl) : null;
  const businessNameX = logo ? drawHeaderLogo(cursor.page, logo, MARGIN, top - 14) : MARGIN;
  drawAt(cursor.page, business.name || "Buna Laundry", businessNameX, top - 14, 19, bold);
  let headerY = top - 32;
  if (business.tagline) {
    drawAt(cursor.page, business.tagline, businessNameX, headerY, 9, regular, MUTED);
    headerY -= 13;
  }
  const contactLines = [business.address, [business.phone, business.email].filter(Boolean).join(" · ")].filter(Boolean);
  for (const contact of contactLines) {
    for (const lineText of wrapText(contact, regular, 8.5, 300)) {
      drawAt(cursor.page, lineText, businessNameX, headerY, 8.5, regular, MUTED);
      headerY -= 11;
    }
  }

  const rightEdge = PAGE_WIDTH - MARGIN;
  drawRightAt(cursor.page, "INVOICE", rightEdge, top - 16, 22, bold, accent);
  drawRightAt(cursor.page, snapshot.invoiceNo, rightEdge, top - 36, 10.5, bold);
  drawRightAt(cursor.page, `Diterbitkan ${formatDate(snapshot.issuedAt)}`, rightEdge, top - 50, 8.5, regular, MUTED);
  const statusLabel = PAYMENT_STATUS_LABELS[live.paymentStatus as PaymentStatus] ?? live.paymentStatus;
  const statusColor =
    live.paymentStatus === "PAID"
      ? rgb(0.05, 0.48, 0.26)
      : live.paymentStatus === "PARTIAL"
        ? rgb(0.72, 0.42, 0.05)
        : rgb(0.72, 0.16, 0.16);
  drawRightAt(cursor.page, statusLabel.toUpperCase(), rightEdge, top - 66, 8.5, bold, statusColor);

  cursor.y = Math.min(headerY, top - 84) - 16;



  // ---------------------------------------------------------------- pelanggan & pesanan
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

  drawAt(cursor.page, "DITAGIHKAN KEPADA", MARGIN, blockTop, 7.5, bold, MUTED);
  const customerEntries: { text: string; size: number; bold?: boolean; muted?: boolean }[] = [
    { text: customer.name, size: 11, bold: true },
  ];
  if (customer.code) customerEntries.push({ text: customer.code, size: 8.5, muted: true });
  if (customer.phone) customerEntries.push({ text: customer.phone, size: 9 });
  if (customer.email) customerEntries.push({ text: customer.email, size: 9 });
  if (customer.address) customerEntries.push({ text: customer.address, size: 9 });
  if (customer.partnerName) customerEntries.push({ text: `Partner: ${customer.partnerName}`, size: 9, muted: true });
  const leftY = drawBlock(MARGIN, blockTop - 15, customerEntries);

  drawAt(cursor.page, "DETAIL PESANAN", rightColumnX, blockTop, 7.5, bold, MUTED);
  const orderEntries: { text: string; size: number; bold?: boolean; muted?: boolean }[] = [
    { text: order.orderNo, size: 11, bold: true },
    { text: order.type === "PARTNER" ? "Pesanan partner" : "Pesanan retail", size: 9 },
    { text: `Diterima ${formatDateTime(order.receivedAt)}`, size: 9 },
  ];
  if (order.estimatedDoneAt) {
    orderEntries.push({ text: `Estimasi selesai ${formatDateTime(order.estimatedDoneAt)}`, size: 9 });
  }
  if (order.cashier) orderEntries.push({ text: `Kasir: ${order.cashier}`, size: 9, muted: true });
  const rightY = drawBlock(rightColumnX, blockTop - 15, orderEntries);

  cursor.y = Math.min(leftY, rightY) - 6;
  hairline(cursor.y);
  cursor.y -= 18;

  // ---------------------------------------------------------------- tabel item
  const nameX = MARGIN + 8;
  const nameWidth = 200;
  const qtyRight = MARGIN + 262;
  const priceRight = MARGIN + 350;
  const discountRight = MARGIN + 412;
  const totalRight = PAGE_WIDTH - MARGIN - 8;

  const drawTableHeader = () => {
    cursor.page.drawRectangle({ x: MARGIN, y: cursor.y - 5, width: CONTENT_WIDTH, height: 19, color: SOFT });
    const baseline = cursor.y;
    drawAt(cursor.page, "Layanan", nameX, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Qty", qtyRight, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Harga", priceRight, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Diskon", discountRight, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Total", totalRight, baseline, 8, bold, MUTED);
    cursor.y -= 22;
  };

  drawTableHeader();

  for (const item of snapshot.items) {
    const nameLines = wrapText(item.name, bold, 9.5, nameWidth);
    const noteLines = item.note ? wrapText(item.note, regular, 8, nameWidth) : [];
    const rowHeight = nameLines.length * 12 + item.treatments.length * 10 + noteLines.length * 10 + 10;

    if (cursor.y - rowHeight < BOTTOM_LIMIT) {
      newPage();
      drawTableHeader();
    }

    const rowY = cursor.y;
    nameLines.forEach((lineText, index) => {
      drawAt(cursor.page, lineText, nameX, rowY - index * 12, 9.5, bold);
    });
    let subY = rowY - nameLines.length * 12;
    for (const treatment of item.treatments) {
      drawAt(
        cursor.page,
        `+ ${formatQty(treatment.quantity)} x ${treatment.name} (${formatIDR(treatment.total)})`,
        nameX + 8,
        subY,
        8,
        regular,
        MUTED,
      );
      subY -= 10;
    }
    for (const lineText of noteLines) {
      drawAt(cursor.page, lineText, nameX + 8, subY, 8, regular, MUTED);
      subY -= 10;
    }

    drawRightAt(cursor.page, `${formatQty(item.quantity)} ${item.unit}`, qtyRight, rowY, 9, regular);
    drawRightAt(cursor.page, formatIDR(item.unitPrice), priceRight, rowY, 9, regular);
    drawRightAt(
      cursor.page,
      item.discount > 0 ? formatIDR(item.discount) : "-",
      discountRight,
      rowY,
      9,
      regular,
      item.discount > 0 ? INK : MUTED,
    );
    drawRightAt(cursor.page, formatIDR(item.lineTotal), totalRight, rowY, 9, bold);

    cursor.y = subY - 8;
    hairline(cursor.y, rgb(0.92, 0.93, 0.95));
    cursor.y -= 12;
  }

  // ---------------------------------------------------------------- ringkasan biaya
  ensure(190);
  cursor.y -= 2;
  const totalsLabelX = MARGIN + CONTENT_WIDTH - 230;
  const totalsValueRight = PAGE_WIDTH - MARGIN;

  const totalRow = (
    label: string,
    value: string,
    options: { bold?: boolean; size?: number; muted?: boolean; color?: RGB } = {},
  ) => {
    const size = options.size ?? 9;
    const font = options.bold ? bold : regular;
    drawAt(cursor.page, label, totalsLabelX, cursor.y, size, font, options.muted ? MUTED : INK);
    drawRightAt(cursor.page, value, totalsValueRight, cursor.y, size, font, options.color ?? (options.muted ? MUTED : INK));
    cursor.y -= size + 5;
  };

  totalRow("Subtotal", formatIDR(totals.subtotal));
  if (totals.itemDiscount > 0) totalRow("Diskon item", `-${formatIDR(totals.itemDiscount)}`);
  if (totals.discountAmount > 0) {
    const label = totals.discountType === "PERCENT" ? `Diskon ${totals.discountValue}%` : "Diskon";
    totalRow(label, `-${formatIDR(totals.discountAmount)}`);
  }
  if (totals.pickupFee > 0) totalRow("Biaya jemput", formatIDR(totals.pickupFee));
  if (totals.deliveryFee > 0) totalRow("Biaya antar", formatIDR(totals.deliveryFee));
  if (totals.additionalFee > 0) totalRow("Biaya tambahan", formatIDR(totals.additionalFee));
  if (totals.taxAmount > 0) totalRow(`Pajak ${totals.taxRate}%`, formatIDR(totals.taxAmount));

  cursor.y -= 2;
  cursor.page.drawLine({
    start: { x: totalsLabelX, y: cursor.y },
    end: { x: totalsValueRight, y: cursor.y },
    thickness: 0.6,
    color: HAIRLINE,
  });
  cursor.y -= 14;

  totalRow("Total", formatIDR(totals.total), { bold: true, size: 11 });
  totalRow("Dibayar", formatIDR(live.paid), { muted: true });
  totalRow("Sisa tagihan", formatIDR(live.due), {
    bold: true,
    size: 11,
    color: live.due > 0 ? rgb(0.72, 0.16, 0.16) : rgb(0.05, 0.48, 0.26),
  });

  // ---------------------------------------------------------------- riwayat pembayaran
  if (snapshot.payments.length > 0) {
    cursor.y -= 10;
    ensure(34);
    drawAt(cursor.page, "PEMBAYARAN", MARGIN, cursor.y, 7.5, bold, MUTED);
    cursor.y -= 14;
    for (const payment of snapshot.payments) {
      if (cursor.y - 14 < BOTTOM_LIMIT) newPage();
      const kind = payment.type === "REFUND" ? " (refund)" : "";
      drawAt(
        cursor.page,
        `${payment.receiptNo} · ${formatDateTime(payment.paidAt)} · ${paymentMethodLabel(payment.method)}${kind}`,
        MARGIN,
        cursor.y,
        8.5,
        regular,
      );
      drawRightAt(cursor.page, formatIDR(payment.amount), PAGE_WIDTH - MARGIN, cursor.y, 8.5, bold);
      cursor.y -= 13;
    }
  }

  // ---------------------------------------------------------------- catatan & footer
  const notes: string[] = [];
  const trackingUrl = trackingUrlFor(order.orderNo);
  if (trackingUrl) notes.push(`Lacak status pesanan: ${trackingUrl}`);
  if (business.paymentInfo) notes.push(`Pembayaran: ${business.paymentInfo}`);
  if (business.terms) notes.push(`Syarat: ${business.terms}`);
  if (order.notes) notes.push(`Catatan pesanan: ${order.notes}`);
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
