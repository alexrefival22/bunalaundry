"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { Role } from "@/lib/constants";
import type { PartnerOption } from "@/lib/partners";
import { UserForm } from "./user-form";

export function UserCreateButton({ partners, actorRole }: { partners: PartnerOption[]; actorRole: Role }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <UserPlus className="h-4 w-4" />
        Tambah pengguna
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Tambah pengguna"
        description="Akun baru langsung dapat login setelah disimpan."
        size="lg"
      >
        <UserForm
          partners={partners}
          actorRole={actorRole}
          onDone={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      </Modal>
    </>
  );
}
