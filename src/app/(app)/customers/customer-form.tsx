"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CheckboxField, Field, FormError, FormGrid, Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api, describeFieldErrors } from "@/lib/http";

export type CustomerFormValues = {
  id?: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  active: boolean;
};

export const EMPTY_CUSTOMER: CustomerFormValues = {
  name: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
  active: true,
};

/** Create/edit form for a customer. Rendered inside a modal. */
export function CustomerForm({
  initial,
  onDone,
  onCancel,
}: {
  initial?: CustomerFormValues;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [values, setValues] = useState<CustomerFormValues>(initial ?? EMPTY_CUSTOMER);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(initial?.id);

  function set<K extends keyof CustomerFormValues>(key: K, value: CustomerFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      name: values.name.trim(),
      phone: values.phone.trim(),
      email: values.email.trim(),
      address: values.address.trim(),
      notes: values.notes.trim(),
      active: values.active,
    };

    const result = isEdit
      ? await api.patch<{ id: string }>(`/api/customers/${initial?.id}`, payload)
      : await api.post<{ id: string }>("/api/customers", payload);

    setSaving(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError(isEdit ? "Gagal memperbarui pelanggan" : "Gagal menambah pelanggan", result.message);
      return;
    }

    success(isEdit ? "Pelanggan diperbarui" : "Pelanggan ditambahkan", payload.name);
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <FormGrid>
        <Field label="Nama pelanggan" htmlFor="customer-name" required>
          <Input
            id="customer-name"
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder="Contoh: Ibu Sari"
            autoComplete="off"
            minLength={2}
            maxLength={120}
            required
            autoFocus
          />
        </Field>
        <Field label="Nomor telepon" htmlFor="customer-phone" hint="Dipakai untuk notifikasi WhatsApp.">
          <Input
            id="customer-phone"
            value={values.phone}
            onChange={(event) => set("phone", event.target.value)}
            placeholder="0812xxxxxxx"
            inputMode="tel"
            autoComplete="off"
            maxLength={24}
          />
        </Field>
        <Field label="Email" htmlFor="customer-email">
          <Input
            id="customer-email"
            type="email"
            value={values.email}
            onChange={(event) => set("email", event.target.value)}
            placeholder="nama@email.com"
            autoComplete="off"
            maxLength={160}
          />
        </Field>
        <div className="flex items-end pb-1.5">
          <CheckboxField
            label="Pelanggan aktif"
            description="Nonaktifkan bila pelanggan sudah tidak berlangganan."
            checked={values.active}
            onChange={(event) => set("active", event.target.checked)}
          />
        </div>
      </FormGrid>

      <Field label="Alamat" htmlFor="customer-address">
        <Textarea
          id="customer-address"
          rows={2}
          value={values.address}
          onChange={(event) => set("address", event.target.value)}
          placeholder="Alamat penjemputan / pengantaran"
          maxLength={400}
        />
      </Field>

      <Field label="Catatan internal" htmlFor="customer-notes" hint="Hanya terlihat oleh tim internal.">
        <Textarea
          id="customer-notes"
          rows={2}
          value={values.notes}
          onChange={(event) => set("notes", event.target.value)}
          placeholder="Contoh: langganan mingguan, alergi pewangi"
          maxLength={500}
        />
      </Field>

      <div className="flex justify-end gap-2 pt-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={saving}>
          {isEdit ? "Simpan perubahan" : "Tambah pelanggan"}
        </Button>
      </div>
    </form>
  );
}