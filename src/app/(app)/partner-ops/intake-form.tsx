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

export type IntakeInitial = {
  id: string; revision: string; canEditItems: boolean; reason: string | null;
  partnerId: string; receivedAt: string; referenceNo: string | null; notes: string | null;
  items: { itemName: string; quantity: number; unit: string; weightKg: number | null; condition: string | null; note: string | null; categoryId?: string | null }[];
};

/** Form intake: mencatat laundry mentah yang diterima dari partner. */
export function IntakeForm({
  partners,
  onDone,
  onCancel,
  initial,
}: {
  partners: PartnerOptionLite[];
  onDone: () => void;
  onCancel?: () => void;
  initial?: IntakeInitial;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [partnerId, setPartnerId] = useState(initial?.partnerId ?? partners[0]?.id ?? "");
  const [receivedAt, setReceivedAt] = useState(toWibInput(initial ? new Date(initial.receivedAt) : new Date()));
  const [referenceNo, setReferenceNo] = useState(initial?.referenceNo ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [items, setItems] = useState<PartnerItemDraft[]>(initial ? initial.items.map((item) => ({ itemName: item.itemName, quantity: String(item.quantity), unit: item.unit.toUpperCase(), weightKg: item.weightKg == null ? "" : String(item.weightKg), condition: item.condition ?? "", note: item.note ?? "" })) : [emptyPartnerItem()]);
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
    const result = await (initial ? api.put : api.post)<{ id: string; receiptNo?: string }>(initial ? `/api/partner-ops/intake/${initial.id}` : "/api/partner-ops/intake", {
      expectedRevision: initial?.revision,
      partnerId,
      receivedAt: initial && !initial.canEditItems ? initial.receivedAt : fromWibInput(receivedAt)?.toISOString() ?? new Date().toISOString(),
      referenceNo: referenceNo.trim(),
      notes: notes.trim(),
      items: initial && !initial.canEditItems ? initial.items : payload.items,
    });
    setSaving(false);

    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError("Gagal menyimpan intake", result.message);
      return;
    }

    success(initial ? "Intake diperbarui" : "Intake dicatat", result.data?.receiptNo ?? "Batch intake tersimpan.");
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      {initial?.reason && <p className="hint">{initial.reason}</p>}
      <FormGrid>
        <Field label="Partner" htmlFor="intake-partner" required>
          <Select
            id="intake-partner"
            disabled={initial && !initial.canEditItems}
            value={partnerId}
            onChange={(event) => { setPartnerId(event.target.value); setItems([emptyPartnerItem()]); }}
            required
          >
            <option value="">Pilih partner…</option>
            {initial && !partners.some((p) => p.id === initial.partnerId) && <option value={initial.partnerId}>Partner tersimpan (nonaktif)</option>}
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
            disabled={initial && !initial.canEditItems}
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

      <fieldset disabled={initial && !initial.canEditItems}><PartnerItemEditor items={items} onChange={setItems} showWeight itemNames={[...new Set([...(partners.find((p) => p.id === partnerId)?.itemTypes?.map((row) => row.name) ?? []), ...(initial?.partnerId === partnerId ? initial.items.map((item) => item.itemName) : [])])]} /></fieldset>
      <p className="hint">Kelola jenis barang melalui Partner → Barang & kategori. Daftar barang mengikuti partner yang dipilih.</p>

      <div className="flex justify-end gap-2 pt-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={saving}>
          {initial ? "Simpan perubahan" : "Simpan intake"}
        </Button>
      </div>
    </form>
  );
}