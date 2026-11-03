import { printPdf, sharePdf } from "./documents";
export function invoiceFileName(invoiceNo: string): string {
  const safe = invoiceNo.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 100);
  return `${safe || "invoice"}.pdf`;
}
const invoicePath=(id:string)=>{if(!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Invoice tidak valid."); return `/api/invoices/${encodeURIComponent(id)}/pdf`;};
export async function exportInvoicePdf(id: string, no: string) { await sharePdf(invoicePath(id), invoiceFileName(no), "Simpan atau bagikan invoice PDF"); }
export async function printInvoicePdf(id: string, no: string) { await printPdf(invoicePath(id), invoiceFileName(no)); }
