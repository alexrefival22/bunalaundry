"use client";

import { useState } from "react";
import { Target as TargetIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { TargetForm } from "./target-form";

export function TargetCreateButton({ canManage }: { canManage: boolean }) {
  const [open, setOpen] = useState(false);
  if (!canManage) return null;

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <TargetIcon className="h-4 w-4" />
        Tetapkan target
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Tetapkan target pendapatan"
        description="Satu target per tipe periode. Realisasi dihitung dari pembayaran masuk."
        size="lg"
      >
        <TargetForm onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </Modal>
    </>
  );
}
