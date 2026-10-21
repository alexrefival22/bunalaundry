"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatQty } from "@/lib/format";
import { api, describeFieldErrors } from "@/lib/http";

/** Catat selisih rekonsiliasi untuk satu baris item pada batch intake. */
export function ReconcileAdjustButton({
  partnerId,
  intakeBatchId,
  receiptNo,
  categoryId,
  itemName,
  unit,
  outstandingQty,
}: {
  partnerId: string;
  intakeBatchId: string;
  receiptNo: string;
  categoryId: string | null;
  itemName: string;
  unit: string;
  outstandingQty: number;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const value = Number(quantity.replace(",", ".").trim());
    if (!Number.isFinite(value) || value === 0) {
      setError("Selisih harus diisi dan tidak boleh 0.");
      return;
    }

    setSaving(true);
    const result = await api.post("/api/partner-ops/reconcile", {
      partnerId,
      intakeBatchId,
      categoryId,
      itemName,
      quantity: value,
      reason: reason.trim(),
    });
    setSaving(false);

    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError("Gagal menyimpan penyesuaian", result.message);
      return;
    }

    success("Penyesuaian dicatat", `${itemName} · ${value > 0 ? "+" : ""}${formatQty(value)} ${unit}`);
    setOpen(false);
    setQuantity("");
    setReason("");
    router.refresh();
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        title="Catat selisih"
        aria-label={`Catat selisih untuk ${itemName}`}
      >
        <Scale className="h-3.5 w-3.5" />
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Penyesuaian rekonsiliasi"
        description={`${receiptNo} · sisa saat ini ${formatQty(outstandingQty)} ${unit}`}
        size="sm"
      >
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error ? <FormError>{error}</FormError> : null}

          <Field label="Item" htmlFor="reconcile-item">
            <Input id="reconcile-item" value={`${itemName} (${unit})`} readOnly disabled />
          </Field>

          <Field
            label="Selisih"
            htmlFor="reconcile-qty"
            required
            hint="Negatif untuk barang hilang/rusak, positif bila ada temuan tambahan."
          >
            <Input
              id="reconcile-qty"
              type="number"
              step="0.01"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              placeholder="-1"
              required
              autoFocus
            />
          </Field>

          <Field label="Alasan" htmlFor="reconcile-reason" required>
            <Textarea
              id="reconcile-reason"
              rows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={3}
              maxLength={240}
              placeholder="Contoh: 1 sprei hilang, dicatat sebagai kerugian partner."
              required
            />
          </Field>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              Simpan penyesuaian
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}