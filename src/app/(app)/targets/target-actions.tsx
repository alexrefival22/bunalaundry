"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatIDR } from "@/lib/format";
import { api } from "@/lib/http";
import { TargetForm, type TargetFormValues } from "./target-form";

export function TargetActions({
  target,
  canManage,
}: {
  target: { id: string; periodType: "DAILY" | "MONTHLY" | "YEARLY"; periodKey: string; amount: number; note: string };
  canManage: boolean;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!canManage) return <span className="text-xs text-muted">—</span>;

  async function remove() {
    setBusy(true);
    const result = await api.del(`/api/targets/${target.id}`);
    setBusy(false);
    setDeleteOpen(false);
    if (!result.ok) {
      toastError("Gagal menghapus target", result.message);
      return;
    }
    success("Target dihapus", target.periodKey);
    router.refresh();
  }

  const initial: TargetFormValues = {
    id: target.id,
    periodType: target.periodType,
    periodKey: target.periodKey,
    amount: String(target.amount),
    note: target.note,
  };

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setEditOpen(true)}
        title="Ubah target"
        aria-label={`Ubah target ${target.periodKey}`}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setDeleteOpen(true)}
        title="Hapus target"
        aria-label={`Hapus target ${target.periodKey}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Ubah target ${target.periodKey}`}
        description="Tipe dan periode target tidak dapat diubah."
      >
        <TargetForm initial={initial} onDone={() => setEditOpen(false)} onCancel={() => setEditOpen(false)} />
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        title="Hapus target?"
        message={`Target ${target.periodKey} sebesar ${formatIDR(target.amount)} akan dihapus. Realisasi pembayaran tidak terpengaruh.`}
        confirmLabel="Hapus"
        destructive
        loading={busy}
        onConfirm={remove}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}
