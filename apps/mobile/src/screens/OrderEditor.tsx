import React, { useEffect, useRef, useState } from "react";
import { Alert, BackHandler, Text, View } from "react-native";
import { writeOnce, request } from "../api";
import { money } from "../theme";
import { UNITS } from "../domain";
import { orderEditDraft, orderEditBlock, orderEditPayload, orderEditPreview, orderEditFinancialBlock, emptyEditItem, type EditDraft, type EditItem } from "../order-editor";
import { Action, Feedback, Input, Panel, ui } from "../components/CompactUI";
import { Dropdown } from "../components/FormControls";
import { RecordPicker } from "../components/RecordPicker";

export function OrderEditor({ order, user, onSaved, onCancel }: { order: any; user: { role: string; permissions: string[] }; onSaved: (order: any) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<EditDraft>(() => orderEditDraft(order));
  const [expanded, setExpanded] = useState<number | null>(0), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [catalogLoaded, setCatalogLoaded] = useState(!order.partnerId), [catalogError, setCatalogError] = useState(""), [catalogRevision, setCatalogRevision] = useState(0);
  const guard = useRef(false);
  const block = orderEditBlock(order, user), owner = ["OWNER", "ADMIN"].includes(user.role), billed = !!order.invoiceLinks?.length;
  useEffect(() => {
    if (!order.partnerId) return;
    let active = true;
    void request(`/api/mobile/catalog${order.partnerId ? `?partnerId=${encodeURIComponent(order.partnerId)}` : ""}`)
      .then(value => { if (active) { setPrices(value.prices || {}); setCatalogLoaded(true); setCatalogError(""); } }).catch((failure: Error) => { if (active) setCatalogError(failure.message); });
    return () => { active = false; };
  }, [order.partnerId, catalogRevision]);
  useEffect(() => { const listener = BackHandler.addEventListener("hardwareBackPress", () => { if (!busy) onCancel(); return true; }); return () => listener.remove(); }, [busy, onCancel]);
  const set = <K extends keyof EditDraft>(field: K, value: EditDraft[K]) => setDraft(current => ({ ...current, [field]: value }));
  const updateItem = (index: number, patch: Partial<EditItem>) => setDraft(current => ({ ...current, items: current.items.map((row, i) => i === index ? { ...row, ...patch } : row) }));
  let preview: ReturnType<typeof orderEditPreview> | null = null, validation = "";
  try { preview = orderEditPreview(orderEditPayload(draft)); validation = orderEditFinancialBlock(order, preview) || ""; }
  catch (failure) { validation = (failure as Error).message; }
  const locked = busy || !!block || !catalogLoaded;
  async function save() {
    if (guard.current || block) return;
    guard.current = true; setBusy(true); setError("");
    try {
      const payload = orderEditPayload(draft), totals = orderEditPreview(payload), financialBlock = orderEditFinancialBlock(order, totals);
      if (financialBlock) throw new Error(financialBlock);
      const result = await writeOnce(`/api/orders/${encodeURIComponent(order.id)}`, payload, "PATCH");
      onSaved(result);
      Alert.alert("Berhasil", "Perubahan pesanan tersimpan. Dokumen invoice yang sudah diterbitkan tetap mengikuti arsip dokumennya.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Perubahan belum berhasil disimpan."); }
    finally { guard.current = false; setBusy(false); }
  }
  return <View style={ui.screen}>
    <Text style={ui.title}>Ubah pesanan</Text><Text style={ui.muted}>{order.orderNo} · {order.customer?.name || order.partner?.name}</Text>
    <Text style={ui.muted}>Pelanggan, mitra dan asal intake tetap mengikuti pesanan. Angka akhir dihitung ulang oleh server.</Text>
    <Feedback error={block || error} busy={busy} />
    {!catalogLoaded && <><Feedback error={catalogError} busy={!catalogError} /><Text style={ui.muted}>Memerlukan daftar harga mitra agar estimasi perubahan sesuai server.</Text>{!!catalogError && <Action title="Muat ulang harga mitra" disabled={busy} onPress={() => { setCatalogError(""); setCatalogRevision(value => value + 1); }} />}</>}
    {billed && <Text style={ui.muted}>Pesanan sudah masuk invoice mitra. Nilai dikunci; berat, catatan dan estimasi dapat diperbarui.</Text>}
    {draft.items.map((item, index) => <Panel key={index}>
      <Action title={`${index + 1}. ${item.serviceName || "Pilih layanan"} · ${item.quantity} ${item.serviceUnit} ${expanded === index ? "⌃" : "⌄"}`} disabled={busy} onPress={() => setExpanded(expanded === index ? null : index)} />
      {expanded === index && <>
        <RecordPicker label={`Layanan item ${index + 1}`} endpoint="/api/services" extra="&status=active" value={item.serviceId ? { id: item.serviceId, name: item.serviceName } : null} disabled={locked || billed} onSelect={service => updateItem(index, { serviceId: service.id, serviceName: service.name, serviceUnit: service.unit, unitPrice: String(prices[service.id] ?? service.price) })} />
        {owner && !item.serviceId && <><Input label={`Nama item manual ${index + 1}`} value={item.serviceName} onChangeText={v => updateItem(index, { serviceName: v })} disabled={locked || billed} maxLength={140} /><Dropdown label={`Satuan item ${index + 1}`} value={item.serviceUnit} options={[...UNITS]} onChange={v => updateItem(index, { serviceUnit: v })} disabled={locked || billed} /></>}
        {owner && item.serviceId && <Action title="Gunakan item manual" disabled={locked || billed} onPress={() => updateItem(index, { serviceId: null })} />}
        <Input label={`Jumlah item ${index + 1}`} value={item.quantity} numeric onChangeText={v => updateItem(index, { quantity: v })} disabled={locked || billed} />
        <Input label={`Harga satuan item ${index + 1} (Rp)`} value={item.unitPrice} numeric onChangeText={v => updateItem(index, { unitPrice: v })} disabled={locked || billed || !owner} />
        <Text style={ui.muted}>{order.partnerId ? "Harga mitra digunakan bila tersedia." : "Mengikuti katalog; penggantian harga hanya Admin/Owner."}</Text>
        <Input label={`Diskon item ${index + 1} (Rp)`} value={item.discount} numeric onChangeText={v => updateItem(index, { discount: v })} disabled={locked || billed} />
        <Input label={`Berat item ${index + 1} (kg, opsional)`} value={item.weightKg} numeric onChangeText={v => updateItem(index, { weightKg: v })} disabled={locked} />
        <Input label={`Catatan item ${index + 1}`} value={item.note} onChangeText={v => updateItem(index, { note: v })} disabled={locked} maxLength={240} />
        <RecordPicker label={`Tambah treatment item ${index + 1}`} endpoint="/api/treatments" extra="&status=active" value={null} disabled={locked || billed} onSelect={treatment => {
          const exists = item.treatments.some(row => row.treatmentId === treatment.id);
          updateItem(index, { treatments: exists ? item.treatments.map(row => row.treatmentId === treatment.id ? { ...row, quantity: String(Number(row.quantity) + 1) } : row) : [...item.treatments, { treatmentId: treatment.id, name: treatment.name, quantity: "1", price: String(treatment.price) }] });
        }} />
        {item.treatments.map((treatment, ti) => <View key={ti} style={ui.row}><Text style={ui.body}>{treatment.name} · {money(Number(treatment.price))}</Text><Input label={`Jumlah ${treatment.name} pada item ${index + 1}`} value={treatment.quantity} numeric disabled={locked || billed} onChangeText={quantity => updateItem(index, { treatments: item.treatments.map((row, i) => i === ti ? { ...row, quantity } : row) })} /><Action title={`Hapus treatment ${treatment.name}`} disabled={locked || billed} onPress={() => updateItem(index, { treatments: item.treatments.filter((_, i) => i !== ti) })} /></View>)}
        <Action title={`Hapus item ${index + 1}`} disabled={locked || billed || draft.items.length <= 1} onPress={() => setDraft(current => ({ ...current, items: current.items.filter((_, i) => i !== index) }))} />
      </>}
    </Panel>)}
    <Action title="+ Tambah item pesanan" disabled={locked || billed} onPress={() => { setExpanded(draft.items.length); setDraft(current => ({ ...current, items: [...current.items, emptyEditItem()] })); }} />
    <Panel>
      <Dropdown label="Jenis diskon pesanan" value={draft.discountType} options={[{ value: "", label: "Tanpa diskon" }, { value: "PERCENT", label: "Persen (%)" }, { value: "FIXED", label: "Nominal (Rp)" }]} onChange={v => set("discountType", v)} disabled={locked || billed} />
      {!!draft.discountType && <><Input label={draft.discountType === "PERCENT" ? "Diskon pesanan (%)" : "Diskon pesanan (Rp)"} value={draft.discountValue} numeric onChangeText={v => set("discountValue", v)} disabled={locked || billed} /><Input label="Alasan diskon" value={draft.discountReason} onChangeText={v => set("discountReason", v)} disabled={locked || billed} maxLength={200} /></>}
      {([['pickupFee','Biaya jemput (Rp)'],['deliveryFee','Biaya antar (Rp)'],['additionalFee','Biaya tambahan (Rp)'],['taxRate','Pajak (%)']] as const).map(([key, label]) => <Input key={key} label={label} value={draft[key]} numeric onChangeText={v => set(key, v)} disabled={locked || billed} />)}
    </Panel>
    <Panel>
      <Input label="Estimasi selesai (WIB, YYYY-MM-DDTHH:mm)" value={draft.estimatedDoneAt} onChangeText={v => set("estimatedDoneAt", v)} disabled={locked} maxLength={16} /><Text style={ui.muted}>Kosongkan untuk mempertahankan estimasi sebelumnya.</Text>
      <Input label="Catatan pesanan" value={draft.notes} onChangeText={v => set("notes", v)} disabled={locked} maxLength={500} multiline />
      <Input label="Catatan internal" value={draft.internalNotes} onChangeText={v => set("internalNotes", v)} disabled={locked} maxLength={500} multiline />
    </Panel>
    {preview && <Panel><Text style={ui.heading}>Estimasi total {money(preview.total)}</Text><Text style={ui.body}>Subtotal {money(preview.subtotal)} · diskon {money(preview.discountTotal)} · pajak {money(preview.taxAmount)}</Text><Text style={ui.muted}>Sudah dibayar {money(order.paidAmount)} · sisa setelah perubahan {money(Math.max(0, preview.total - order.paidAmount))}</Text></Panel>}
    {!!validation && <Text accessibilityRole="alert" style={ui.error}>{validation}</Text>}
    <View style={ui.actions}><Action title="Batal ubah pesanan" disabled={busy} onPress={onCancel} /><Action title="Simpan perubahan pesanan" primary disabled={locked || !!validation} onPress={() => Alert.alert("Konfirmasi", `Simpan perubahan ${order.orderNo}?`, [{ text: "Kembali", style: "cancel" }, { text: "Simpan", onPress: () => void save() }])} /></View>
  </View>;
}
