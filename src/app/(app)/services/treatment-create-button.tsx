"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { TreatmentForm } from "./treatment-form";

export function TreatmentCreateButton({ canManage }: { canManage: boolean }) {
  const [open, setOpen] = useState(false);
  if (!canManage) return null;

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        Treatment baru
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Treatment baru"
        description="Treatment adalah tambahan opsional pada item pesanan."
        size="md"
      >
        <TreatmentForm onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </Modal>
    </>
  );
}
