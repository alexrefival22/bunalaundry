"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Power, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/http";
import { TreatmentForm, type TreatmentFormValues } from "./treatment-form";

type TreatmentActionTarget = TreatmentFormValues & { id: string };

/** Aksi per baris treatment: ubah, aktif/nonaktif, hapus. */
export function TreatmentActions({
  treatment,
  usageCount,
  canManage,
}: {
  treatment: TreatmentActionTarget;
  usageCount: number;
  canManage: boolean;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!canManage) return <span className="text-xs text-muted">—</span>;

  async function toggleActive() {
    setBusy(true);
    const result = await api.patch(`/api/treatments/${treatment.id}`, { active: !treatment.active });
    setBusy(false);
    if (!result.ok) {
      toastError("Gagal mengubah status treatment", result.message);
      return;
    }
    success(treatment.active ? "Treatment dinonaktifkan" : "Treatment diaktifkan", treatment.name);
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    const result = await api.del(`/api/treatments/${treatment.id}`);
    setBusy(false);
    setDeleteOpen(false);
    if (!result.ok) {
      toastError("Gagal menghapus treatment", result.message);
      return;
    }
    success("Treatment dihapus", treatment.name);
    router.refresh();
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setEditOpen(true)}
        title="Ubah treatment"
        aria-label={`Ubah ${treatment.name}`}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={toggleActive}
        loading={busy}
        title={treatment.active ? "Nonaktifkan treatment" : "Aktifkan treatment"}
        aria-label={`${treatment.active ? "Nonaktifkan" : "Aktifkan"} ${treatment.name}`}
      >
        <Power className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setDeleteOpen(true)}
        disabled={usageCount > 0}
        title={usageCount > 0 ? "Tidak bisa dihapus: sudah dipakai di pesanan" : "Hapus treatment"}
        aria-label={`Hapus ${treatment.name}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Ubah ${treatment.name}`}
        description="Perubahan harga hanya berlaku untuk pesanan baru."
        size="md"
      >
        <TreatmentForm
          initial={treatment}
          onDone={() => setEditOpen(false)}
          onCancel={() => setEditOpen(false)}
        />
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        title="Hapus treatment?"
        message={`${treatment.name} akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus"
        destructive
        loading={busy}
        onConfirm={remove}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}
