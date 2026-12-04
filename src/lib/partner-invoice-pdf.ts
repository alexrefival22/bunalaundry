import { groupInvoiceOrders } from "./partner-invoice-groups";
import { invoiceItemMeasurements } from "./invoice-measurements";
import { PDFDocument, StandardFonts, rgb, type RGB } from "pdf-lib";
import { formatDate, formatIDR, formatQty } from "./format";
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
import type { PartnerInvoiceDetail } from "./partner-invoices";

/**
 * Generator PDF invoice rekap partner (A4) memakai `pdf-lib` + font standar.
 *
 * Isi dokumen berasal dari `PartnerInvoiceDetail` yang sudah dirakit dari
 * snapshot saat invoice terbit (`src/lib/partner-invoices.ts`), sehingga
 * unduhan ulang tetap sama walau partner, pengaturan, atau item pesanan berubah
 * — termasuk setelah VOID melepas baris pesanan. Riwayat pembayaran tetap live.
 *
 * Primitif gambar/encoding ada di `pdf-kit.ts` agar konsisten dengan
 * `invoice-pdf.ts`.
 */

export type PartnerInvoicePdfBusiness = {
  name: string;
  address: string;
  phone: string;
  email: string;
  accentColor: string;
  paymentInfo: string;
  terms: string;
  footer: string;
  logoUrl: string;
  showLogo: boolean;
};

export type PartnerInvoicePdfInput = {
  detail: PartnerInvoiceDetail;
  business: PartnerInvoicePdfBusiness;
  statusLabel: string;
};

/** Nama file unduhan yang aman untuk semua sistem operasi. */
export function partnerInvoicePdfFileName(invoiceNo: string): string {
  return pdfFileName(invoiceNo, "invoice-partner");
}

function statusColor(status: string): RGB {
  if (status === "PAID") return rgb(0.05, 0.48, 0.26);
  if (status === "PARTIAL") return rgb(0.72, 0.42, 0.05);
  if (status === "VOID") return rgb(0.42, 0.46, 0.51);
  return rgb(0.72, 0.16, 0.16);
}

/** Merender invoice partner menjadi PDF A4 (satu atau beberapa halaman). */
export async function renderPartnerInvoicePdf(input: PartnerInvoicePdfInput): Promise<Uint8Array> {
  const { detail, business, statusLabel } = input;
  const { invoice, partner, orders, payments, dueAmount } = detail;

  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice Partner ${invoice.invoiceNo}`);
  doc.setSubject(`Invoice partner ${partner.name}`);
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
  drawRightAt(cursor.page, "INVOICE PARTNER", rightEdge, top - 16, 18, bold, accent);
  drawRightAt(cursor.page, invoice.invoiceNo, rightEdge, top - 35, 10.5, bold);
  drawRightAt(
    cursor.page,
    `Periode ${formatDate(invoice.periodStart)} - ${formatDate(invoice.periodEnd)}`,
    rightEdge,
    top - 49,
    8.5,
    regular,
    MUTED,
  );
  drawRightAt(cursor.page, `Terbit ${formatDate(invoice.issuedAt)}`, rightEdge, top - 62, 8.5, regular, MUTED);
  drawRightAt(cursor.page, `Jatuh tempo ${formatDate(invoice.dueAt)}`, rightEdge, top - 75, 8.5, regular, MUTED);
  drawRightAt(cursor.page, statusLabel.toUpperCase(), rightEdge, top - 90, 8.5, bold, statusColor(invoice.status));

  cursor.y = Math.min(headerY, top - 100) - 14;

  // ---------------------------------------------------------------- partner & ringkasan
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
  const partnerEntries: { text: string; size: number; bold?: boolean; muted?: boolean }[] = [
    { text: `${partner.name} (${partner.code})`, size: 10, bold: true },
  ];
  if (partner.picName) partnerEntries.push({ text: `PIC: ${partner.picName}`, size: 8.5 });
  if (partner.address) partnerEntries.push({ text: partner.address, size: 8.5, muted: true });
  const partnerContact = [partner.phone, partner.email].filter(Boolean).join(" · ");
  if (partnerContact) partnerEntries.push({ text: partnerContact, size: 8.5, muted: true });
  partnerEntries.push({ text: `Termin pembayaran ${partner.paymentTermDays} hari`, size: 8.5, muted: true });
  const leftY = drawBlock(MARGIN, blockTop - 15, partnerEntries);

  drawAt(cursor.page, "RINGKASAN", rightColumnX, blockTop, 7.5, bold, MUTED);
  const rightY = drawBlock(rightColumnX, blockTop - 15, [
    { text: `${orders.length} pesanan pada periode ini`, size: 9 },
    { text: `Diterbitkan oleh ${invoice.createdByName}`, size: 9, muted: true },
    { text: `Total tagihan ${formatIDR(invoice.total)}`, size: 9 },
    { text: `Sisa tagihan ${formatIDR(dueAmount)}`, size: 9, bold: true },
  ]);

  cursor.y = Math.min(leftY, rightY) - 4;
  hairline(cursor.y);
  cursor.y -= 18;

  // ---------------------------------------------------------------- tabel pesanan
  const itemX = MARGIN + 8;
  const qtyRight = MARGIN + 220;
  const weightRight = MARGIN + 292;
  const priceRight = MARGIN + 365;
  const discountRight = MARGIN + 435;
  const amountRight = PAGE_WIDTH - MARGIN - 8;
  const itemWidth = qtyRight - itemX - 60;

  const drawTableHeader = () => {
    cursor.page.drawRectangle({ x: MARGIN, y: cursor.y - 5, width: CONTENT_WIDTH, height: 19, color: SOFT });
    const baseline = cursor.y;
    drawAt(cursor.page, "Item", itemX, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Qty", qtyRight, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Berat", weightRight, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Harga", priceRight, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Diskon", discountRight, baseline, 8, bold, MUTED);
    drawRightAt(cursor.page, "Jumlah", amountRight, baseline, 8, bold, MUTED);
    cursor.y -= 21;
  };

  // Item satu pesanan bisa terpotong ke halaman berikutnya; nomor pesanan
  // diulang supaya pembaca tetap tahu baris itu milik pesanan mana.
  const repeatOrderLabel = (orderNo: string) => {
    drawAt(cursor.page, `Lanjutan ${orderNo}`, itemX, cursor.y, 7, regular, MUTED);
    cursor.y -= 13;
  };

  drawTableHeader();

  for (const group of groupInvoiceOrders(orders)) {
    const headingLines = wrapText(group.name.toUpperCase(), bold, 9, CONTENT_WIDTH - 16);
    ensure(headingLines.length * 13 + 55);
    headingLines.forEach((line) => { drawAt(cursor.page, line, itemX, cursor.y, 9, bold, accent); cursor.y -= 13; });
    cursor.y -= 4;
    for (const order of group.orders) {
    const info = `${formatDate(order.receivedAt)} · total ${formatIDR(order.total)} · dibayar ${formatIDR(order.paidAmount)}`;
    const infoLines = wrapText(info, regular, 7, itemWidth + 90);
    const blockHeight = 11 + infoLines.length * 8.5;

    if (cursor.y - blockHeight - 24 < BOTTOM_LIMIT) {
      newPage();
      drawTableHeader();
      repeatOrderLabel(order.orderNo);
    }

    const rowY = cursor.y;
    cursor.page.drawRectangle({
      x: MARGIN,
      y: rowY - blockHeight + 4,
      width: CONTENT_WIDTH,
      height: blockHeight + 3,
      color: SOFT,
    });
    drawAt(cursor.page, order.orderNo, itemX, rowY, 8.5, bold);
    infoLines.forEach((lineText, index) => {
      drawAt(cursor.page, lineText, itemX, rowY - 10 - index * 8.5, 7, regular, MUTED);
    });
    cursor.y = rowY - blockHeight - 3;

    for (const item of order.items) {
      const nameLines = wrapText(item.serviceName, regular, 7.5, itemWidth);
      const metaLines: string[] = [];
      if (item.note) metaLines.push(...wrapText(item.note, regular, 6.5, itemWidth));

      const itemHeight = nameLines.length * 9.5 + metaLines.length * 8.5;

      if (cursor.y - itemHeight - 8 < BOTTOM_LIMIT) {
        newPage();
        drawTableHeader();
        repeatOrderLabel(order.orderNo);
      }

      const itemY = cursor.y;
      nameLines.forEach((lineText, index) => {
        drawAt(cursor.page, lineText, itemX, itemY - index * 9.5, 7.5, regular);
      });
      metaLines.forEach((lineText, index) => {
        drawAt(cursor.page, lineText, itemX, itemY - nameLines.length * 9.5 - index * 8.5, 6.5, regular, MUTED);
      });
      const measurements = invoiceItemMeasurements(item);
      drawRightAt(cursor.page, measurements.quantity, qtyRight, itemY, 7.5, regular);
      drawRightAt(
        cursor.page,
        measurements.weight,
        weightRight,
        itemY,
        7.5,
        regular,
      );
      drawRightAt(cursor.page, formatIDR(item.unitPrice), priceRight, itemY, 7.5, regular);
      drawRightAt(cursor.page, item.discount ? `-${formatIDR(item.discount)}` : "-", discountRight, itemY, 7, regular);
      // Jumlah per item = harga baris layanan saja (qty x harga - diskon item);
      // treatment ditampilkan terpisah di baris bawahnya, subtotal tetap jumlah semua.
      const itemGross = Math.max(0, Math.round(item.quantity * (item.unitPrice ?? 0)) - (item.discount ?? 0));
      drawRightAt(cursor.page, formatIDR(itemGross), amountRight, itemY, 7.5, bold);
      cursor.y = itemY - itemHeight - 2;

      for (const treatment of item.treatments ?? []) {
        const label = wrapText(`- ${treatment.name}`, regular, 7, itemWidth - 10);
        const treatmentHeight = Math.max(12, label.length * 9.5 + 2);
        if (cursor.y - treatmentHeight < BOTTOM_LIMIT) {
          newPage();
          drawTableHeader();
          repeatOrderLabel(order.orderNo);
        }
        const treatmentY = cursor.y;
        label.forEach((line, index) => drawAt(cursor.page, line, itemX + 10, treatmentY - index * 9.5, 7, regular, MUTED));
        drawRightAt(cursor.page, formatQty(treatment.quantity), qtyRight, treatmentY, 7, regular, MUTED);
        drawRightAt(cursor.page, "-", weightRight, treatmentY, 7, regular, MUTED);
        drawRightAt(cursor.page, formatIDR(treatment.price), priceRight, treatmentY, 7, regular, MUTED);
        drawRightAt(cursor.page, "-", discountRight, treatmentY, 7, regular, MUTED);
        drawRightAt(cursor.page, formatIDR(treatment.total), amountRight, treatmentY, 7, regular, MUTED);
        cursor.y = treatmentY - treatmentHeight;
      }
      cursor.y -= 2;
    }

    hairline(cursor.y, rgb(0.92, 0.93, 0.95));
    cursor.y -= 12;
  }

    const subtotalLines = wrapText(`Subtotal ${group.name}`, bold, 8, CONTENT_WIDTH - 130);
    ensure(subtotalLines.length * 12 + 15);
    drawRightAt(cursor.page, formatIDR(group.subtotal), amountRight, cursor.y, 8, bold);
    subtotalLines.forEach((line) => { drawAt(cursor.page, line, itemX, cursor.y, 8, bold); cursor.y -= 12; });
    cursor.y -= 8;
  }

  // ---------------------------------------------------------------- ringkasan nominal
  ensure(110);
  const labelX = PAGE_WIDTH - MARGIN - 220;
  const drawTotalRow = (label: string, value: string, strong = false, muted = false) => {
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

  cursor.y -= 4;
  hairline(cursor.y);
  cursor.y -= 15;
  drawTotalRow("Subtotal", formatIDR(invoice.subtotal), false, true);
  drawTotalRow(
    invoice.discountType === "PERCENT" ? `Diskon (${formatQty(invoice.discountValue)}%)` : "Diskon",
    `-${formatIDR(invoice.discount)}`,
    false,
    true,
  );
  drawTotalRow("Total tagihan", formatIDR(invoice.total), true);
  drawTotalRow("Sudah dibayar", formatIDR(invoice.paidAmount), false, true);
  drawTotalRow("Sisa tagihan", formatIDR(dueAmount), true);

  // ---------------------------------------------------------------- riwayat pembayaran
  if (payments.length > 0) {
    cursor.y -= 8;
    ensure(70);
    hairline(cursor.y);
    cursor.y -= 16;
    drawAt(cursor.page, "RIWAYAT PEMBAYARAN", MARGIN, cursor.y, 7.5, bold, MUTED);
    cursor.y -= 16;

    const receiptX = MARGIN + 8;
    const payDateX = MARGIN + 140;
    const payOrderX = MARGIN + 236;
    const payAmountRight = MARGIN + 430;
    const receivedX = MARGIN + 444;

    const drawPaymentHeader = () => {
      cursor.page.drawRectangle({ x: MARGIN, y: cursor.y - 5, width: CONTENT_WIDTH, height: 17, color: SOFT });
      const baseline = cursor.y;
      drawAt(cursor.page, "Kuitansi", receiptX, baseline, 8, bold, MUTED);
      drawAt(cursor.page, "Tanggal", payDateX, baseline, 8, bold, MUTED);
      drawAt(cursor.page, "Pesanan", payOrderX, baseline, 8, bold, MUTED);
      drawRightAt(cursor.page, "Nominal", payAmountRight, baseline, 8, bold, MUTED);
      drawAt(cursor.page, "Diterima oleh", receivedX, baseline, 8, bold, MUTED);
      cursor.y -= 19;
    };

    drawPaymentHeader();

    for (const payment of payments) {
      if (cursor.y - 16 < BOTTOM_LIMIT) {
        newPage();
        drawPaymentHeader();
      }
      const rowY = cursor.y;
      drawAt(cursor.page, payment.receiptNo, receiptX, rowY, 8, regular);
      drawAt(cursor.page, formatDate(payment.paidAt), payDateX, rowY, 8, regular);
      drawAt(cursor.page, payment.orderNo ?? "Invoice", payOrderX, rowY, 8, regular);
      drawRightAt(cursor.page, formatIDR(payment.amount), payAmountRight, rowY, 8, bold);
      const byLines = wrapText(payment.receivedByName, regular, 8, PAGE_WIDTH - MARGIN - receivedX);
      drawAt(cursor.page, byLines[0] ?? "", receivedX, rowY, 8, regular, MUTED);
      cursor.y = rowY - 15;
    }
  }

  // ---------------------------------------------------------------- catatan & footer
  const notes: string[] = [];
  if (invoice.notes) notes.push(`Catatan: ${invoice.notes}`);
  if (business.paymentInfo) notes.push(`Pembayaran: ${business.paymentInfo}`);
  if (business.terms) notes.push(`Syarat: ${business.terms}`);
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

