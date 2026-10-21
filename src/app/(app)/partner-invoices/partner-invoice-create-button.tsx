"use client";

import { useState } from "react";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { PartnerInvoiceForm } from "./partner-invoice-form";

/** Tombol + modal penerbitan invoice rekap partner. */
export function PartnerInvoiceCreateButton({
  partners,
}: {
  partners: { id: string; name: string; code: string }[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} disabled={partners.length === 0}>
        <FilePlus2 className="h-4 w-4" />
        Invoice baru
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Terbitkan invoice partner"
        description="Pilih periode dan pesanan partner yang belum ditagihkan."
        size="lg"
      >
        <PartnerInvoiceForm partners={partners} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </Modal>
    </>
  );
}