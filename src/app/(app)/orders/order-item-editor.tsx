"use client";

import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { formatIDR, formatQty } from "@/lib/format";

export type TreatmentDraft = {
  treatmentId: string;
  name: string;
  price: string;
  quantity: string;
};

export type ItemDraft = {
  key: string;
  serviceId: string;
  serviceName: string;
  serviceUnit: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  /** Berat timbangan baris dalam kg (string agar input kosong tetap kosong). */
  weightKg: string;
  note: string;
  treatments: TreatmentDraft[];
};

export type ServiceOption = {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  estimatedHours: number;
};

export type TreatmentOption = { id: string; name: string; price: number };

/**
 * Draft item baru. `key` wajib ditentukan pemanggil dan harus deterministik
 * (jangan `Date.now()`/`Math.random()`): key dipakai untuk menyusun `id`/`htmlFor`
 * field, sehingga render server dan hidrasi client harus menghasilkan nilai sama.
 */
export function newItemDraft(key: string): ItemDraft {
  return {
    key,
    serviceId: "",
    serviceName: "",
    serviceUnit: "KG",
    quantity: "1",
    unitPrice: "0",
    discount: "0",
    weightKg: "",
    note: "",
    treatments: [],
  };
}

/** Satu baris item pesanan: layanan, jumlah, harga, diskon, treatment. */
export function OrderItemEditor({
  item,
  index,
  services,
  treatments,
  priceOverrides = {},
  canOverride,
  canRemove,
  onChange,
  onRemove,
}: {
  item: ItemDraft;
  index: number;
  services: ServiceOption[];
  treatments: TreatmentOption[];
  /** Harga khusus partner `{ serviceId: harga }`; kosong berarti harga katalog. */
  priceOverrides?: Record<string, number>;
  canOverride: boolean;
  canRemove: boolean;
  onChange: (patch: Partial<ItemDraft>) => void;
  onRemove: () => void;
}) {
  const service = services.find((row) => row.id === item.serviceId);
  const hasPartnerPrice = Boolean(service && priceOverrides[service.id] !== undefined);
  const priceFor = (row: ServiceOption) => priceOverrides[row.id] ?? row.price;
  const quantity = Number(item.quantity || 0);
  const unitPrice = Number(item.unitPrice || 0);
  const discount = Number(item.discount || 0);
  const treatmentTotal = item.treatments.reduce(
    (sum, row) => sum + Number(row.price || 0) * Number(row.quantity || 0),
    0,
  );
  const lineTotal = Math.max(0, quantity * unitPrice + treatmentTotal - discount);

  const grouped = services.reduce<Record<string, ServiceOption[]>>((acc, row) => {
    (acc[row.category] ??= []).push(row);
    return acc;
  }, {});

  function selectService(serviceId: string) {
    const next = services.find((row) => row.id === serviceId);
    if (!next) {
      onChange({ serviceId: "", serviceName: "", unitPrice: "0" });
      return;
    }
    onChange({
      serviceId: next.id,
      serviceName: next.name,
      serviceUnit: next.unit,
      unitPrice: String(priceFor(next)),
    });
  }

  function addTreatment(treatmentId: string) {
    const next = treatments.find((row) => row.id === treatmentId);
    if (!next) return;
    if (item.treatments.some((row) => row.treatmentId === next.id)) return;
    onChange({
      treatments: [
        ...item.treatments,
        { treatmentId: next.id, name: next.name, price: String(next.price), quantity: "1" },
      ],
    });
  }

  function updateTreatment(treatmentId: string, patch: Partial<TreatmentDraft>) {
    onChange({
      treatments: item.treatments.map((row) =>
        row.treatmentId === treatmentId ? { ...row, ...patch } : row,
      ),
    });
  }

  function removeTreatment(treatmentId: string) {
    onChange({ treatments: item.treatments.filter((row) => row.treatmentId !== treatmentId) });
  }

  return (
    <div className="rounded-xl border p-3" style={{ backgroundColor: "rgb(var(--surface-muted))" }}>
      <div className="grid gap-3 sm:grid-cols-12">
        <Field label={`Layanan #${index + 1}`} className="sm:col-span-5" required>
          <Select value={item.serviceId} onChange={(event) => selectService(event.target.value)} required>
            <option value="">Pilih layanan…</option>
            {Object.entries(grouped).map(([category, rows]) => (
              <optgroup key={category} label={category}>
                {rows.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name} — {formatIDR(priceFor(row))}/{row.unit}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Jumlah" htmlFor={`qty-${item.key}`} className="sm:col-span-2" required>
          <Input
            id={`qty-${item.key}`}
            type="number"
            inputMode="decimal"
            min={0.1}
            step={0.1}
            value={item.quantity}
            onChange={(event) => onChange({ quantity: event.target.value })}
            required
          />
          {service ? <p className="hint">Satuan {service.unit}</p> : null}
        </Field>
        <Field label="Harga satuan" htmlFor={`price-${item.key}`} className="sm:col-span-2">
          <Input
            id={`price-${item.key}`}
            type="number"
            inputMode="numeric"
            min={0}
            step={500}
            value={item.unitPrice}
            onChange={(event) => onChange({ unitPrice: event.target.value })}
            disabled={!canOverride}
          />
          {!canOverride ? (
            <p className="hint">{hasPartnerPrice ? "Harga partner" : "Mengikuti harga katalog"}</p>
          ) : null}
        </Field>
        <Field label="Diskon item" htmlFor={`disc-${item.key}`} className="sm:col-span-2">
          <Input
            id={`disc-${item.key}`}
            type="number"
            inputMode="numeric"
            min={0}
            step={500}
            value={item.discount}
            onChange={(event) => onChange({ discount: event.target.value })}
          />
        </Field>
        <div className="flex items-end justify-end pb-1 sm:col-span-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={onRemove}
            disabled={!canRemove}
            title={canRemove ? "Hapus item" : "Minimal satu item"}
            aria-label="Hapus item"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Select
          value=""
          onChange={(event) => addTreatment(event.target.value)}
          aria-label="Tambah treatment"
          className="w-auto min-w-48 text-xs"
        >
          <option value="">+ Treatment tambahan…</option>
          {treatments.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name} — {formatIDR(row.price)}
            </option>
          ))}
        </Select>
        {item.treatments.map((row) => (
          <span
            key={row.treatmentId}
            className="inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs"
            style={{ backgroundColor: "rgb(var(--surface))" }}
          >
            {row.name}
            <input
              type="number"
              min={1}
              step={1}
              value={row.quantity}
              onChange={(event) => updateTreatment(row.treatmentId, { quantity: event.target.value })}
              aria-label={`Jumlah ${row.name}`}
              className="w-12 rounded border px-1 py-0.5 text-center text-xs"
            />
            <button
              type="button"
              onClick={() => removeTreatment(row.treatmentId)}
              aria-label={`Hapus ${row.name}`}
              className="text-muted hover:opacity-70"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`weight-${item.key}`} className="whitespace-nowrap">
            Berat (kg)
          </label>
          <Input
            id={`weight-${item.key}`}
            type="number"
            inputMode="decimal"
            min={0}
            step={0.1}
            value={item.weightKg}
            onChange={(event) => onChange({ weightKg: event.target.value })}
            placeholder="—"
            className="h-8 w-24 text-xs"
          />
          <Input
            value={item.note}
            onChange={(event) => onChange({ note: event.target.value })}
            placeholder="Catatan item (opsional), mis. pisahkan pakaian putih"
            maxLength={240}
            className="h-8 max-w-md text-xs"
          />
        </div>
        <span className="tabular-nums">
          {formatQty(quantity)} × {formatIDR(unitPrice)}
          {treatmentTotal > 0 ? ` + ${formatIDR(treatmentTotal)}` : ""}
          {discount > 0 ? ` − ${formatIDR(discount)}` : ""} ={" "}
          <strong className="text-sm" style={{ color: "rgb(var(--text))" }}>
            {formatIDR(lineTotal)}
          </strong>
        </span>
      </div>
    </div>
  );
}

export function AddItemButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="secondary" size="sm" onClick={onClick}>
      <Plus className="h-4 w-4" />
      Tambah item
    </Button>
  );
}

