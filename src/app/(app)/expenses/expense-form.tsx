"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from "@/lib/constants";
import { toDateInput } from "@/lib/format";
import { api, describeFieldErrors } from "@/lib/http";

export type ExpenseFormValues = {
  date: string;
  category: string;
  description: string;
  amount: string;
  method: string;
  note: string;
};

export function emptyExpense(): ExpenseFormValues {
  return {
    date: toDateInput(new Date()),
    category: EXPENSE_CATEGORIES[0],
    description: "",
    amount: "",
    method: "CASH",
    note: "",
  };
}

/** Catat pengeluaran baru; nominal disimpan sebagai rupiah bulat. */
export function ExpenseForm({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [values, setValues] = useState<ExpenseFormValues>(emptyExpense);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof ExpenseFormValues>(key: K, value: ExpenseFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    const amount = Number(values.amount.replace(/[^\d]/g, ""));
    const result = await api.post<{ id: string }>("/api/expenses", {
      date: values.date ? new Date(`${values.date}T00:00:00+07:00`).toISOString() : new Date().toISOString(),
      category: values.category,
      description: values.description.trim(),
      amount,
      method: values.method,
      note: values.note.trim(),
    });

    setSaving(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError("Gagal mencatat pengeluaran", result.message);
      return;
    }

    success("Pengeluaran dicatat", values.description.trim());
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <FormGrid>
        <Field label="Tanggal" htmlFor="expense-date" required>
          <Input
            id="expense-date"
            type="date"
            value={values.date}
            onChange={(event) => set("date", event.target.value)}
            required
          />
        </Field>
        <Field label="Kategori" htmlFor="expense-category" required>
          <Select
            id="expense-category"
            value={values.category}
            onChange={(event) => set("category", event.target.value)}
          >
            {EXPENSE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nominal (Rp)" htmlFor="expense-amount" required hint="Tanpa titik atau koma.">
          <Input
            id="expense-amount"
            type="number"
            min={1}
            step={500}
            value={values.amount}
            onChange={(event) => set("amount", event.target.value)}
            required
            autoFocus
            placeholder="150000"
          />
        </Field>
        <Field label="Metode pembayaran" htmlFor="expense-method">
          <Select id="expense-method" value={values.method} onChange={(event) => set("method", event.target.value)}>
            {PAYMENT_METHODS.map((method) => (
              <option key={method.value} value={method.value}>
                {method.label}
              </option>
            ))}
          </Select>
        </Field>
      </FormGrid>

      <Field label="Keterangan" htmlFor="expense-description" required>
        <Input
          id="expense-description"
          value={values.description}
          onChange={(event) => set("description", event.target.value)}
          minLength={2}
          maxLength={240}
          required
          placeholder="Contoh: Deterjen cair 20 liter"
        />
      </Field>

      <Field label="Catatan" htmlFor="expense-note" hint="Opsional, mis. nomor nota atau nama supplier.">
        <Textarea
          id="expense-note"
          rows={2}
          value={values.note}
          onChange={(event) => set("note", event.target.value)}
          maxLength={300}
        />
      </Field>

      <div className="flex justify-end gap-2 pt-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={saving}>
          Simpan pengeluaran
        </Button>
      </div>
    </form>
  );
}
