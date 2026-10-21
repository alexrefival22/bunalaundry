/**
 * Ekspor laporan ke Excel (xlsx) memakai exceljs.
 * Hanya dipakai di server (route handler), tidak pernah diimpor komponen klien.
 */
import ExcelJS from "exceljs";
import { ORDER_STATUS_LABELS, paymentMethodLabel, type OrderStatus } from "./constants";
import { buildReport, type ReportData } from "./reports";

const MONEY = '"Rp"#,##0;[Red]-"Rp"#,##0';

function styleHeader(row: ExcelJS.Row): void {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D68D8" } };
  row.alignment = { vertical: "middle" };
}

function addTable(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: { header: string; key: string; width: number; money?: boolean }[],
  rows: Record<string, string | number>[],
): void {
  const sheet = workbook.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = columns.map((column) => ({ header: column.header, key: column.key, width: column.width }));
  styleHeader(sheet.getRow(1));
  for (const row of rows) sheet.addRow(row);
  for (const column of columns) {
    if (!column.money) continue;
    sheet.getColumn(column.key).numFmt = MONEY;
  }
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
}

function summaryRows(report: ReportData): { label: string; value: string | number }[] {
  const { kpi, range } = report;
  return [
    { label: "Periode", value: `${range.from} s/d ${range.to} (${range.days} hari)` },
    { label: "Pendapatan (pembayaran masuk)", value: kpi.revenue },
    { label: "Refund", value: kpi.refunds },
    { label: "Pendapatan bersih", value: kpi.netRevenue },
    { label: "Pengeluaran", value: kpi.expenses },
    { label: "Laba bersih", value: kpi.profit },
    { label: "Pesanan (non-batal)", value: kpi.orders },
    { label: "Pesanan selesai", value: kpi.completedOrders },
    { label: "Pesanan berjalan", value: kpi.activeOrders },
    { label: "Pesanan batal", value: kpi.cancelledOrders },
    { label: "Rata-rata nilai pesanan", value: kpi.averageOrderValue },
    { label: "Pendapatan retail", value: kpi.retailRevenue },
    { label: "Pendapatan partner", value: kpi.partnerRevenue },
    { label: "Pelanggan baru", value: kpi.newCustomers },
    { label: "Transaksi pembayaran", value: kpi.paymentsCount },
  ];
}

export async function buildReportWorkbook(
  from?: string | null,
  to?: string | null,
): Promise<{ buffer: ExcelJS.Buffer; filename: string }> {
  const report = await buildReport(from, to);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Buna Laundry";
  workbook.created = new Date();

  const summary = workbook.addWorksheet("Ringkasan");
  summary.columns = [
    { header: "Metrik", key: "label", width: 34 },
    { header: "Nilai", key: "value", width: 26 },
  ];
  styleHeader(summary.getRow(1));
  for (const row of summaryRows(report)) summary.addRow(row);
  summary.getColumn("value").numFmt = "#,##0";
  for (const cell of ["B3", "B4", "B5", "B6", "B7", "B12", "B13", "B14"]) {
    summary.getCell(cell).numFmt = MONEY;
  }

  addTable(
    workbook,
    "Harian",
    [
      { header: "Tanggal", key: "dateKey", width: 14 },
      { header: "Pendapatan", key: "revenue", width: 16, money: true },
      { header: "Refund", key: "refunds", width: 14, money: true },
      { header: "Pesanan", key: "orders", width: 12 },
    ],
    report.daily,
  );

  addTable(
    workbook,
    "Layanan",
    [
      { header: "Layanan", key: "name", width: 32 },
      { header: "Qty", key: "quantity", width: 10 },
      { header: "Pendapatan", key: "revenue", width: 16, money: true },
      { header: "Porsi (%)", key: "share", width: 12 },
    ],
    report.byService,
  );

  addTable(
    workbook,
    "Partner",
    [
      { header: "Partner", key: "name", width: 30 },
      { header: "Pesanan", key: "orders", width: 12 },
      { header: "Nilai pesanan", key: "revenue", width: 18, money: true },
      { header: "Sisa tagihan", key: "outstanding", width: 16, money: true },
    ],
    report.byPartner.map((row) => ({
      name: row.name,
      orders: row.orders,
      revenue: row.revenue,
      outstanding: row.outstanding,
    })),
  );

  addTable(
    workbook,
    "Metode Pembayaran",
    [
      { header: "Metode", key: "method", width: 22 },
      { header: "Transaksi", key: "count", width: 12 },
      { header: "Nominal", key: "amount", width: 18, money: true },
    ],
    report.byPaymentMethod.map((row) => ({ ...row, method: paymentMethodLabel(row.method) })),
  );

  addTable(
    workbook,
    "Status Pesanan",
    [
      { header: "Status", key: "status", width: 24 },
      { header: "Jumlah", key: "count", width: 12 },
    ],
    report.byStatus.map((row) => ({
      status: ORDER_STATUS_LABELS[row.status as OrderStatus] ?? row.status,
      count: row.count,
    })),
  );

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer,
    filename: `laporan-buna-${report.range.from}_${report.range.to}.xlsx`,
  };
}
