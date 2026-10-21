"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CheckboxField, Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { SERVICE_CATEGORIES, UNITS } from "@/lib/constants";
import { api, describeFieldErrors } from "@/lib/http";

export type ServiceFormValues = {
  id?: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  price: string;
  estimatedHours: string;
  description: string;
  active: boolean;
};

export const EMPTY_SERVICE: ServiceFormValues = {
  code: "",
  name: "",
  category: "Cuci",
  unit: "KG",
  price: "",
  estimatedHours: "48",
  description: "",
  active: true,
};

/** Form tambah/ubah layanan. Ditampilkan di dalam modal. */
export function ServiceForm({
  initial,
  categories,
  onDone,
  onCancel,
}: {
  initial?: ServiceFormValues;
  categories: string[];
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [values, setValues] = useState<ServiceFormValues>(initial ?? EMPTY_SERVICE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(initial?.id);

  function set<K extends keyof ServiceFormValues>(key: K, value: ServiceFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      code: values.code.trim() ? values.code.trim().toUpperCase() : null,
      name: values.name.trim(),
      category: values.category.trim(),
      unit: values.unit,
      price: Number(values.price || 0),
      estimatedHours: Number(values.estimatedHours || 0),
      description: values.description.trim(),
      active: values.active,
    };

    const result = isEdit
      ? await api.patch<{ id: string }>(`/api/services/${initial?.id}`, payload)
      : await api.post<{ id: string }>("/api/services", payload);

    setSaving(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError(isEdit ? "Gagal memperbarui layanan" : "Gagal menambah layanan", result.message);
      return;
    }

    success(isEdit ? "Layanan diperbarui" : "Layanan ditambahkan", payload.name);
    onDone();
    router.refresh();
  }

  const categoryOptions = Array.from(new Set([...SERVICE_CATEGORIES, ...categories]));

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <FormGrid>
        <Field label="Nama layanan" htmlFor="service-name" required>
          <Input
            id="service-name"
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder="Contoh: Cuci Setrika"
            autoComplete="off"
            minLength={2}
            maxLength={120}
            required
            autoFocus
          />
        </Field>
        <Field label="Kode" htmlFor="service-code" hint="Kosongkan agar dibuat otomatis dari nama.">
          <Input
            id="service-code"
            value={values.code}
            onChange={(event) => set("code", event.target.value.toUpperCase())}
            placeholder="CUCI-SETRIKA"
            autoComplete="off"
            maxLength={32}
            className="font-mono"
          />
        </Field>
        <Field label="Kategori" htmlFor="service-category" required>
          <Input
            id="service-category"
            list="service-category-options"
            value={values.category}
            onChange={(event) => set("category", event.target.value)}
            placeholder="Cuci"
            maxLength={60}
            required
          />
          <datalist id="service-category-options">
            {categoryOptions.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </Field>
        <Field label="Satuan" htmlFor="service-unit" required>
          <Select id="service-unit" value={values.unit} onChange={(event) => set("unit", event.target.value)}>
            {UNITS.map((unit) => (
              <option key={unit.value} value={unit.value}>
                {unit.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Harga per satuan (Rp)" htmlFor="service-price" required>
          <Input
            id="service-price"
            type="number"
            inputMode="numeric"
            min={0}
            step={500}
            value={values.price}
            onChange={(event) => set("price", event.target.value)}
            placeholder="10000"
            required
          />
        </Field>
        <Field label="Estimasi selesai (jam)" htmlFor="service-hours" required>
          <Input
            id="service-hours"
            type="number"
            inputMode="numeric"
            min={1}
            max={720}
            value={values.estimatedHours}
            onChange={(event) => set("estimatedHours", event.target.value)}
            required
          />
        </Field>
      </FormGrid>

      <Field label="Deskripsi" htmlFor="service-description">
        <Textarea
          id="service-description"
          rows={2}
          value={values.description}
          onChange={(event) => set("description", event.target.value)}
          placeholder="Contoh: Cuci, kering, lipat rapi."
          maxLength={300}
        />
      </Field>

      <CheckboxField
        label="Layanan aktif"
        description="Layanan nonaktif tidak muncul pada form pesanan."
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
          {isEdit ? "Simpan perubahan" : "Tambah layanan"}
        </Button>
      </div>
    </form>
  );
}

