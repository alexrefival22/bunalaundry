"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CheckboxField, Field, FormError, FormGrid, Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/constants";
import { api, describeFieldErrors } from "@/lib/http";
import type { PartnerOption } from "@/lib/partners";

export type UserFormValues = {
  id?: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  partnerId: string;
  active: boolean;
};

export const EMPTY_USER: UserFormValues = {
  name: "",
  email: "",
  password: "",
  role: "CASHIER",
  partnerId: "",
  active: true,
};

/** Form buat/ubah pengguna. Email hanya bisa diubah lewat pembuatan akun baru. */
export function UserForm({
  initial,
  partners,
  actorRole,
  onDone,
  onCancel,
}: {
  initial?: UserFormValues;
  partners: PartnerOption[];
  actorRole: Role;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [values, setValues] = useState<UserFormValues>(initial ?? EMPTY_USER);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(initial?.id);

  function set<K extends keyof UserFormValues>(key: K, value: UserFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  const roles = actorRole === "OWNER" ? ROLES : ROLES.filter((role) => role !== "OWNER");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const partnerId = values.role === "PARTNER" ? values.partnerId || null : null;
    const base = {
      name: values.name.trim(),
      role: values.role,
      partnerId,
      active: values.active,
    };

    const result = isEdit
      ? await api.patch<{ id: string }>(`/api/users/${initial?.id}`, {
          ...base,
          ...(values.password.trim().length >= 6 ? { password: values.password } : {}),
        })
      : await api.post<{ id: string }>("/api/users", {
          ...base,
          email: values.email.trim(),
          password: values.password,
        });

    setSaving(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError(isEdit ? "Gagal memperbarui pengguna" : "Gagal menambah pengguna", result.message);
      return;
    }

    success(isEdit ? "Pengguna diperbarui" : "Pengguna ditambahkan", base.name);
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <FormGrid>
        <Field label="Nama lengkap" htmlFor="user-name" required>
          <Input
            id="user-name"
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            minLength={2}
            maxLength={120}
            autoComplete="off"
            required
            autoFocus
            placeholder="Contoh: Siti Aminah"
          />
        </Field>
        <Field
          label="Email"
          htmlFor="user-email"
          required
          hint={isEdit ? "Email tidak dapat diubah setelah akun dibuat." : "Dipakai untuk login."}
        >
          <Input
            id="user-email"
            type="email"
            value={values.email}
            onChange={(event) => set("email", event.target.value)}
            maxLength={160}
            autoComplete="off"
            required
            disabled={isEdit}
          />
        </Field>
        <Field
          label={isEdit ? "Password baru (opsional)" : "Password"}
          htmlFor="user-password"
          required={!isEdit}
          hint={isEdit ? "Isi minimal 6 karakter untuk mereset password." : "Minimal 6 karakter."}
        >
          <Input
            id="user-password"
            type="password"
            value={values.password}
            onChange={(event) => set("password", event.target.value)}
            minLength={isEdit ? undefined : 6}
            maxLength={200}
            autoComplete="new-password"
            required={!isEdit}
          />
        </Field>
        <Field label="Role" htmlFor="user-role" required hint="Menentukan menu dan aksi yang bisa diakses.">
          <Select id="user-role" value={values.role} onChange={(event) => set("role", event.target.value as Role)}>
            {roles.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </Select>
        </Field>
      </FormGrid>

      {values.role === "PARTNER" ? (
        <Field label="Partner" htmlFor="user-partner" required hint="Akun partner hanya bisa melihat data partner ini.">
          <Select
            id="user-partner"
            value={values.partnerId}
            onChange={(event) => set("partnerId", event.target.value)}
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
      ) : null}

      <CheckboxField
        label="Akun aktif"
        description="Akun nonaktif tidak dapat login; semua sesinya dihapus."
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
          {isEdit ? "Simpan perubahan" : "Tambah pengguna"}
        </Button>
      </div>
    </form>
  );
}
