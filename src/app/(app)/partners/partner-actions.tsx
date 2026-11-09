"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/http";
import { PartnerCatalog } from "./partner-catalog";
import { PartnerForm, type PartnerFormValues } from "./partner-form";

/** Aksi per baris: ubah data dan aktif/nonaktifkan partner. */
export function PartnerActions({
  partner,
  canManage,
}: {
  partner: PartnerFormValues & { id: string };
  canManage: boolean;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [toggleOpen, setToggleOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!canManage) return <span className="text-xs text-muted">—</span>;

  async function toggleStatus() {
    setBusy(true);
    const result = await api.patch(`/api/partners/${partner.id}`, {
      status: partner.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
    });
    setBusy(false);
    setToggleOpen(false);
    if (!result.ok) {
      toastError("Gagal mengubah status partner", result.message);
      return;
    }
    success(partner.status === "ACTIVE" ? "Partner dinonaktifkan" : "Partner diaktifkan", partner.name);
    router.refresh();
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button variant="secondary" size="sm" onClick={() => setCatalogOpen(true)}>Barang & kategori</Button>
      <Modal open={catalogOpen} onClose={() => setCatalogOpen(false)} title={`Barang & kategori · ${partner.name}`} size="lg"><PartnerCatalog partnerId={partner.id} /></Modal>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setEditOpen(true)}
        title="Ubah partner"
        aria-label={`Ubah ${partner.name}`}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setToggleOpen(true)}
        title={partner.status === "ACTIVE" ? "Nonaktifkan partner" : "Aktifkan partner"}
        aria-label={`${partner.status === "ACTIVE" ? "Nonaktifkan" : "Aktifkan"} ${partner.name}`}
      >
        <Power className="h-3.5 w-3.5" />
      </Button>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Ubah ${partner.name}`}
        description="Perubahan harga khusus dan termin berlaku untuk transaksi berikutnya."
        size="lg"
      >
        <PartnerForm initial={partner} onDone={() => setEditOpen(false)} onCancel={() => setEditOpen(false)} />
      </Modal>

      <ConfirmDialog
        open={toggleOpen}
        title={partner.status === "ACTIVE" ? "Nonaktifkan partner?" : "Aktifkan partner?"}
        message={
          partner.status === "ACTIVE"
            ? `${partner.name} tidak akan muncul di pilihan partner baru. Riwayat pesanan tetap tersimpan. Partner dengan tagihan belum lunas tidak dapat dinonaktifkan.`
            : `${partner.name} akan kembali tersedia di pilihan partner dan portal.`
        }
        confirmLabel={partner.status === "ACTIVE" ? "Nonaktifkan" : "Aktifkan"}
        destructive={partner.status === "ACTIVE"}
        loading={busy}
        onConfirm={toggleStatus}
        onClose={() => setToggleOpen(false)}
      />
    </div>
  );
}
