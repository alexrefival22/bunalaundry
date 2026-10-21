"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ServiceForm } from "./service-form";

export function ServiceCreateButton({
  canManage,
  categories,
}: {
  canManage: boolean;
  categories: string[];
}) {
  const [open, setOpen] = useState(false);
  if (!canManage) return null;

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        Layanan baru
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Layanan baru"
        description="Tambahkan layanan beserta harga dan estimasi pengerjaannya."
        size="lg"
      >
        <ServiceForm
          categories={categories}
          onDone={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      </Modal>
    </>
  );
}
