"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ExpenseForm } from "./expense-form";

export function ExpenseCreateButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        Catat pengeluaran
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Catat pengeluaran"
        description="Pengeluaran langsung masuk ke laporan laba-rugi."
        size="lg"
      >
        <ExpenseForm onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </Modal>
    </>
  );
}
