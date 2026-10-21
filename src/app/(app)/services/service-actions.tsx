"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Power, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/http";
import { ServiceForm, type ServiceFormValues } from "./service-form";

type ServiceActionTarget = ServiceFormValues & { id: string; code: string };

/** Aksi per baris layanan: ubah, aktif/nonaktif, hapus. */
export function ServiceActions({
  service,
  categories,
  orderItemCount,
  canManage,
}: {
  service: ServiceActionTarget;
  categories: string[];
  orderItemCount: number;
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
    const result = await api.patch(`/api/services/${service.id}`, { active: !service.active });
    setBusy(false);
    if (!result.ok) {
      toastError("Gagal mengubah status layanan", result.message);
      return;
    }
    success(service.active ? "Layanan dinonaktifkan" : "Layanan diaktifkan", service.name);
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    const result = await api.del(`/api/services/${service.id}`);
    setBusy(false);
    setDeleteOpen(false);
    if (!result.ok) {
      toastError("Gagal menghapus layanan", result.message);
      return;
    }
    success("Layanan dihapus", service.name);
    router.refresh();
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setEditOpen(true)}
        title="Ubah layanan"
        aria-label={`Ubah ${service.name}`}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={toggleActive}
        loading={busy}
        title={service.active ? "Nonaktifkan layanan" : "Aktifkan layanan"}
        aria-label={`${service.active ? "Nonaktifkan" : "Aktifkan"} ${service.name}`}
      >
        <Power className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setDeleteOpen(true)}
        disabled={orderItemCount > 0}
        title={orderItemCount > 0 ? "Tidak bisa dihapus: sudah dipakai di pesanan" : "Hapus layanan"}
        aria-label={`Hapus ${service.name}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Ubah ${service.name}`}
        description={`Kode layanan ${service.code}`}
        size="lg"
      >
        <ServiceForm
          initial={service}
          categories={categories}
          onDone={() => setEditOpen(false)}
          onCancel={() => setEditOpen(false)}
        />
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        title="Hapus layanan?"
        message={`${service.name} akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus"
        destructive
        loading={busy}
        onConfirm={remove}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}
