"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { fromWibInput, toWibInput } from "@/lib/format";
import { api, describeFieldErrors } from "@/lib/http";
import {
  PartnerItemEditor,
  emptyPartnerItem,
  toItemPayload,
  type PartnerItemDraft,
} from "./partner-item-editor";

export type PartnerOptionLite = { id: string; name: string; code: string; itemTypes?: { id: string; name: string }[] };

/** Form intake: mencatat laundry mentah yang diterima dari partner. */
export function IntakeForm({
  partners,
  onDone,
  onCancel,
}: {
  partners: PartnerOptionLite[];
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [partnerId, setPartnerId] = useState(partners[0]?.id ?? "");
  const [receivedAt, setReceivedAt] = useState(toWibInput(new Date()));
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<PartnerItemDraft[]>([emptyPartnerItem()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!partnerId) {
      setError("Partner wajib dipilih.");
      return;
    }

    const payload = toItemPayload(items, { withWeight: true });
    if (!payload.ok) {
      setError(payload.message);
      return;
    }

    setSaving(true);
    const result = await api.post<{ id: string; receiptNo: string }>("/api/partner-ops/intake", {
      partnerId,
      receivedAt: fromWibInput(receivedAt)?.toISOString() ?? new Date().toISOString(),
      referenceNo: referenceNo.trim(),
      notes: notes.trim(),
      items: payload.items,
    });
    setSaving(false);

    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError("Gagal menyimpan intake", result.message);
      return;
    }

    success("Intake dicatat", result.data?.receiptNo ?? "Batch intake tersimpan.");
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <FormGrid>
        <Field label="Partner" htmlFor="intake-partner" required>
          <Select
            id="intake-partner"
            value={partnerId}
            onChange={(event) => { setPartnerId(event.target.value); setItems([emptyPartnerItem()]); }}
            required
          >
            <option value="">Pilih partner…</option>
            {partners.map((partner) => (
              <option key={partner.id} value={partner.id}>
                {partner.name} ({partner.code})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Waktu diterima (WIB)" htmlFor="intake-received" required>
          <Input
            id="intake-received"
            type="datetime-local"
            value={receivedAt}
            onChange={(event) => setReceivedAt(event.target.value)}
            required
          />
        </Field>
        <Field label="Nomor referensi partner" htmlFor="intake-ref" hint="Opsional, mis. nomor surat jalan partner.">
          <Input
            id="intake-ref"
            value={referenceNo}
            onChange={(event) => setReferenceNo(event.target.value)}
            maxLength={80}
            placeholder="SJ-2026-101"
          />
        </Field>
        <Field label="Catatan" htmlFor="intake-notes" hint="Opsional." className="sm:col-span-2">
          <Textarea
            id="intake-notes"
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={500}
            placeholder="Kondisi barang, permintaan khusus, dll."
          />
        </Field>
      </FormGrid>

      <PartnerItemEditor items={items} onChange={setItems} showWeight itemNames={partners.find((p) => p.id === partnerId)?.itemTypes?.map((row) => row.name) ?? []} />
      <p className="hint">Kelola jenis barang melalui Partner → Barang & kategori. Daftar barang mengikuti partner yang dipilih.</p>

      <div className="flex justify-end gap-2 pt-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={saving}>
          Simpan intake
        </Button>
      </div>
    </form>
  );
}