"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { api } from "@/lib/http";
import { useRouter } from "next/navigation";

type Row = { id: string; name: string; active: boolean };
export function PartnerCatalog({ partnerId }: { partnerId: string }) {
  const router = useRouter();
  const [data, setData] = useState<{ itemTypes: Row[]; serviceCategories: Row[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<"item" | "category">("item");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<Row | null>(null);
  async function load() {
    const result = await api.get<NonNullable<typeof data>>(`/api/partners/${partnerId}/catalog`);
    if (result.ok) setData(result.data); else setError(result.message);
  }
  useEffect(() => { void load(); }, [partnerId]); // eslint-disable-line react-hooks/exhaustive-deps
  async function save(row?: Row) {
    setBusy(true); setError(null);
    const result = await api.post(`/api/partners/${partnerId}/catalog`, {
      kind, id: row?.id ?? editing?.id, name: row?.name ?? name, active: row ? !row.active : editing?.active ?? true,
    });
    setBusy(false);
    if (!result.ok) { setError(result.message); return; }
    setName(""); setEditing(null); await load(); router.refresh();
  }
  return <div className="space-y-4">
    <div className="flex gap-2">{(["item", "category"] as const).map((value) => <Button key={value} variant={kind === value ? "primary" : "secondary"} onClick={() => { setKind(value); setEditing(null); setName(""); setError(null); }}>{value === "item" ? "Jenis barang" : "Kategori layanan"}</Button>)}</div>
    <p className="hint">Daftar ini hanya berlaku untuk partner ini. Nama yang sudah dipakai tetap tersimpan pada dokumen lama.</p>
    {error && <FormError>{error}</FormError>}
    <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <Field label={kind === "item" ? "Nama barang" : "Nama kategori layanan"} htmlFor="catalog-name" required>
        <Input id="catalog-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={140} required />
      </Field>
      <Button type="submit" loading={busy}>{editing ? "Simpan perubahan" : "Tambah"}</Button>
      {editing && <Button variant="secondary" onClick={() => { setEditing(null); setName(""); }}>Batal</Button>}
    </form>
    {!data ? <p className="hint">Memuat daftar…</p> : <ul className="space-y-2">{(kind === "item" ? data.itemTypes : data.serviceCategories).map((row) => <li key={row.id} className="flex items-center justify-between gap-2 rounded border p-2">
      <span>{row.name}{!row.active && " · Nonaktif"}</span><div className="flex gap-2"><Button size="sm" variant="secondary" disabled={busy} onClick={() => { setEditing(row); setName(row.name); }}>Ubah</Button><Button size="sm" variant="secondary" disabled={busy} onClick={() => void save(row)}>{row.active ? "Nonaktifkan" : "Aktifkan"}</Button></div>
    </li>)}{!(kind === "item" ? data.itemTypes : data.serviceCategories).length && <li className="hint">Belum ada data. Tambahkan nama di atas.</li>}</ul>}
  </div>;
}
