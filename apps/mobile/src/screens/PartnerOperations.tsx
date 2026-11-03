import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, Modal, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { request, writeOnce } from "../api";
import { colors as c, money } from "../theme";
import { can, INTAKE_STATUSES, intakeStatusLabel, ORDER_STATUS_LABELS, UNITS } from "../domain";
import { formatDateTime, formatQty, toWibInput, wibMonthKey } from "../format";
import { sharePdf } from "../documents";
import { Touch } from "../components/Touch";
import { Dropdown } from "../components/FormControls";
import { adjustmentPayload, emptyOpsItem, intakeOrderPrefill, opsDate, opsItemPayload, outstandingDrafts, type IntakeOrderPrefill, type OpsItemDraft, type OpsLine } from "../partner-ops-model";
export type { IntakeOrderPrefill } from "../partner-ops-model";

type User = { role: string; permissions: string[] };
type Choice = { id: string; label: string };
type Tab = "intake" | "dispatch" | "reconcile";
type IntakeDetail = {
  batch: { id: string; partnerId: string; receiptNo: string; receivedAt: string; referenceNo?: string; notes?: string; status: string;
    receivedBy: { name: string }; partner: { name: string; code: string; phone?: string; picName?: string; paymentTermDays: number };
    items: { id: string; categoryId: string | null; itemName: string; quantity: number; unit: string; weightKg: number | null; condition?: string; note?: string }[] };
  lines: OpsLine[];
  dispatches: { id: string; dispatchNo: string; dispatchedAt: string; receivedByName?: string; notes?: string; handedOverBy: { name: string }; items: { itemName: string; quantity: number; unit: string; note?: string }[] }[];
  adjustments: { id: string; itemName: string; quantity: number; reason: string; createdAt: string; createdBy: { name: string } }[];
  orders: { id: string; orderNo: string; status: string; receivedAt: string; total: number; dueAmount: number }[];
};
const B = ({ title, onPress, disabled = false, primary = false }: { title: string; onPress: () => void; disabled?: boolean; primary?: boolean }) =>
  <Touch accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }} onPress={onPress} style={[s.button, primary && s.primary, disabled && { opacity: .45 }]}><Text style={[s.buttonText, primary && { color: "white" }]}>{title}</Text></Touch>;
const Field = ({ label, value, onChange, numeric, disabled, maxLength, multiline }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean; disabled?: boolean; maxLength?: number; multiline?: boolean }) =>
  <View style={s.field}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} style={[s.input, multiline && { minHeight: 70 }]} value={value} onChangeText={onChange} editable={!disabled} maxLength={maxLength} autoCapitalize="none" keyboardType={numeric ? "decimal-pad" : "default"} multiline={multiline} /></View>;
function Pager({ page, pages, onChange, disabled = false }: { page: number; pages: number; onChange: (p: number) => void; disabled?: boolean }) {
  return <View style={s.actions}><B title="‹ Sebelumnya" disabled={disabled || page <= 1} onPress={() => onChange(page - 1)} /><Text style={s.muted}>{page} / {Math.max(1, pages)}</Text><B title="Berikutnya ›" disabled={disabled || page >= pages} onPress={() => onChange(page + 1)} /></View>;
}

/** Bounded, server-searched modal; all partners/batches remain reachable by pagination. */
function RemotePicker({ label, path, params = "", value, onSelect, disabled = false, clearable = false }: {
  label: string; path: string; params?: string; value: Choice | null; onSelect: (v: Choice | null) => void; disabled?: boolean; clearable?: boolean;
}) {
  const [open, setOpen] = useState(false), [query, setQuery] = useState(""), [page, setPage] = useState(1);
  const [result, setResult] = useState<{ key: string; rows: any[]; pages: number; error: string }>({ key: "", rows: [], pages: 1, error: "" });
  const key = JSON.stringify([path, params, query, page]);
  const pending = result.key !== key;
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(() => {
      void request(`${path}?${params}&pageSize=5&page=${page}&q=${encodeURIComponent(query.trim())}`)
        .then(data => { if (active) setResult({ key, rows: data.rows || [], pages: data.pageCount || Math.max(1, Math.ceil((data.total || 0) / 5)), error: "" }); })
        .catch((error: Error) => { if (active) setResult({ key, rows: [], pages: 1, error: error.message }); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [open, path, params, query, page, key]);
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <B title={value?.label || `Pilih ${label.toLowerCase()}`} disabled={disabled} onPress={() => setOpen(true)} />
    <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
      <View style={s.scrim}><View accessibilityViewIsModal style={s.sheet}>
        <Text accessibilityRole="header" style={s.title}>{label}</Text>
        <Field label={`Cari ${label.toLowerCase()}`} value={query} onChange={v => { setQuery(v); setPage(1); }} />
        {pending ? <ActivityIndicator color={c.primary} accessibilityLabel={`Memuat ${label}`} /> : <>
          {!!result.error && <Text accessibilityRole="alert" style={s.error}>{result.error}</Text>}
          <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
            {!result.rows.length && !result.error && <Text style={s.muted}>Tidak ada hasil.</Text>}
            {result.rows.map(row => {
              const text = row.receiptNo ? `${row.receiptNo} · ${intakeStatusLabel(row.status)} · sisa ${formatQty(row.outstandingQty)}` : `${row.name} (${row.code || ""})`;
              return <Touch key={row.id} accessibilityRole="radio" aria-checked={value?.id === row.id} style={s.row} onPress={() => { onSelect({ id: row.id, label: text }); setOpen(false); }}><Text style={s.name}>{text}</Text></Touch>;
            })}
          </ScrollView>
        </>}
        <Pager page={page} pages={result.pages} disabled={pending} onChange={setPage} />
        {clearable && <B title="Tanpa batch intake" onPress={() => { onSelect(null); setOpen(false); }} />}
        <B title="Tutup pilihan" onPress={() => setOpen(false)} />
      </View></View>
    </Modal>
  </View>;
}

function History<T>({ title, rows, render, pageSize = 5 }: { title: string; rows: T[]; render: (row: T, index: number) => React.ReactNode; pageSize?: number }) {
  const [open, setOpen] = useState(false), [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize)), safePage = Math.min(page, pages);
  return <View style={s.section}>
    <B title={`${title} (${rows.length}) ${open ? "⌃" : "⌄"}`} onPress={() => setOpen(!open)} />
    {open && <>{!rows.length && <Text style={s.muted}>Belum ada data.</Text>}{rows.slice((safePage - 1) * pageSize, safePage * pageSize).map((row, i) => <View key={i} style={s.row}>{render(row, i)}</View>)}{pages > 1 && <Pager page={safePage} pages={pages} onChange={setPage} />}</>}
  </View>;
}

export function PartnerOperations({ user, onOpenOrder, onCreateOrder }: { user: User; onOpenOrder?: (id: string) => void; onCreateOrder?: (prefill: IntakeOrderPrefill) => void }) {
  const [tab, setTab] = useState<Tab>("intake"), [query, setQuery] = useState(""), [month, setMonth] = useState(wibMonthKey()), [filterMonth, setFilterMonth] = useState(wibMonthKey());
  const [partnerFilter, setPartnerFilter] = useState<Choice | null>(null), [status, setStatus] = useState(""), [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; data: any; error: string }>({ key: "", data: null, error: "" }), [summary, setSummary] = useState<any>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [detail, setDetail] = useState<IntakeDetail | null>(null);
  const [form, setForm] = useState<"intake" | "dispatch" | null>(null), [partner, setPartner] = useState<Choice | null>(null), [batch, setBatch] = useState<Choice | null>(null);
  const [at, setAt] = useState(toWibInput(new Date())), [reference, setReference] = useState(""), [receiver, setReceiver] = useState(""), [notes, setNotes] = useState("");
  const [items, setItems] = useState<OpsItemDraft[]>([emptyOpsItem()]);
  const [adjust, setAdjust] = useState<{ partnerId: string; intakeBatchId: string; receiptNo: string; line: OpsLine } | null>(null), [adjustQty, setAdjustQty] = useState(""), [reason, setReason] = useState("");
  const [outPage, setOutPage] = useState(1);
  const guard = useRef(false);
  const permitted = can(user.role, "partner.ops");
  const key = JSON.stringify([tab, query, filterMonth, partnerFilter?.id, status, page, revision]);
  const pending = loaded.key !== key;
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (busy) return true;
      if (adjust) { setAdjust(null); return true; }
      if (form) { setForm(null); return true; }
      if (detail) { setDetail(null); return true; }
      return false;
    });
    return () => listener.remove();
  }, [busy, adjust, form, detail]);
  useEffect(() => {
    if (!permitted) return;
    let active = true;
    const timer = setTimeout(() => {
      const path = `/api/partner-ops/${tab}?pageSize=10&page=${page}&q=${encodeURIComponent(query.trim())}&month=${encodeURIComponent(filterMonth)}&partnerId=${encodeURIComponent(partnerFilter?.id || "")}&status=${encodeURIComponent(status)}`;
      void Promise.all([request(path), request("/api/partner-ops/summary").catch(() => null)])
        .then(([data, stats]) => { if (active) { setLoaded({ key, data, error: "" }); setSummary(stats); } })
        .catch((failure: Error) => { if (active) setLoaded({ key, data: null, error: failure.message }); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [permitted, tab, query, filterMonth, partnerFilter?.id, status, page, revision, key]);
  async function run(fn: () => Promise<void>) {
    if (guard.current) return;
    guard.current = true; setBusy(true); setError("");
    try { await fn(); } catch (failure) { setError(failure instanceof Error ? failure.message : "Tindakan belum berhasil."); }
    finally { guard.current = false; setBusy(false); }
  }
  const confirm = (title: string, fn: () => Promise<void>) => Alert.alert("Konfirmasi", title, [{ text: "Kembali", style: "cancel" }, { text: "Ya, lanjutkan", onPress: () => void run(fn) }]);
  const refresh = () => setRevision(n => n + 1);
  function newForm(kind: "intake" | "dispatch", from?: IntakeDetail) {
    setError(""); setForm(kind); setAdjust(null);
    setPartner(from ? { id: from.batch.partnerId, label: from.batch.partner.name } : partnerFilter);
    setBatch(from ? { id: from.batch.id, label: from.batch.receiptNo } : null);
    setItems(from ? outstandingDrafts(from.lines) : [emptyOpsItem()]);
    setAt(toWibInput(new Date())); setReference(""); setReceiver(""); setNotes("");
  }
  async function open(id: string) {
    await run(async () => { setDetail(await request<IntakeDetail>(`/api/partner-ops/intake/${encodeURIComponent(id)}`)); setForm(null); setAdjust(null); });
  }
  function updateItem(index: number, patch: Partial<OpsItemDraft>) { setItems(rows => rows.map((row, i) => i === index ? { ...row, ...patch } : row)); }
  async function selectBatch(selected: Choice | null) {
    setBatch(selected);
    if (!selected) { setItems([emptyOpsItem()]); return; }
    await run(async () => {
      const data = await request<IntakeDetail>(`/api/partner-ops/intake/${encodeURIComponent(selected.id)}`);
      setItems(outstandingDrafts(data.lines));
    });
  }
  function save() {
    try {
      if (!partner) throw new Error("Pilih mitra terlebih dahulu.");
      if (notes.length > 500 || reference.length > 80 || receiver.length > 120) throw new Error("Catatan, referensi atau nama penerima terlalu panjang.");
      const itemPayload = opsItemPayload(items, form === "intake"), date = opsDate(at);
      const kind = form;
      const payload = kind === "intake" ? { partnerId: partner.id, receivedAt: date, referenceNo: reference.trim(), notes: notes.trim(), items: itemPayload } :
        { partnerId: partner.id, intakeBatchId: batch?.id || null, dispatchedAt: date, receivedByName: receiver.trim(), notes: notes.trim(), items: itemPayload };
      confirm(`Simpan ${kind === "intake" ? "intake" : "pengiriman"} untuk ${partner.label}?`, async () => {
        const result = await writeOnce(`/api/partner-ops/${kind}`, payload);
        setForm(null); setDetail(null); refresh();
        Alert.alert("Berhasil", `${kind === "intake" ? "Intake" : "Pengiriman"} ${result.receiptNo || result.dispatchNo} tersimpan.`);
      });
    } catch (failure) { setError((failure as Error).message); }
  }
  const listData = !pending ? loaded.data : null;
  const rows = tab === "reconcile" ? listData?.adjustments?.rows || [] : listData?.rows || [];
  const pages = tab === "reconcile" ? listData?.adjustments?.pageCount || 1 : listData?.pageCount || 1;
  const outstanding: any[] = listData?.outstanding || [];
  if (!permitted) return <Text style={s.error}>Anda tidak memiliki akses operasional mitra.</Text>;

  return <View style={s.container}>
    <Text accessibilityRole="header" style={s.title}>Intake & operasional mitra</Text>
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    {busy && <ActivityIndicator accessibilityLabel="Sedang memproses operasional mitra" color={c.primary} />}
    {adjust ? <View style={s.section}>
      <Text style={s.heading}>Penyesuaian rekonsiliasi</Text>
      <Text style={s.name}>{adjust.receiptNo} · {adjust.line.itemName}</Text>
      <Text style={s.muted}>Sisa {formatQty(adjust.line.outstandingQty)} {adjust.line.unit}. Nilai negatif untuk kehilangan/kerusakan, positif untuk temuan tambahan.</Text>
      <Field label="Selisih kuantitas" value={adjustQty} onChange={setAdjustQty} disabled={busy} />
      <Field label="Alasan penyesuaian" value={reason} onChange={setReason} maxLength={240} multiline disabled={busy} />
      <B title="Simpan penyesuaian" primary disabled={busy} onPress={() => {
        try {
          const payload = adjustmentPayload({ ...adjust, quantity: adjustQty, reason });
          confirm(`Catat selisih ${adjustQty} ${adjust.line.unit} untuk ${adjust.line.itemName}?`, async () => {
            await writeOnce("/api/partner-ops/reconcile", payload); setAdjust(null); setDetail(null); refresh(); Alert.alert("Berhasil", "Penyesuaian dicatat.");
          });
        } catch (failure) { setError((failure as Error).message); }
      }} />
      <B title="Batal penyesuaian" disabled={busy} onPress={() => setAdjust(null)} />
    </View> : form ? <View style={s.section}>
      <Text style={s.heading}>{form === "intake" ? "Intake baru" : "Pengiriman ke mitra"}</Text>
      <RemotePicker label="Mitra" path="/api/partners" params="status=ACTIVE" value={partner} disabled={busy} onSelect={value => { setPartner(value); setBatch(null); setItems([emptyOpsItem()]); }} />
      {form === "dispatch" && partner && <RemotePicker label="Batch intake" path="/api/partner-ops/intake" params={`partnerId=${encodeURIComponent(partner.id)}`} clearable value={batch} onSelect={selected => void selectBatch(selected)} disabled={busy} />}
      {form === "dispatch" && batch && <Text style={s.muted}>Baris diisi dari sisa intake. Server memvalidasi jumlah yang dikirim terhadap sisa terbaru.</Text>}
      <Field label={form === "intake" ? "Waktu diterima (WIB, YYYY-MM-DDTHH:mm)" : "Waktu diserahkan (WIB, YYYY-MM-DDTHH:mm)"} value={at} onChange={setAt} disabled={busy} maxLength={16} />
      {form === "intake" ? <Field label="Referensi mitra (opsional)" value={reference} onChange={setReference} maxLength={80} disabled={busy} /> : <Field label="Diterima oleh (staf mitra)" value={receiver} onChange={setReceiver} maxLength={120} disabled={busy} />}
      <Text style={s.heading}>Item ({items.length})</Text>
      {items.map((item, index) => <View key={index} style={s.item}>
        <Text style={s.label}>Baris {index + 1}</Text>
        <Field label={`Nama item ${index + 1}`} value={item.itemName} onChange={v => updateItem(index, { itemName: v })} maxLength={140} disabled={busy} />
        <View style={s.twoCol}><View style={s.cell}><Field label={`Jumlah item ${index + 1}`} value={item.quantity} onChange={v => updateItem(index, { quantity: v })} numeric disabled={busy} /></View><View style={s.cell}><Dropdown label={`Satuan item ${index + 1}`} value={item.unit} options={UNITS.map(unit => ({ value: unit.value, label: unit.label }))} onChange={v => updateItem(index, { unit: v })} disabled={busy} /></View></View>
        {form === "intake" && <><Field label={`Berat item ${index + 1} (kg, opsional)`} value={item.weightKg} onChange={v => updateItem(index, { weightKg: v })} numeric disabled={busy} /><Field label={`Kondisi item ${index + 1}`} value={item.condition} onChange={v => updateItem(index, { condition: v })} maxLength={80} disabled={busy} /></>}
        <Field label={`Catatan item ${index + 1}`} value={item.note} onChange={v => updateItem(index, { note: v })} maxLength={240} disabled={busy} />
        <B title={`Hapus baris ${index + 1}`} disabled={busy} onPress={() => setItems(current => current.length === 1 ? [emptyOpsItem()] : current.filter((_, i) => i !== index))} />
      </View>)}
      <B title="+ Tambah baris item" disabled={busy} onPress={() => setItems(current => [...current, emptyOpsItem()])} />
      <Field label="Catatan batch" value={notes} onChange={setNotes} maxLength={500} multiline disabled={busy} />
      <B title={form === "intake" ? "Simpan intake" : "Simpan pengiriman"} primary disabled={busy || !partner || !items.length} onPress={save} />
      <B title="Batal input" disabled={busy} onPress={() => setForm(null)} />
    </View> : detail ? <View style={s.section}>
      <B title="‹ Kembali ke daftar operasional" disabled={busy} onPress={() => setDetail(null)} />
      <Text style={s.heading}>{detail.batch.receiptNo}</Text>
      <Text style={s.name}>{detail.batch.partner.name} · {intakeStatusLabel(detail.batch.status)}</Text>
      <Text style={s.muted}>Diterima {formatDateTime(detail.batch.receivedAt)} · {detail.batch.receivedBy.name}</Text>
      {!!detail.batch.referenceNo && <Text style={s.body}>Ref. {detail.batch.referenceNo}</Text>}
      {!!detail.batch.notes && <Text style={s.body}>{detail.batch.notes}</Text>}
      <Text style={s.muted}>{[detail.batch.partner.picName && `PIC ${detail.batch.partner.picName}`, detail.batch.partner.phone, `Tempo ${detail.batch.partner.paymentTermDays} hari`].filter(Boolean).join(" · ")}</Text>
      <View style={s.stats}>{[["Masuk", "intakeQty"], ["Terkirim", "dispatchedQty"], ["Penyesuaian", "adjustedQty"], ["Sisa", "outstandingQty"]].map(([label, field]) => <View key={field} style={s.stat}><Text style={s.muted}>{label}</Text><Text style={s.statNumber}>{formatQty(detail.lines.reduce((sum, line) => sum + Number((line as any)[field] || 0), 0))}</Text></View>)}</View>
      <B title="Export PDF intake" disabled={busy} onPress={() => void run(async () => { await sharePdf(`/api/partner-ops/intake/${detail.batch.id}/pdf`, detail.batch.receiptNo, "Simpan atau bagikan PDF intake"); })} />
      {onCreateOrder && can(user.role, "orders.create") && <B title="Buat pesanan dari intake" disabled={busy || !detail.lines.some(line => line.outstandingQty > 0)} onPress={() => onCreateOrder(intakeOrderPrefill(detail.batch, detail.lines))} />}
      {detail.batch.status === "RECEIVED" && <B title="Mulai dikerjakan" disabled={busy} onPress={() => confirm(`Mulai mengerjakan ${detail.batch.receiptNo}?`, async () => {
        const result = await request(`/api/partner-ops/intake/${detail.batch.id}`, "PATCH", {});
        setDetail(current => current ? { ...current, batch: { ...current.batch, status: result.status } } : current); refresh();
      })} />}
      {detail.lines.some(line => line.outstandingQty > 0) && <B title="Kirim sisa ke mitra" primary disabled={busy} onPress={() => newForm("dispatch", detail)} />}
      <History title="Item dan sisa" rows={detail.lines} render={line => <>
        <Text style={s.name}>{line.itemName} · {line.unit}</Text>
        <Text style={s.body}>Masuk {formatQty(line.intakeQty)} · terkirim {formatQty(line.dispatchedQty)} · penyesuaian {formatQty(line.adjustedQty)}</Text>
        <Text style={s.name}>Sisa {formatQty(line.outstandingQty)}{line.weightKg !== null ? ` · berat sisa ${formatQty(line.weightKg)} kg` : ""}</Text>
        <B title={`Catat selisih ${line.itemName}`} disabled={busy} onPress={() => { setAdjust({ partnerId: detail.batch.partnerId, intakeBatchId: detail.batch.id, receiptNo: detail.batch.receiptNo, line }); setAdjustQty(""); setReason(""); setError(""); }} />
      </>} />
      <History title="Rincian item intake asli" rows={detail.batch.items} render={item => <><Text style={s.name}>{item.itemName} · {formatQty(item.quantity)} {item.unit}</Text><Text style={s.muted}>{[item.weightKg !== null ? `Berat ${formatQty(item.weightKg)} kg` : null, item.condition, item.note].filter(Boolean).join(" · ") || "Tanpa catatan"}</Text></>} />
      <History title="Riwayat pengiriman" rows={detail.dispatches} render={dispatch => <>
        <Text style={s.name}>{dispatch.dispatchNo} · {formatDateTime(dispatch.dispatchedAt)}</Text><Text style={s.body}>Diserahkan {dispatch.handedOverBy.name} · diterima {dispatch.receivedByName || "—"}</Text>
        {dispatch.items.map((item, i) => <Text key={i} style={s.muted}>{item.itemName} · {formatQty(item.quantity)} {item.unit}{item.note ? ` · ${item.note}` : ""}</Text>)}{!!dispatch.notes && <Text style={s.muted}>{dispatch.notes}</Text>}
      </>} />
      <History title="Riwayat penyesuaian" rows={detail.adjustments} render={entry => <><Text style={s.name}>{entry.itemName} · {entry.quantity > 0 ? "+" : ""}{formatQty(entry.quantity)}</Text><Text style={s.body}>{entry.reason}</Text><Text style={s.muted}>{formatDateTime(entry.createdAt)} · {entry.createdBy.name}</Text></>} />
      <History title="Pesanan terkait" rows={detail.orders} render={order => <><Text style={s.name}>{order.orderNo} · {(ORDER_STATUS_LABELS as any)[order.status] || order.status}</Text><Text style={s.body}>{formatDateTime(order.receivedAt)} · {money(order.total)} · sisa {money(order.dueAmount)}</Text>{onOpenOrder && <B title={`Buka ${order.orderNo}`} disabled={busy} onPress={() => onOpenOrder(order.id)} />}</>} />
    </View> : <>
      {summary && <View style={s.stats}>{[["Intake hari ini", "intakeToday"], ["Intake bulan ini", "intakeMonth"], ["Batch berjalan", "openBatches"], ["Pengiriman hari ini", "dispatchesToday"], ["Penyesuaian bulan ini", "adjustmentsMonth"]].map(([label, field]) => <View key={field} style={s.stat}><Text style={s.muted}>{label}</Text><Text style={s.statNumber}>{summary[field]}</Text></View>)}</View>}
      <View style={s.twoCol}>{([['intake', 'Intake'], ['dispatch', 'Pengiriman'], ['reconcile', 'Rekonsiliasi']] as [Tab, string][]).map(([value, label]) => <View key={value} style={s.cell}><B title={label} primary={tab === value} disabled={busy} onPress={() => { setTab(value); setPage(1); setOutPage(1); setError(""); }} /></View>)}</View>
      {tab !== "reconcile" && <B title={tab === "intake" ? "+ Tambah intake" : "+ Catat pengiriman"} primary disabled={busy} onPress={() => newForm(tab)} />}
      <View style={s.section}>
        <RemotePicker label="Filter mitra" path="/api/partners" params="status=ACTIVE" value={partnerFilter} disabled={busy} onSelect={selected => { setPartnerFilter(selected); setPage(1); setOutPage(1); }} />
        {partnerFilter && <B title="Semua mitra" disabled={busy} onPress={() => { setPartnerFilter(null); setPage(1); setOutPage(1); }} />}
        {tab !== "reconcile" && <>
          <Field label="Cari nomor / item / referensi" value={query} onChange={v => { setQuery(v); setPage(1); }} />
          <Field label="Bulan (YYYY-MM, kosong = semua)" value={month} onChange={setMonth} maxLength={7} />
          <B title="Terapkan bulan" disabled={busy} onPress={() => { if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) { setError("Bulan harus berformat YYYY-MM."); return; } setError(""); setFilterMonth(month); setPage(1); }} />
          {tab === "intake" && <Dropdown label="Status intake" value={status} options={[{ value: "", label: "Semua status" }, ...INTAKE_STATUSES.map(value => ({ value, label: intakeStatusLabel(value) }))]} onChange={v => { setStatus(v); setPage(1); }} />}
        </>}
      </View>
      {pending && <ActivityIndicator color={c.primary} accessibilityLabel="Memuat data operasional mitra" />}
      {!pending && !!loaded.error && <Text accessibilityRole="alert" style={s.error}>{loaded.error}</Text>}
      {tab === "reconcile" && !pending && <View style={s.section}>
        <Text style={s.heading}>Sisa item per batch ({outstanding.length})</Text>
        <Text style={s.muted}>Daftar yang sama dengan web, maksimum 50 batch terbuka. Pilih filter mitra untuk mempersempit.</Text>
        {outstanding.slice((outPage - 1) * 5, outPage * 5).map(batchRow => <View key={batchRow.batchId} style={s.row}>
          <Text style={s.name}>{batchRow.receiptNo} · {batchRow.partnerName}</Text><Text style={s.muted}>Sisa {formatQty(batchRow.outstandingQty)} · {intakeStatusLabel(batchRow.status)}</Text>
          <B title={`Detail / sesuaikan ${batchRow.receiptNo}`} disabled={busy} onPress={() => void open(batchRow.batchId)} />
        </View>)}
        {!outstanding.length && <Text style={s.muted}>Tidak ada sisa item.</Text>}
        {outstanding.length > 5 && <Pager page={outPage} pages={Math.ceil(outstanding.length / 5)} onChange={setOutPage} disabled={busy} />}
        <Text style={s.heading}>Riwayat penyesuaian</Text>
      </View>}
      {!pending && rows.map((row: any) => <View key={row.id} style={s.row}>
        <Text style={s.name}>{row.receiptNo || row.dispatchNo || row.itemName} · {row.partnerName}</Text>
        {tab === "intake" ? <>
          <Text style={s.muted}>{formatDateTime(row.receivedAt)} · {intakeStatusLabel(row.status)} · {row.receivedByName}</Text>
          <Text style={s.body}>Masuk {formatQty(row.intakeQty)} · terkirim {formatQty(row.dispatchedQty)} · sisa {formatQty(row.outstandingQty)}</Text><Text style={s.muted}>{row.itemCount} baris · {row.orderCount} pesanan{row.referenceNo ? ` · Ref. ${row.referenceNo}` : ""}</Text>
          {!!row.notes && <Text style={s.muted}>{row.notes}</Text>}
          <B title={`Buka intake ${row.receiptNo}`} disabled={busy} onPress={() => void open(row.id)} />
        </> : tab === "dispatch" ? <>
          <Text style={s.muted}>{formatDateTime(row.dispatchedAt)} · {row.receiptNo || "Tanpa batch"}</Text><Text style={s.body}>Jumlah {formatQty(row.totalQty)} · {row.itemCount} baris</Text>
          <Text style={s.muted}>Diserahkan {row.handedOverByName} · diterima {row.receivedByName || "—"}</Text>{row.items?.map((item: any, i: number) => <Text key={i} style={s.body}>{item.itemName} · {formatQty(item.quantity)} {item.unit}</Text>)}{!!row.notes && <Text style={s.muted}>{row.notes}</Text>}
          {row.intakeBatchId && <B title={`Buka batch ${row.receiptNo}`} disabled={busy} onPress={() => void open(row.intakeBatchId)} />}
        </> : <><Text style={s.body}>{row.itemName} · {row.quantity > 0 ? "+" : ""}{formatQty(row.quantity)}</Text><Text style={s.body}>{row.reason}</Text><Text style={s.muted}>{formatDateTime(row.createdAt)} · {row.createdByName}</Text>{row.intakeBatchId && <B title={`Buka batch ${row.receiptNo}`} disabled={busy} onPress={() => void open(row.intakeBatchId)} />}</>}
      </View>)}
      {!pending && !rows.length && !loaded.error && <Text style={s.muted}>Belum ada data sesuai filter.</Text>}
      <Pager page={page} pages={pages} disabled={busy || pending} onChange={setPage} />
      <B title="Segarkan operasional mitra" disabled={busy} onPress={refresh} />
    </>}
  </View>;
}

const s = StyleSheet.create({
  container: { gap: 10 }, title: { fontSize: 21, color: c.text, fontWeight: "700", letterSpacing: -.5 },
  heading: { color: c.text, fontSize: 16, fontWeight: "700", marginVertical: 4 }, label: { color: c.text, fontSize: 12, fontWeight: "600" },
  name: { color: c.text, fontSize: 14, fontWeight: "600", lineHeight: 20 }, body: { color: c.text, fontSize: 13, lineHeight: 20 },
  muted: { color: c.muted, fontSize: 12, lineHeight: 18 }, error: { color: c.error, fontSize: 13, lineHeight: 20 },
  field: { gap: 5 }, input: { minHeight: 48, borderWidth: 1, borderColor: c.border, borderRadius: 10, padding: 10, backgroundColor: "#F7F9FB", color: c.text, fontSize: 14 },
  button: { minHeight: 48, paddingHorizontal: 10, paddingVertical: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.border, borderRadius: 10, backgroundColor: "white" },
  primary: { backgroundColor: c.primary, borderColor: c.primary }, buttonText: { color: c.primary, fontSize: 13, fontWeight: "600", textAlign: "center" },
  section: { gap: 8, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.border },
  row: { gap: 5, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.border },
  item: { padding: 10, gap: 8, borderWidth: 1, borderColor: c.border, borderRadius: 10 },
  actions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  twoCol: { flexDirection: "row", gap: 6, flexWrap: "wrap" }, cell: { flex: 1, minWidth: 80 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingVertical: 10 }, stat: { width: "46%", gap: 2 }, statNumber: { color: c.text, fontSize: 19, fontWeight: "700" },
  scrim: { flex: 1, backgroundColor: "#111D3466", justifyContent: "center", padding: 16 }, sheet: { maxHeight: "90%", backgroundColor: "white", borderRadius: 16, padding: 14, gap: 10 },
});
