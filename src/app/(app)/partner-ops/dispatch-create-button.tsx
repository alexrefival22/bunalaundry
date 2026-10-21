"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { DispatchForm } from "./dispatch-form";
import type { PartnerOptionLite } from "./intake-form";

/** Tombol + modal untuk mencatat pengiriman laundry kembali ke partner. */
export function DispatchCreateButton({
  partners,
  defaultIntakeBatchId,
  defaultPartnerId,
  label = "Pengiriman baru",
  size = "sm",
  variant = "primary",
}: {
  partners: PartnerOptionLite[];
  defaultIntakeBatchId?: string;
  defaultPartnerId?: string;
  label?: string;
  size?: "sm" | "md";
  variant?: "primary" | "secondary";
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button size={size} variant={variant} onClick={() => setOpen(true)} disabled={partners.length === 0}>
        <Send className="h-4 w-4" />
        {label}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Pengiriman ke partner"
        description="Catat item yang diserahkan kembali; sisa intake otomatis diperbarui."
        size="lg"
      >
        <DispatchForm
          partners={partners}
          defaultIntakeBatchId={defaultIntakeBatchId}
          defaultPartnerId={defaultPartnerId}
          onDone={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      </Modal>
    </>
  );
}