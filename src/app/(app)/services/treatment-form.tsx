"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CheckboxField, Field, FormError, FormGrid, Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api, describeFieldErrors } from "@/lib/http";

export type TreatmentFormValues = {
  id?: string;
  name: string;
  price: string;
  description: string;
  active: boolean;
};

export const EMPTY_TREATMENT: TreatmentFormValues = {
  name: "",
  price: "",
  description: "",
  active: true,
};

/** Form tambah/ubah treatment (tambahan per item, mis. pewangi). */
export function TreatmentForm({
  initial,
  onDone,
  onCancel,
}: {
  initial?: TreatmentFormValues;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [values, setValues] = useState<TreatmentFormValues>(initial ?? EMPTY_TREATMENT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(initial?.id);

  function set<K extends keyof TreatmentFormValues>(key: K, value: TreatmentFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      name: values.name.trim(),
      price: Number(values.price || 0),
      description: values.description.trim(),
      active: values.active,
    };

    const result = isEdit
      ? await api.patch<{ id: string }>(`/api/treatments/${initial?.id}`, payload)
      : await api.post<{ id: string }>("/api/treatments", payload);

    setSaving(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError(isEdit ? "Gagal memperbarui treatment" : "Gagal menambah treatment", result.message);
      return;
    }

    success(isEdit ? "Treatment diperbarui" : "Treatment ditambahkan", payload.name);
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <FormGrid>
        <Field label="Nama treatment" htmlFor="treatment-name" required>
          <Input
            id="treatment-name"
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder="Contoh: Pewangi Premium"
            autoComplete="off"
            minLength={2}
            maxLength={120}
            required
            autoFocus
          />
        </Field>
        <Field label="Harga (Rp)" htmlFor="treatment-price" required>
          <Input
            id="treatment-price"
            type="number"
            inputMode="numeric"
            min={0}
            step={500}
            value={values.price}
            onChange={(event) => set("price", event.target.value)}
            placeholder="5000"
            required
          />
        </Field>
      </FormGrid>

      <Field label="Deskripsi" htmlFor="treatment-description">
        <Textarea
          id="treatment-description"
          rows={2}
          value={values.description}
          onChange={(event) => set("description", event.target.value)}
          placeholder="Contoh: tambahan pewangi tahan lama."
          maxLength={300}
        />
      </Field>

      <CheckboxField
        label="Treatment aktif"
        description="Treatment nonaktif tidak muncul pada form pesanan."
        checked={values.active}
        onChange={(event) => set("active", event.target.checked)}
      />

      <div className="flex justify-end gap-2 pt-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={saving}>
          {isEdit ? "Simpan perubahan" : "Tambah treatment"}
        </Button>
      </div>
    </form>
  );
}
