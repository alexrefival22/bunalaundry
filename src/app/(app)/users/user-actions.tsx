"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import type { Role } from "@/lib/constants";
import { api } from "@/lib/http";
import type { PartnerOption } from "@/lib/partners";
import { UserForm, type UserFormValues } from "./user-form";

/** Aksi per baris: ubah data dan aktif/nonaktifkan akun. */
export function UserActions({
  user,
  partners,
  actorRole,
  isSelf,
}: {
  user: Omit<UserFormValues, "password"> & { id: string };
  partners: PartnerOption[];
  actorRole: Role;
  isSelf: boolean;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [toggleOpen, setToggleOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function toggleActive() {
    setBusy(true);
    const result = await api.patch(`/api/users/${user.id}`, {
      name: user.name,
      role: user.role,
      partnerId: user.partnerId || null,
      active: !user.active,
    });
    setBusy(false);
    setToggleOpen(false);
    if (!result.ok) {
      toastError("Gagal mengubah status akun", result.message);
      return;
    }
    success(user.active ? "Akun dinonaktifkan" : "Akun diaktifkan", user.name);
    router.refresh();
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setEditOpen(true)}
        title="Ubah pengguna"
        aria-label={`Ubah ${user.name}`}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setToggleOpen(true)}
        disabled={isSelf}
        title={
          isSelf
            ? "Tidak bisa menonaktifkan akun sendiri"
            : user.active
              ? "Nonaktifkan akun"
              : "Aktifkan akun"
        }
        aria-label={`${user.active ? "Nonaktifkan" : "Aktifkan"} ${user.name}`}
      >
        <Power className="h-3.5 w-3.5" />
      </Button>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Ubah ${user.name}`}
        description={user.email}
        size="lg"
      >
        <UserForm
          initial={{ ...user, password: "" }}
          partners={partners}
          actorRole={actorRole}
          onDone={() => setEditOpen(false)}
          onCancel={() => setEditOpen(false)}
        />
      </Modal>

      <ConfirmDialog
        open={toggleOpen}
        title={user.active ? "Nonaktifkan akun?" : "Aktifkan akun?"}
        message={
          user.active
            ? `${user.name} tidak akan bisa login lagi dan semua sesinya dihapus.`
            : `${user.name} akan bisa login kembali dengan password yang sama.`
        }
        confirmLabel={user.active ? "Nonaktifkan" : "Aktifkan"}
        destructive={user.active}
        loading={busy}
        onConfirm={toggleActive}
        onClose={() => setToggleOpen(false)}
      />
    </div>
  );
}
