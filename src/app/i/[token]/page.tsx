import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/invoice/invoice-document";
import { getInvoiceView } from "@/lib/invoices";
import { verifyInvoiceToken } from "@/lib/signed-link";
import { PrintButton } from "./print-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Invoice",
  robots: { index: false, follow: false },
};

/**
 * Halaman invoice publik (tanpa login).
 * Token ditandatangani dengan SESSION_SECRET sehingga hanya invoice yang
 * dibagikan pemilik tautan yang bisa dibuka, dan tidak dapat dienumerasi.
 */
export default async function PublicInvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invoiceId = verifyInvoiceToken(decodeURIComponent(token ?? ""));
  if (!invoiceId) notFound();

  const view = await getInvoiceView(invoiceId);
  if (!view || !view.snapshot) notFound();

  return (
    <div className="min-h-screen px-3 py-6 print:p-0">
      <div className="mx-auto mb-3 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-xs text-muted">
          Invoice {view.invoice.invoiceNo} · dokumen resmi {view.snapshot.business.name}
        </p>
        <PrintButton />
      </div>

      <InvoiceDocument snapshot={view.snapshot} live={view.live} />

      <p className="mx-auto mt-4 max-w-[210mm] text-center text-[11px] text-muted print:hidden">
        Tautan ini bersifat pribadi. Jangan bagikan ke pihak lain.
      </p>
    </div>
  );
}
