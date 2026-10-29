"use client";

import { useState } from "react";
import { Copy, Download, MessageCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/http";

type SendResponse = { notification: { status: string; error?: string } | null };

/** Aksi dokumen invoice: cetak, salin tautan publik, kirim WhatsApp. */
export function InvoiceToolbar({
  invoiceId,
  publicUrl,
  canSend,
}: {
  invoiceId: string;
  publicUrl: string;
  canSend: boolean;
}) {
  const { success, error: toastError } = useToast();
  const [sending, setSending] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      success("Tautan disalin", publicUrl);
    } catch {
      toastError("Gagal menyalin", "Salin tautan secara manual dari kotak di bawah.");
    }
  }

  async function sendInvoice() {
    setSending(true);
    const result = await api.post<SendResponse>(`/api/invoices/${invoiceId}/send`);
    setSending(false);
    if (!result.ok) {
      toastError("Gagal mengirim invoice", result.message);
      return;
    }
    const status = result.data?.notification?.status;
    if (status === "SENT") {
      success("Invoice terkirim", "Tautan invoice dikirim melalui WhatsApp.");
    } else if (status === "PENDING" || status === "QUEUED") {
      success("Pesan masuk antrean", "Pantau status di riwayat WhatsApp.");
    } else if (status === "UNKNOWN" || status === "UNCERTAIN") {
      toastError("Hasil belum pasti", "Jangan kirim ulang. Periksa status gateway terlebih dahulu.");
    } else if (status === "SIMULATED") {
      success("Mode simulasi", "Pesan tercatat di riwayat notifikasi tanpa dikirim.");
    } else {
      toastError("Invoice tidak terkirim", result.data?.notification?.error ?? "Periksa konfigurasi WhatsApp.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" onClick={() => window.print()}>
        <Printer className="h-4 w-4" />
        Cetak
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          window.location.href = `/api/invoices/${invoiceId}/pdf`;
        }}
      >
        <Download className="h-4 w-4" />
        Unduh PDF
      </Button>
      <Button variant="secondary" size="sm" onClick={copyLink}>
        <Copy className="h-4 w-4" />
        Salin tautan
      </Button>
      {canSend ? (
        <Button size="sm" onClick={sendInvoice} loading={sending}>
          {sending ? null : <MessageCircle className="h-4 w-4" />}
          Kirim WhatsApp
        </Button>
      ) : null}
    </div>
  );
}
