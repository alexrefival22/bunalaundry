"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Power, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/http";
import { CustomerForm, type CustomerFormValues } from "./customer-form";

type CustomerActionTarget = CustomerFormValues & { id: string; code: string };

/** Row-level actions: edit, activate/deactivate and delete. */
export function CustomerActions({
  customer,
  orderCount,
  canManage,
}: {
  customer: CustomerActionTarget;
  orderCount: number;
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
    const result = await api.patch(`/api/customers/${customer.id}`, { active: !customer.active });
    setBusy(false);
    if (!result.ok) {
      toastError("Gagal mengubah status", result.message);
      return;
    }
    success(customer.active ? "Pelanggan dinonaktifkan" : "Pelanggan diaktifkan", customer.name);
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    const result = await api.del(`/api/customers/${customer.id}`);
    setBusy(false);
    setDeleteOpen(false);
    if (!result.ok) {
      toastError("Gagal menghapus pelanggan", result.message);
      return;
    }
    success("Pelanggan dihapus", customer.name);
    router.refresh();
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setEditOpen(true)}
        title="Ubah pelanggan"
        aria-label={`Ubah ${customer.name}`}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={toggleActive}
        loading={busy}
        title={customer.active ? "Nonaktifkan pelanggan" : "Aktifkan pelanggan"}
        aria-label={`${customer.active ? "Nonaktifkan" : "Aktifkan"} ${customer.name}`}
      >
        <Power className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setDeleteOpen(true)}
        disabled={orderCount > 0}
        title={orderCount > 0 ? "Tidak bisa dihapus: sudah punya pesanan" : "Hapus pelanggan"}
        aria-label={`Hapus ${customer.name}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Ubah ${customer.name}`}
        description={`Kode pelanggan ${customer.code}`}
        size="lg"
      >
        <CustomerForm initial={customer} onDone={() => setEditOpen(false)} onCancel={() => setEditOpen(false)} />
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        title="Hapus pelanggan?"
        message={`${customer.name} akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus"
        destructive
        loading={busy}
        onConfirm={remove}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}