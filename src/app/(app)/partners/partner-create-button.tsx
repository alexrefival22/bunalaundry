"use client";

import { useState } from "react";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { PartnerForm } from "./partner-form";

export function PartnerCreateButton({ canManage }: { canManage: boolean }) {
  const [open, setOpen] = useState(false);
  if (!canManage) return null;

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Building2 className="h-4 w-4" />
        Tambah partner
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Tambah partner"
        description="Kode partner dibuat otomatis (PTR-0001)."
        size="lg"
      >
        <PartnerForm onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </Modal>
    </>
  );
}
