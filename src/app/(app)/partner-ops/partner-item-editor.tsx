"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { UNITS } from "@/lib/constants";

/** Draft baris item pada form intake / pengiriman partner. */
export type PartnerItemDraft = {
  itemName: string;
  quantity: string;
  unit: string;
  weightKg: string;
  condition: string;
  note: string;
};

export type PartnerItemPayload = {
  itemName: string;
  quantity: number;
  unit: string;
  weightKg?: number | null;
  condition?: string | null;
  note: string;
};

export function emptyPartnerItem(): PartnerItemDraft {
  return { itemName: "", quantity: "", unit: "PCS", weightKg: "", condition: "", note: "" };
}

export function draftFromOutstanding(line: {
  itemName: string;
  unit: string;
  outstandingQty: number;
}): PartnerItemDraft {
  return {
    itemName: line.itemName,
    quantity: String(line.outstandingQty),
    unit: line.unit,
    weightKg: "",
    condition: "",
    note: "",
  };
}

function toNumber(value: string): number | null {
  const normalised = value.replace(",", ".").trim();
  if (!normalised) return null;
  const parsed = Number(normalised);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Validasi ringan di klien; server tetap memvalidasi ulang dengan Zod. */
export function toItemPayload(
  items: PartnerItemDraft[],
  options: { withWeight?: boolean } = {},
): { ok: true; items: PartnerItemPayload[] } | { ok: false; message: string } {
  const payload: PartnerItemPayload[] = [];

  for (const [index, item] of items.entries()) {
    const name = item.itemName.trim();
    if (!name) return { ok: false, message: `Nama item baris ${index + 1} wajib diisi.` };

    const quantity = toNumber(item.quantity);
    if (quantity === null || quantity <= 0) {
      return { ok: false, message: `Jumlah "${name}" harus lebih dari 0.` };
    }

    const line: PartnerItemPayload = {
      itemName: name,
      quantity,
      unit: item.unit,
      note: item.note.trim(),
    };

    if (options.withWeight) {
      line.weightKg = toNumber(item.weightKg);
      line.condition = item.condition.trim() || null;
    }

    payload.push(line);
  }

  return { ok: true, items: payload };
}
export function PartnerItemEditor({
  items,
  onChange,
  showWeight = false,
  itemNames,
}: {
  items: PartnerItemDraft[];
  onChange: (items: PartnerItemDraft[]) => void;
  showWeight?: boolean;
  itemNames?: string[];
}) {
  function update(index: number, patch: Partial<PartnerItemDraft>) {
    onChange(items.map((item, position) => (position === index ? { ...item, ...patch } : item)));
  }

  function remove(index: number) {
    if (items.length <= 1) {
      onChange([emptyPartnerItem()]);
      return;
    }
    onChange(items.filter((_, position) => position !== index));
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          Daftar item <span className="text-xs text-muted">({items.length} baris)</span>
        </p>
        <Button variant="secondary" size="sm" type="button" onClick={() => onChange([...items, emptyPartnerItem()])}>
          <Plus className="h-3.5 w-3.5" />
          Tambah baris
        </Button>
      </div>

      <div className="space-y-2">
        {items.map((item, index) => (
          <div
            key={index}
            className="grid gap-2 rounded-lg border p-3 sm:grid-cols-12"
            style={{ borderColor: "rgb(var(--border))" }}
          >
            {itemNames ? <Select className="sm:col-span-4" aria-label={`Nama item baris ${index + 1}`} value={item.itemName} onChange={(event) => update(index, { itemName: event.target.value })}><option value="">{itemNames.length ? "Pilih jenis barang…" : "Belum ada jenis barang"}</option>{itemNames.map((name) => <option key={name} value={name}>{name}</option>)}</Select> : <Input
              className="sm:col-span-4"
              placeholder="Nama item (mis. Sprei)"
              value={item.itemName}
              onChange={(event) => update(index, { itemName: event.target.value })}
              maxLength={140}
              aria-label={`Nama item baris ${index + 1}`}
            />}
            <Input
              className="sm:col-span-2"
              type="number"
              min={0}
              step="0.01"
              placeholder="Jumlah"
              value={item.quantity}
              onChange={(event) => update(index, { quantity: event.target.value })}
              aria-label={`Jumlah item baris ${index + 1}`}
            />
            <Select
              className="sm:col-span-2"
              value={item.unit}
              onChange={(event) => update(index, { unit: event.target.value })}
              aria-label={`Satuan item baris ${index + 1}`}
            >
              {UNITS.map((unit) => (
                <option key={unit.value} value={unit.value}>
                  {unit.value}
                </option>
              ))}
            </Select>
            {showWeight ? (
              <Input
                className="sm:col-span-2"
                type="number"
                min={0}
                step="0.01"
                placeholder="Berat (kg)"
                value={item.weightKg}
                onChange={(event) => update(index, { weightKg: event.target.value })}
                aria-label={`Berat item baris ${index + 1}`}
              />
            ) : (
              <Input
                className="sm:col-span-2"
                placeholder="Catatan item"
                value={item.note}
                onChange={(event) => update(index, { note: event.target.value })}
                maxLength={240}
                aria-label={`Catatan item baris ${index + 1}`}
              />
            )}
            <div className="flex items-center justify-end sm:col-span-2">
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => remove(index)}
                aria-label={`Hapus baris ${index + 1}`}
                title="Hapus baris"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
            {showWeight ? (
              <Input
                className="sm:col-span-12"
                placeholder="Catatan / kondisi item (opsional, mis. ada noda)"
                value={item.note}
                onChange={(event) => update(index, { note: event.target.value })}
                maxLength={240}
                aria-label={`Catatan item baris ${index + 1}`}
              />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}