"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { CustomerForm } from "./customer-form";

export function CustomerCreateButton({ canManage }: { canManage: boolean }) {
  const [open, setOpen] = useState(false);
  if (!canManage) return null;

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        Pelanggan baru
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Pelanggan baru"
        description="Data pelanggan retail untuk pesanan antar-jemput."
        size="lg"
      >
        <CustomerForm onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </Modal>
    </>
  );
}