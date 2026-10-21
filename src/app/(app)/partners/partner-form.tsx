"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { BILLING_CYCLES, PARTNER_CATEGORIES } from "@/lib/constants";
import { api, describeFieldErrors } from "@/lib/http";

export type PartnerFormValues = {
  id?: string;
  name: string;
  picName: string;
  phone: string;
  email: string;
  address: string;
  category: string;
  status: "ACTIVE" | "INACTIVE";
  startDate: string;
  paymentTermDays: string;
  creditLimit: string;
  billingCycle: string;
  notes: string;
};

export const EMPTY_PARTNER: PartnerFormValues = {
  name: "",
  picName: "",
  phone: "",
  email: "",
  address: "",
  category: "",
  status: "ACTIVE",
  startDate: "",
  paymentTermDays: "14",
  creditLimit: "0",
  billingCycle: "MONTHLY",
  notes: "",
};

function integer(value: string, fallback = 0): number {
  const parsed = Number(value.replace(/[^\d]/g, ""));
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

/** Form tambah/ubah partner; kode partner dibuat otomatis oleh server. */
export function PartnerForm({
  initial,
  onDone,
  onCancel,
}: {
  initial?: PartnerFormValues;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [values, setValues] = useState<PartnerFormValues>(initial ?? EMPTY_PARTNER);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(initial?.id);

  function set<K extends keyof PartnerFormValues>(key: K, value: PartnerFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      name: values.name.trim(),
      picName: values.picName.trim(),
      phone: values.phone.trim(),
      email: values.email.trim(),
      address: values.address.trim(),
      category: values.category.trim(),
      status: values.status,
      startDate: values.startDate ? new Date(`${values.startDate}T00:00:00+07:00`).toISOString() : null,
      paymentTermDays: integer(values.paymentTermDays),
      creditLimit: integer(values.creditLimit),
      billingCycle: values.billingCycle,
      notes: values.notes.trim(),
    };

    const result = isEdit
      ? await api.patch<{ id: string }>(`/api/partners/${initial?.id}`, payload)
      : await api.post<{ id: string; code: string }>("/api/partners", payload);

    setSaving(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError(isEdit ? "Gagal memperbarui partner" : "Gagal menambah partner", result.message);
      return;
    }

    success(isEdit ? "Partner diperbarui" : "Partner ditambahkan", payload.name);
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <FormGrid>
        <Field label="Nama partner" htmlFor="partner-name" required>
          <Input
            id="partner-name"
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            minLength={2}
            maxLength={140}
            autoComplete="off"
            required
            autoFocus
            placeholder="Contoh: Hotel Buna Inn"
          />
        </Field>
        <Field label="Nama PIC" htmlFor="partner-pic" hint="Penanggung jawab dari pihak partner.">
          <Input
            id="partner-pic"
            value={values.picName}
            onChange={(event) => set("picName", event.target.value)}
            maxLength={120}
            autoComplete="off"
          />
        </Field>
        <Field label="Nomor telepon" htmlFor="partner-phone">
          <Input
            id="partner-phone"
            value={values.phone}
            onChange={(event) => set("phone", event.target.value)}
            maxLength={24}
            inputMode="tel"
            autoComplete="off"
            placeholder="0812xxxxxxx"
          />
        </Field>
        <Field label="Email" htmlFor="partner-email">
          <Input
            id="partner-email"
            type="email"
            value={values.email}
            onChange={(event) => set("email", event.target.value)}
            maxLength={160}
            autoComplete="off"
            placeholder="partner@email.com"
          />
        </Field>
        <Field label="Kategori" htmlFor="partner-category" hint="Hotel, kos, salon, reseller, dan sejenisnya.">
          <Input
            id="partner-category"
            list="partner-categories"
            value={values.category}
            onChange={(event) => set("category", event.target.value)}
            maxLength={60}
            autoComplete="off"
          />
          <datalist id="partner-categories">
            {PARTNER_CATEGORIES.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </Field>
        <Field label="Status" htmlFor="partner-status">
          <Select
            id="partner-status"
            value={values.status}
            onChange={(event) => set("status", event.target.value as "ACTIVE" | "INACTIVE")}
          >
            <option value="ACTIVE">Aktif</option>
            <option value="INACTIVE">Nonaktif</option>
          </Select>
        </Field>
        <Field label="Tanggal mulai kerja sama" htmlFor="partner-start">
          <Input
            id="partner-start"
            type="date"
            value={values.startDate}
            onChange={(event) => set("startDate", event.target.value)}
          />
        </Field>
        <Field label="Termin pembayaran (hari)" htmlFor="partner-term" hint="Jatuh tempo invoice partner.">
          <Input
            id="partner-term"
            type="number"
            min={0}
            max={365}
            step={1}
            value={values.paymentTermDays}
            onChange={(event) => set("paymentTermDays", event.target.value)}
          />
        </Field>
        <Field label="Limit kredit (Rp)" htmlFor="partner-credit" hint="0 = tanpa limit khusus.">
          <Input
            id="partner-credit"
            type="number"
            min={0}
            step={100000}
            value={values.creditLimit}
            onChange={(event) => set("creditLimit", event.target.value)}
          />
        </Field>
        <Field label="Siklus tagihan" htmlFor="partner-cycle">
          <Select
            id="partner-cycle"
            value={values.billingCycle}
            onChange={(event) => set("billingCycle", event.target.value)}
          >
            {BILLING_CYCLES.map((cycle) => (
              <option key={cycle.value} value={cycle.value}>
                {cycle.label}
              </option>
            ))}
          </Select>
        </Field>
      </FormGrid>

      <Field label="Alamat" htmlFor="partner-address">
        <Textarea
          id="partner-address"
          rows={2}
          value={values.address}
          onChange={(event) => set("address", event.target.value)}
          maxLength={400}
        />
      </Field>

      <Field label="Catatan" htmlFor="partner-notes" hint="Contoh: harga khusus, jadwal pickup, kontak alternatif.">
        <Textarea
          id="partner-notes"
          rows={2}
          value={values.notes}
          onChange={(event) => set("notes", event.target.value)}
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
          {isEdit ? "Simpan perubahan" : "Tambah partner"}
        </Button>
      </div>
    </form>
  );
}
