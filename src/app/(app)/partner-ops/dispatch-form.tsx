"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { fromWibInput, formatQty, toWibInput } from "@/lib/format";
import { api, describeFieldErrors } from "@/lib/http";
import { intakeStatusLabel } from "@/lib/constants";
import {
  PartnerItemEditor,
  draftFromOutstanding,
  emptyPartnerItem,
  toItemPayload,
  type PartnerItemDraft,
} from "./partner-item-editor";
import type { PartnerOptionLite } from "./intake-form";

type BatchOption = {
  id: string;
  receiptNo: string;
  status: string;
  outstandingQty: number;
};

type BatchDetailResponse = {
  lines: { itemName: string; unit: string; outstandingQty: number }[];
};

/** Form pengiriman: menyerahkan laundry yang sudah selesai ke partner. */
export function DispatchForm({
  partners,
  defaultIntakeBatchId,
  defaultPartnerId,
  onDone,
  onCancel,
}: {
  partners: PartnerOptionLite[];
  defaultIntakeBatchId?: string;
  defaultPartnerId?: string;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [partnerId, setPartnerId] = useState(defaultPartnerId ?? partners[0]?.id ?? "");
  const [batchId, setBatchId] = useState(defaultIntakeBatchId ?? "");
  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [dispatchedAt, setDispatchedAt] = useState(toWibInput(new Date()));
  const [receivedByName, setReceivedByName] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<PartnerItemDraft[]>([emptyPartnerItem()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!partnerId) {
      setBatches([]);
      return;
    }
    let active = true;
    setLoadingBatches(true);
    void api
      .get<{ rows: BatchOption[] }>(`/api/partner-ops/intake?partnerId=${partnerId}&pageSize=100`)
      .then((result) => {
        if (!active) return;
        setBatches(result.ok ? (result.data?.rows ?? []) : []);
      })
      .finally(() => {
        if (active) setLoadingBatches(false);
      });
    return () => {
      active = false;
    };
  }, [partnerId]);

  // Prefill otomatis bila form dibuka dari halaman batch intake tertentu.
  useEffect(() => {
    if (!defaultIntakeBatchId) return;
    void prefillFromBatch(defaultIntakeBatchId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultIntakeBatchId]);

  async function prefillFromBatch(id: string) {
    if (!id) return;
    const result = await api.get<BatchDetailResponse>(`/api/partner-ops/intake/${id}`);
    if (!result.ok) {
      toastError("Gagal memuat batch", result.message);
      return;
    }
    const lines = (result.data?.lines ?? []).filter((line) => line.outstandingQty > 0);
    if (lines.length > 0) setItems(lines.map(draftFromOutstanding));
  }

  function changePartner(next: string) {
    setPartnerId(next);
    setBatchId("");
    setItems([emptyPartnerItem()]);
  }

  async function changeBatch(next: string) {
    setBatchId(next);
    if (!next) {
      setItems([emptyPartnerItem()]);
      return;
    }
    await prefillFromBatch(next);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!partnerId) {
      setError("Partner wajib dipilih.");
      return;
    }

    const payload = toItemPayload(items);
    if (!payload.ok) {
      setError(payload.message);
      return;
    }

    setSaving(true);
    const result = await api.post<{ id: string; dispatchNo: string }>("/api/partner-ops/dispatch", {
      partnerId,
      intakeBatchId: batchId || null,
      dispatchedAt: fromWibInput(dispatchedAt)?.toISOString() ?? new Date().toISOString(),
      receivedByName: receivedByName.trim(),
      notes: notes.trim(),
      items: payload.items,
    });
    setSaving(false);

    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError("Gagal menyimpan pengiriman", result.message);
      return;
    }

    success("Pengiriman dicatat", result.data?.dispatchNo ?? "Batch pengiriman tersimpan.");
    onDone();
    router.refresh();
  }

  return (
<form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <FormGrid>
        <Field label="Partner" htmlFor="dispatch-partner" required>
          <Select
            id="dispatch-partner"
            value={partnerId}
            onChange={(event) => changePartner(event.target.value)}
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
        <Field
          label="Batch intake"
          htmlFor="dispatch-batch"
          hint={loadingBatches ? "Memuat batch…" : "Opsional. Bila dipilih, jumlah dikunci ke sisa intake."}
        >
          <Select
            id="dispatch-batch"
            value={batchId}
            onChange={(event) => void changeBatch(event.target.value)}
            disabled={loadingBatches || !partnerId}
          >
            <option value="">Tanpa batch intake</option>
            {batches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.receiptNo} · {intakeStatusLabel(batch.status)} · sisa {formatQty(batch.outstandingQty)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Waktu diserahkan (WIB)" htmlFor="dispatch-at" required>
          <Input
            id="dispatch-at"
            type="datetime-local"
            value={dispatchedAt}
            onChange={(event) => setDispatchedAt(event.target.value)}
            required
          />
        </Field>
        <Field label="Diterima oleh" htmlFor="dispatch-receiver" hint="Nama staf partner yang menerima.">
          <Input
            id="dispatch-receiver"
            value={receivedByName}
            onChange={(event) => setReceivedByName(event.target.value)}
            maxLength={120}
            placeholder="Nama penerima di partner"
          />
        </Field>
      </FormGrid>

      <PartnerItemEditor items={items} onChange={setItems} />

      <Field label="Catatan" htmlFor="dispatch-notes">
        <Textarea
          id="dispatch-notes"
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          maxLength={500}
          placeholder="Catatan pengiriman (opsional)."
        />
      </Field>

      <div className="flex justify-end gap-2 pt-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={saving}>
          Simpan pengiriman
        </Button>
      </div>
    </form>
  );
}