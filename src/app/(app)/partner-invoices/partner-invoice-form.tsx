"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { formatDate, formatIDR, formatNumber, wibDateKey, wibMonthKey } from "@/lib/format";
import { api, describeFieldErrors } from "@/lib/http";
import { computePartnerInvoiceTotals } from "@/lib/pricing";

type PartnerChoice = { id: string; name: string; code: string };

type BillableOrder = {
  id: string;
  orderNo: string;
  receivedAt: string;
  status: string;
  paymentStatus: string;
  total: number;
  paidAmount: number;
  dueAmount: number;
  itemCount: number;
  intakeBatchId: string | null;
  receiptNo: string | null;
  serviceCategoryId: string | null;
  serviceCategoryName: string | null;
};

/** Form penerbitan invoice rekap partner dari pesanan yang belum ditagihkan. */
export function PartnerInvoiceForm({
  partners,
  onDone,
  onCancel,
}: {
  partners: PartnerChoice[];
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [partnerId, setPartnerId] = useState(partners[0]?.id ?? "");
  const [periodStart, setPeriodStart] = useState(`${wibMonthKey()}-01`);
  const [periodEnd, setPeriodEnd] = useState(wibDateKey());
  const [discountType, setDiscountType] = useState<"" | "PERCENT" | "FIXED">("");
  const [discountInput, setDiscountInput] = useState("");
  const [notes, setNotes] = useState("");
  const [orders, setOrders] = useState<BillableOrder[]>([]);
  const [batchFilter, setBatchFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSequence = useRef(0);
  const loadOrders = useCallback(async () => {
    const sequence = ++loadSequence.current;
    if (!partnerId || !periodStart || !periodEnd) {
      setOrders([]);
      setSelected([]);
      setLoading(false); setLoaded(false);
      return;
    }
    setLoading(true);
    setLoaded(false); setOrders([]); setSelected([]); setBatchFilter(""); setCategoryFilter("");
    const result = await api.get<{ orders: BillableOrder[] }>(
      `/api/partner-invoices/billable?partnerId=${partnerId}&from=${periodStart}&to=${periodEnd}`,
    );
    if (sequence !== loadSequence.current) return;
    setLoading(false);
    setLoaded(true);
    if (!result.ok) {
      toastError("Gagal memuat pesanan", result.message);
      return;
    }
    const rows = result.data?.orders ?? [];
    setOrders(rows);
    setSelected([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerId, periodStart, periodEnd]);

  useEffect(() => {
    const timer = setTimeout(() => void loadOrders(), 300);
    return () => { clearTimeout(timer); loadSequence.current++; };
  }, [loadOrders]);

  const visible = orders.filter((order) => (!batchFilter || (order.intakeBatchId ?? "legacy") === batchFilter) && (!categoryFilter || (order.serviceCategoryId ?? "legacy") === categoryFilter));
  const chosen = orders.filter((order) => selected.includes(order.id));
  // Tanpa jenis diskon berarti tidak ada potongan; nilai yang tertinggal di
  // input diabaikan supaya memilih "Tanpa diskon" benar-benar menghapus diskon.
  const discountValueInput = discountType ? Math.max(0, Number(discountInput.replace(/[^\d.]/g, "")) || 0) : 0;
  // Hitung dengan fungsi yang sama seperti server supaya pratinjau di layar
  // tidak pernah berbeda dari nilai yang tersimpan.
  const preview = computePartnerInvoiceTotals(
    chosen.map((order) => ({ total: order.total, paidAmount: order.paidAmount })),
    discountValueInput,
    discountType || null,
  );
  const subtotal = preview.subtotal;
  const discountAmount = preview.discount;
  const total = preview.total;

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!partnerId) {
      setError("Partner wajib dipilih.");
      return;
    }
    if (chosen.length === 0) {
      setError("Pilih minimal satu pesanan yang akan ditagihkan.");
      return;
    }
    if (periodEnd < periodStart) {
      setError("Tanggal akhir periode harus setelah tanggal awal.");
      return;
    }
    if (discountType === "PERCENT" && Math.max(0, Number(discountInput || 0)) > 100) {
      setError("Diskon persen maksimal 100%.");
      return;
    }

    setSaving(true);
    const result = await api.post<{
      id: string;
      invoiceNo: string;
      notification: { status: string; error?: string } | null;
    }>("/api/partner-invoices", {
      partnerId,
      periodStart: new Date(`${periodStart}T00:00:00+07:00`).toISOString(),
      periodEnd: new Date(`${periodEnd}T23:59:59+07:00`).toISOString(),
      discount: discountValueInput,
      discountType: discountType || null,
      notes: notes.trim(),
      orderIds: chosen.map((order) => order.id),
    });
    setSaving(false);

    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError("Gagal menerbitkan invoice", result.message);
      return;
    }

    success("Invoice partner diterbitkan", result.data?.invoiceNo ?? "");
    const notification = result.data?.notification;
    if (notification && ["PENDING", "QUEUED"].includes(notification.status)) {
      success("WhatsApp masuk antrean", "Pantau status di riwayat WhatsApp.");
    } else if (notification && notification.status !== "SENT" && notification.status !== "SIMULATED") {
      toastError(
        "Notifikasi WhatsApp tidak terkirim",
        notification.error ?? "Periksa nomor partner dan konfigurasi WhatsApp.",
      );
    }
    onDone();
    if (result.data?.id) router.push(`/partner-invoices/${result.data.id}`);
    else router.refresh();
  }

  return (
<form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <FormGrid>
        <Field label="Partner" htmlFor="pinv-partner" required>
          <Select id="pinv-partner" value={partnerId} onChange={(event) => { setPartnerId(event.target.value); setOrders([]); setSelected([]); setLoaded(false); }} required>
            <option value="">Pilih partner…</option>
            {partners.map((partner) => (
              <option key={partner.id} value={partner.id}>
                {partner.name} ({partner.code})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Jenis diskon" htmlFor="pinv-discount-type">
          <Select
            id="pinv-discount-type"
            value={discountType}
            onChange={(event) => setDiscountType(event.target.value as typeof discountType)}
          >
            <option value="">Tanpa diskon</option>
            <option value="PERCENT">Persen (%)</option>
            <option value="FIXED">Nominal (Rp)</option>
          </Select>
        </Field>
        <Field
          label={discountType === "PERCENT" ? "Diskon (%)" : "Diskon (Rp)"}
          htmlFor="pinv-discount"
          hint={
            discountType === "PERCENT"
              ? "Dihitung dari subtotal pesanan terpilih."
              : "Potongan langsung dari subtotal."
          }
        >
          <Input
            id="pinv-discount"
            type="number"
            inputMode="numeric"
            min={0}
            max={discountType === "PERCENT" ? 100 : undefined}
            step={discountType === "PERCENT" ? 1 : 1000}
            value={discountInput}
            onChange={(event) => setDiscountInput(event.target.value)}
            placeholder="0"
            disabled={!discountType}
          />
        </Field>
        <Field label="Periode awal" htmlFor="pinv-start" required>
          <Input
            id="pinv-start"
            type="date"
            value={periodStart}
            onChange={(event) => { setPeriodStart(event.target.value); setOrders([]); setSelected([]); setLoaded(false); }}
            required
          />
        </Field>
        <Field label="Periode akhir" htmlFor="pinv-end" required>
          <Input
            id="pinv-end"
            type="date"
            value={periodEnd}
            onChange={(event) => { setPeriodEnd(event.target.value); setOrders([]); setSelected([]); setLoaded(false); }}
            required
          />
        </Field>
      </FormGrid>

      <FormGrid>
        <Field label="Batch intake" htmlFor="pinv-batch"><Select id="pinv-batch" value={batchFilter} onChange={(event) => { setBatchFilter(event.target.value); setCategoryFilter(""); }}><option value="">Semua batch dalam periode</option>{Array.from(new Map(orders.map((order) => [order.intakeBatchId ?? "legacy", order.receiptNo ?? "Tanpa batch (pesanan lama)"]))).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></Field>
        <Field label="Kategori layanan" htmlFor="pinv-category"><Select id="pinv-category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">Semua kategori</option>{Array.from(new Map(orders.filter((order) => !batchFilter || (order.intakeBatchId ?? "legacy") === batchFilter).map((order) => [order.serviceCategoryId ?? "legacy", order.serviceCategoryName ?? "Tanpa kategori (pesanan lama)"]))).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></Field>
      </FormGrid>
      <p className="hint">Pilih batch dan kategori, lalu centang pesanan atau klik Pilih semua. Pilihan sebelumnya tetap tersimpan saat berpindah kategori.</p>
      <div className="space-y-2 rounded-lg border p-3" style={{ borderColor: "rgb(var(--border))" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            Pesanan yang ditagihkan{" "}
            <span className="text-xs text-muted">
              ({formatNumber(chosen.length)} dari {formatNumber(orders.length)})
            </span>
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => setSelected((ids) => [...new Set([...ids, ...visible.map((order) => order.id)])])}
              disabled={loading || orders.length === 0}
            >
              Pilih semua
            </Button>
            <Button
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => setSelected([])}
              disabled={orders.length === 0}
            >
              Kosongkan
            </Button>
            <Button variant="ghost" size="sm" type="button" onClick={() => void loadOrders()} loading={loading}>
              {loading ? null : <RefreshCw className="h-3.5 w-3.5" />}
              Muat ulang
            </Button>
          </div>
        </div>

        <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
          {orders.length === 0 ? (
            <p className="px-1 py-2 text-xs text-muted">
              {loaded
                ? "Tidak ada pesanan yang belum tertagih pada periode ini."
                : "Pilih partner dan periode untuk memuat pesanan."}
            </p>
          ) : (
            visible.map((order) => (
              <label
                key={order.id}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-[rgb(var(--surface-muted))]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Checkbox checked={selected.includes(order.id)} onChange={() => toggle(order.id)} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{order.orderNo}</span>
                    <span className="block text-xs text-muted">
                      {order.serviceCategoryName ?? "Tanpa kategori"} · {order.receiptNo ?? "Tanpa batch"} · {formatDate(order.receivedAt)} · {formatNumber(order.itemCount)} item
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm tabular-nums">{formatIDR(order.dueAmount)}</span>
                  <span className="block text-[11px] text-muted">
                    total {formatIDR(order.total)} · dibayar {formatIDR(order.paidAmount)}
                  </span>
                </span>
              </label>
            ))
          )}
        </div>

        <div className="grid gap-1 border-t pt-2 text-xs" style={{ borderColor: "rgb(var(--border))" }}>
          <div className="flex items-center justify-between">
            <span className="text-muted">Subtotal</span>
            <span className="tabular-nums">{formatIDR(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted">
              Diskon
              {discountType === "PERCENT" && discountAmount > 0
                ? ` (${formatNumber(preview.discountValue)}%)`
                : ""}
            </span>
            <span className="tabular-nums">-{formatIDR(discountAmount)}</span>
          </div>
          <div className="flex items-center justify-between text-sm font-semibold">
            <span>Total tagihan</span>
            <span className="tabular-nums">{formatIDR(total)}</span>
          </div>
        </div>
      </div>

      <Field label="Catatan invoice" htmlFor="pinv-notes" hint="Opsional, tampil pada dokumen invoice.">
        <Textarea
          id="pinv-notes"
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          maxLength={500}
          placeholder="Mis. pembayaran transfer ke rekening BCA …"
        />
      </Field>

      <div className="flex justify-end gap-2 pt-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={saving} disabled={loading || !chosen.length}>
          Terbitkan invoice
        </Button>
      </div>
    </form>
  );
}