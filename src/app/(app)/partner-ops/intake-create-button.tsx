"use client";

import { useState } from "react";
import { PackagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { IntakeForm, type PartnerOptionLite } from "./intake-form";

/** Tombol + modal untuk mencatat batch intake baru. */
export function IntakeCreateButton({ partners }: { partners: PartnerOptionLite[] }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} disabled={partners.length === 0}>
        <PackagePlus className="h-4 w-4" />
        Intake baru
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Intake laundry partner"
        description="Catat item yang diterima dari partner; nomor intake dibuat otomatis."
        size="lg"
      >
        <IntakeForm partners={partners} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </Modal>
    </>
  );
}