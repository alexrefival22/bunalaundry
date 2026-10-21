"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { api, describeFieldErrors } from "@/lib/http";

/** Menerbitkan invoice untuk pesanan ini, lalu membuka dokumennya. */
export function InvoiceButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [busy, setBusy] = useState(false);

  async function issue() {
    setBusy(true);
    const result = await api.post<{ invoiceId: string; invoiceNo: string }>(
      `/api/orders/${orderId}/invoice`,
      { sendNotification: false },
    );
    setBusy(false);

    if (!result.ok) {
      toastError("Gagal membuat invoice", describeFieldErrors(result.details) ?? result.message);
      return;
    }

    success("Invoice diterbitkan", result.data.invoiceNo);
    router.push(`/invoices/${result.data.invoiceId}`);
  }

  return (
    <Button variant="secondary" size="sm" onClick={issue} loading={busy}>
      {busy ? null : <FileText className="h-4 w-4" />}
      Buat invoice
    </Button>
  );
}
