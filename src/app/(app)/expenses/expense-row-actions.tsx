"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatIDR } from "@/lib/format";
import { api } from "@/lib/http";

/** Hapus pengeluaran (mis. salah input). Tercatat di audit log. */
export function ExpenseRowActions({
  expense,
}: {
  expense: { id: string; description: string; amount: number };
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    const result = await api.del(`/api/expenses/${expense.id}`);
    setBusy(false);
    setOpen(false);
    if (!result.ok) {
      toastError("Gagal menghapus pengeluaran", result.message);
      return;
    }
    success("Pengeluaran dihapus", expense.description);
    router.refresh();
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        title="Hapus pengeluaran"
        aria-label={`Hapus ${expense.description}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
      <ConfirmDialog
        open={open}
        title="Hapus pengeluaran?"
        message={`${expense.description} (${formatIDR(expense.amount)}) akan dihapus permanen.`}
        confirmLabel="Hapus"
        destructive
        loading={busy}
        onConfirm={remove}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
