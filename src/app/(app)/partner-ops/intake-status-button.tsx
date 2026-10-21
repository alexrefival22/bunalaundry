"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/http";

/** Tandai batch intake mulai dikerjakan (RECEIVED → PROCESSING). */
export function IntakeStatusButton({
  batchId,
  receiptNo,
  label = "Mulai proses",
}: {
  batchId: string;
  receiptNo: string;
  label?: string;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    const result = await api.patch(`/api/partner-ops/intake/${batchId}`);
    setBusy(false);
    setOpen(false);
    if (!result.ok) {
      toastError("Gagal memperbarui batch", result.message);
      return;
    }
    success("Batch mulai diproses", receiptNo);
    router.refresh();
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <PlayCircle className="h-3.5 w-3.5" />
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        title="Mulai proses batch ini?"
        message={`Status batch ${receiptNo} berubah menjadi "Sedang Diproses".`}
        confirmLabel="Mulai proses"
        loading={busy}
        onConfirm={start}
        onClose={() => setOpen(false)}
      />
    </>
  );
}