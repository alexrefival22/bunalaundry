"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { wibDateKey, wibMonthKey, wibYearKey, formatIDR } from "@/lib/format";
import { api, describeFieldErrors } from "@/lib/http";

type PeriodType = "DAILY" | "MONTHLY" | "YEARLY";

export type TargetFormValues = {
  id?: string;
  periodType: PeriodType;
  periodKey: string;
  amount: string;
  note: string;
};

function defaultKey(periodType: PeriodType): string {
  if (periodType === "DAILY") return wibDateKey();
  if (periodType === "YEARLY") return wibYearKey();
  return wibMonthKey();
}

export function emptyTarget(): TargetFormValues {
  return { periodType: "MONTHLY", periodKey: defaultKey("MONTHLY"), amount: "", note: "" };
}

export function TargetForm({
  initial,
  onDone,
  onCancel,
}: {
  initial?: TargetFormValues;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [values, setValues] = useState<TargetFormValues>(initial ?? emptyTarget);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(initial?.id);

  function set<K extends keyof TargetFormValues>(key: K, value: TargetFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const amount = Number(values.amount.replace(/[^\d]/g, ""));
    const result = isEdit
      ? await api.patch<{ id: string }>(`/api/targets/${initial?.id}`, {
          amount,
          note: values.note.trim(),
        })
      : await api.post<{ id: string }>("/api/targets", {
          periodType: values.periodType,
          periodKey: values.periodKey.trim(),
          amount,
          note: values.note.trim(),
        });

    setSaving(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError(isEdit ? "Gagal memperbarui target" : "Gagal menyimpan target", result.message);
      return;
    }

    success(isEdit ? "Target diperbarui" : "Target ditetapkan", `${values.periodKey} · ${formatIDR(amount)}`);
    onDone();
    router.refresh();
  }

  const keyHint =
    values.periodType === "DAILY"
      ? "Format YYYY-MM-DD, contoh 2026-10-21."
      : values.periodType === "MONTHLY"
        ? "Format YYYY-MM, contoh 2026-10."
        : "Format YYYY, contoh 2026.";

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <FormGrid>
        <Field
          label="Tipe periode"
          htmlFor="target-type"
          required
          hint={isEdit ? "Tipe & periode tidak dapat diubah setelah dibuat." : undefined}
        >
          <Select
            id="target-type"
            value={values.periodType}
            onChange={(event) => {
              const next = event.target.value as PeriodType;
              setValues((current) => ({
                ...current,
                periodType: next,
                periodKey: isEdit ? current.periodKey : defaultKey(next),
              }));
            }}
            disabled={isEdit}
          >
            <option value="DAILY">Harian</option>
            <option value="MONTHLY">Bulanan</option>
            <option value="YEARLY">Tahunan</option>
          </Select>
        </Field>
        <Field label="Periode" htmlFor="target-key" required hint={keyHint}>
          <Input
            id="target-key"
            value={values.periodKey}
            onChange={(event) => set("periodKey", event.target.value)}
            maxLength={10}
            required
            disabled={isEdit}
            autoComplete="off"
          />
        </Field>
        <Field label="Target pendapatan (Rp)" htmlFor="target-amount" required>
          <Input
            id="target-amount"
            type="number"
            min={0}
            step={100000}
            value={values.amount}
            onChange={(event) => set("amount", event.target.value)}
            required
            autoFocus
            placeholder="15000000"
          />
        </Field>
      </FormGrid>

      <Field label="Catatan" htmlFor="target-note" hint="Opsional, mis. target musim ramai.">
        <Textarea
          id="target-note"
          rows={2}
          value={values.note}
          onChange={(event) => set("note", event.target.value)}
          maxLength={240}
        />
      </Field>

      <div className="flex justify-end gap-2 pt-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={saving}>
          {isEdit ? "Simpan perubahan" : "Tetapkan target"}
        </Button>
      </div>
    </form>
  );
}
