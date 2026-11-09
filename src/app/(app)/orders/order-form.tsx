"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { CheckboxField, Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { PAYMENT_METHODS } from "@/lib/constants";
import { formatIDR, formatNumber } from "@/lib/format";
import { api, describeFieldErrors } from "@/lib/http";
import { computeOrderTotals } from "@/lib/pricing";
import {
  AddItemButton,
  OrderItemEditor,
  newItemDraft,
  type ItemDraft,
  type ServiceOption,
  type TreatmentOption,
} from "./order-item-editor";

export type CustomerOption = { id: string; code: string; name: string; phone: string | null };

export type PartnerOption = { id: string; name: string; code: string; serviceCategories?: { id: string; name: string }[] };

/** Baris item hasil prefill dari batch intake partner. */
export type OrderPrefillItem = {
  id: string;
  assigned: boolean;
  legacyReserved?: boolean;
  note?: string | null;
  itemName: string;
  unit: string;
  quantity: number;
  categoryId: string | null;
  /** Berat timbangan dari intake (kg) supaya ikut terbawa ke pesanan. */
  weightKg?: number | null;
};

export type OrderPrefill = {
  partnerId?: string;
  intakeBatchId?: string;
  intakeBatchNo?: string;
  items?: OrderPrefillItem[];
};

type OrderType = "RETAIL" | "PARTNER";

type Totals = ReturnType<typeof computeOrderTotals>;

export function OrderForm({
  customers,
  partners,
  partnerPrices,
  services,
  treatments,
  defaults,
  prefill,
  canOverride,
}: {
  customers: CustomerOption[];
  partners: PartnerOption[];
  partnerPrices: Record<string, Record<string, number>>;
  services: ServiceOption[];
  treatments: TreatmentOption[];
  defaults: { taxRate: number; pickupFee: number; deliveryFee: number };
  prefill?: OrderPrefill;
  canOverride: boolean;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();

  const [orderType, setOrderType] = useState<OrderType>(() => (prefill?.partnerId ? "PARTNER" : "RETAIL"));
  const [partnerId, setPartnerId] = useState(() => prefill?.partnerId ?? "");
  const [customerMode, setCustomerMode] = useState<"existing" | "new">(
    customers.length > 0 ? "existing" : "new",
  );
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");

  /**
   * Key item dipakai sebagai `id`/`htmlFor` field, jadi baris awal harus memakai
   * key deterministik agar render server dan hidrasi client menghasilkan id sama.
   * Baris tambahan hanya dibuat setelah interaksi di browser (`extra-N`).
   */
  const extraItemSequence = useRef(0);

  const [items, setItems] = useState<ItemDraft[]>([newItemDraft("item-1")]);
  const [serviceCategoryId, setServiceCategoryId] = useState("");
  const [intakeItemIds, setIntakeItemIds] = useState<string[]>([]);
  const [discountType, setDiscountType] = useState<"" | "PERCENT" | "FIXED">("");
  const [discountValue, setDiscountValue] = useState("0");
  const [discountReason, setDiscountReason] = useState("");
  const [pickupFee, setPickupFee] = useState(String(defaults.pickupFee));
  const [deliveryFee, setDeliveryFee] = useState(String(defaults.deliveryFee));
  const [additionalFee, setAdditionalFee] = useState("0");
  const [taxRate, setTaxRate] = useState(String(defaults.taxRate));
  const [notes, setNotes] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState("0");
  const [advanceMethod, setAdvanceMethod] = useState("CASH");
  const [sendNotification, setSendNotification] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredCustomers = useMemo(() => {
    const term = customerSearch.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter(
      (row) =>
        row.name.toLowerCase().includes(term) ||
        row.code.toLowerCase().includes(term) ||
        (row.phone ?? "").includes(term),
    );
  }, [customers, customerSearch]);

  const totals: Totals = useMemo(
    () =>
      computeOrderTotals({
        items: items.map((item) => ({
          serviceId: item.serviceId || null,
          serviceName: item.serviceName || "Item",
          serviceUnit: item.serviceUnit,
          quantity: Number(item.quantity || 0),
          unitPrice: Number(item.unitPrice || 0),
          discount: Number(item.discount || 0),
          note: item.note,
          treatments: item.treatments.map((row) => ({
            treatmentId: row.treatmentId,
            name: row.name,
            price: Number(row.price || 0),
            quantity: Number(row.quantity || 0),
          })),
        })),
        discount: discountType ? { type: discountType, value: Number(discountValue || 0) } : undefined,
        pickupFee: Number(pickupFee || 0),
        deliveryFee: Number(deliveryFee || 0),
        additionalFee: Number(additionalFee || 0),
        taxRate: Number(taxRate || 0),
      }),
    [items, discountType, discountValue, pickupFee, deliveryFee, additionalFee, taxRate],
  );

  const selectedPartner = partners.find((row) => row.id === partnerId) ?? null;
  const activePrices = orderType === "PARTNER" ? partnerPrices[partnerId] ?? {} : {};

  /** Menyesuaikan harga tiap baris dengan daftar harga partner (atau katalog). */
  function repriced(current: ItemDraft[], nextPartnerId: string): ItemDraft[] {
    const overrides = partnerPrices[nextPartnerId] ?? {};
    return current.map((item) => {
      if (!item.serviceId) return item;
      const service = services.find((row) => row.id === item.serviceId);
      if (!service) return item;
      return { ...item, unitPrice: String(overrides[item.serviceId] ?? service.price) };
    });
  }

  function changeOrderType(next: OrderType) {
    if (prefill?.intakeBatchId || next === orderType) return;
    setOrderType(next);
    setItems((current) => repriced(current, next === "PARTNER" ? partnerId : ""));
  }

  function changePartner(next: string) {
    if (prefill?.intakeBatchId) return;
    setPartnerId(next);
    setServiceCategoryId("");
    setItems((current) => repriced(current, next));
  }

  function updateItem(key: string, patch: Partial<ItemDraft>) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function removeItem(key: string) {
    setItems((current) => current.filter((item) => item.key !== key));
  }

  function addItem() {
    extraItemSequence.current += 1;
    const draft = newItemDraft(`extra-${extraItemSequence.current}`);
    setItems((current) => [...current, draft]);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const filled = items.filter((item) => item.serviceId);
    if (filled.length === 0) {
      setError("Pilih minimal satu layanan untuk pesanan ini.");
      return;
    }
    if (orderType === "PARTNER" && !partnerId) {
      setError("Pilih partner terlebih dahulu.");
      return;
    }
    if (orderType === "RETAIL" && customerMode === "existing" && !customerId) {
      setError("Pilih pelanggan terlebih dahulu.");
      return;
    }
    if (orderType === "RETAIL" && customerMode === "new" && customerName.trim().length < 2) {
      setError("Nama pelanggan baru minimal 2 karakter.");
      return;
    }

    if (prefill?.intakeBatchId && (!serviceCategoryId || !intakeItemIds.length)) { setError("Pilih kategori layanan dan minimal satu barang intake."); return; }
    setSaving(true);
    const isRetail = orderType === "RETAIL";
    const payload = {
      type: orderType,
      partnerId: isRetail ? null : partnerId,
      intakeBatchId: prefill?.intakeBatchId ?? null,
      serviceCategoryId: isRetail ? null : serviceCategoryId || null,
      intakeItemIds,
      customerId: isRetail && customerMode === "existing" ? customerId : null,
      customerName: isRetail && customerMode === "new" ? customerName.trim() : null,
      customerPhone: isRetail && customerMode === "new" ? customerPhone.trim() : null,
      items: filled.map((item) => ({
        serviceId: item.serviceId,
        serviceName: item.serviceName,
        serviceUnit: item.serviceUnit,
        quantity: Number(item.quantity || 0),
        unitPrice: Number(item.unitPrice || 0),
        discount: Number(item.discount || 0),
        weightKg: item.weightKg.trim() === "" ? null : Number(item.weightKg),
        note: item.note.trim(),
        treatments: item.treatments.map((row) => ({
          treatmentId: row.treatmentId,
          name: row.name,
          price: Number(row.price || 0),
          quantity: Number(row.quantity || 1),
        })),
      })),
      discountType: discountType || null,
      discountValue: Number(discountValue || 0),
      discountReason: discountReason.trim(),
      pickupFee: Number(pickupFee || 0),
      deliveryFee: Number(deliveryFee || 0),
      additionalFee: Number(additionalFee || 0),
      taxRate: Number(taxRate || 0),
      notes: notes.trim(),
      internalNotes: internalNotes.trim(),
      sendNotification,
      advancePayment:
        Number(advanceAmount || 0) > 0
          ? { amount: Number(advanceAmount || 0), method: advanceMethod, note: "Uang muka" }
          : undefined,
    };

    const result = await api.post<{ order: { id: string; orderNo: string } }>("/api/orders", payload);
    setSaving(false);

    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError("Gagal membuat pesanan", result.message);
      return;
    }

    success("Pesanan dibuat", result.data.order.orderNo);
    router.push(`/orders/${result.data.order.id}`);
    router.refresh();
  }


  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error ? <FormError>{error}</FormError> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card>
            <CardBody className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted">Tipe pesanan</span>
              <Button
                size="sm"
                variant={orderType === "RETAIL" ? "primary" : "secondary"}
                disabled={Boolean(prefill?.intakeBatchId)}
                onClick={() => changeOrderType("RETAIL")}
              >
                Retail
              </Button>
              <Button
                size="sm"
                variant={orderType === "PARTNER" ? "primary" : "secondary"}
                onClick={() => changeOrderType("PARTNER")}
                disabled={partners.length === 0}
                title={partners.length === 0 ? "Belum ada partner aktif" : undefined}
              >
                Partner
              </Button>
              {orderType === "PARTNER" ? (
                <span className="text-xs text-muted">B2B · ditagih lewat Invoice Partner</span>
              ) : null}
              {prefill?.intakeBatchNo ? (
                <span className="text-xs text-muted">· Terhubung batch {prefill.intakeBatchNo}</span>
              ) : null}
            </CardBody>
          </Card>

          {orderType === "RETAIL" ? (
            <Card>
              <CardHeader
                title="Pelanggan"
                description="Pilih pelanggan terdaftar atau buat pelanggan baru langsung dari sini."
              />
              <CardBody className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={customerMode === "existing" ? "primary" : "secondary"}
                    onClick={() => setCustomerMode("existing")}
                    disabled={customers.length === 0}
                  >
                    Pelanggan terdaftar
                  </Button>
                  <Button
                    size="sm"
                    variant={customerMode === "new" ? "primary" : "secondary"}
                    onClick={() => setCustomerMode("new")}
                  >
                    Pelanggan baru
                  </Button>
                </div>

                {customerMode === "existing" ? (
                  <FormGrid>
                    <Field label="Cari pelanggan" htmlFor="order-customer-search">
                      <Input
                        id="order-customer-search"
                        value={customerSearch}
                        onChange={(event) => setCustomerSearch(event.target.value)}
                        placeholder="Nama, kode, atau nomor telepon"
                        autoComplete="off"
                      />
                    </Field>
                    <Field label="Pelanggan" htmlFor="order-customer" required>
                      <Select
                        id="order-customer"
                        value={customerId}
                        onChange={(event) => setCustomerId(event.target.value)}
                        required
                      >
                        <option value="">
                          {filteredCustomers.length === 0 ? "Tidak ada pelanggan cocok" : "Pilih pelanggan…"}
                        </option>
                        {filteredCustomers.map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name} · {row.code}
                            {row.phone ? ` · ${row.phone}` : ""}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </FormGrid>
                ) : (
                  <FormGrid>
                    <Field label="Nama pelanggan" htmlFor="order-customer-name" required>
                      <Input
                        id="order-customer-name"
                        value={customerName}
                        onChange={(event) => setCustomerName(event.target.value)}
                        placeholder="Contoh: Ibu Sari"
                        autoComplete="off"
                        minLength={2}
                        maxLength={120}
                        required
                      />
                    </Field>
                    <Field label="Nomor telepon" htmlFor="order-customer-phone" hint="Untuk notifikasi WhatsApp.">
                      <Input
                        id="order-customer-phone"
                        value={customerPhone}
                        onChange={(event) => setCustomerPhone(event.target.value)}
                        placeholder="0812xxxxxxx"
                        inputMode="tel"
                        autoComplete="off"
                        maxLength={24}
                      />
                    </Field>
                  </FormGrid>
                )}
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardHeader
                title="Partner"
                description="Pesanan B2B memakai daftar harga partner dan ditagih lewat Invoice Partner."
              />
              <CardBody className="space-y-3">
                <Field label="Partner" htmlFor="order-partner" required>
                  <Select
                    id="order-partner"
                    disabled={Boolean(prefill?.intakeBatchId)}
                    value={partnerId}
                    onChange={(event) => changePartner(event.target.value)}
                    required
                  >
                    <option value="">Pilih partner…</option>
                    {partners.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name} · {row.code}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Kategori layanan" htmlFor="order-category" required={Boolean(prefill?.intakeBatchId)}>
                  <Select id="order-category" value={serviceCategoryId} onChange={(event) => setServiceCategoryId(event.target.value)}>
                    <option value="">Pilih kategori layanan…</option>
                    {(selectedPartner?.serviceCategories ?? []).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                  </Select>
                </Field>
                <p className="hint">Kelola kategori melalui Partner → Barang & kategori.</p>
                <p className="hint">
                  {selectedPartner
                    ? "Harga item otomatis memakai daftar harga partner; bila belum diatur, harga katalog dipakai."
                    : "Pilih partner agar harga item dan penagihan mengikuti perjanjian B2B."}
                </p>
              </CardBody>
            </Card>
          )}

          {prefill?.intakeBatchId && <Card><CardHeader title="List barang" description="Pilih seluruh jumlah pada setiap baris. Barang yang sudah dipakai tidak dapat dipilih lagi." /><CardBody className="space-y-3">
            {(prefill.items ?? []).map((row) => <CheckboxField key={row.id} label={row.itemName} description={`${formatNumber(row.quantity)} ${row.unit} · ${row.weightKg == null ? "Belum ditimbang" : formatNumber(row.weightKg) + " kg"}${row.legacyReserved ? " · Batch lama sudah memiliki pesanan" : row.assigned ? " · Sudah masuk pesanan" : ""}${row.note ? " · " + row.note : ""}`} disabled={row.assigned} checked={intakeItemIds.includes(row.id)} onChange={(event) => setIntakeItemIds((ids) => event.target.checked ? [...ids, row.id] : ids.filter((id) => id !== row.id))} />)}
            {!(prefill.items ?? []).some((row) => !row.assigned) && <p className="hint">Semua barang sudah masuk pesanan.</p>}
          </CardBody></Card>}
          <Card>
            <CardHeader
              title="Item pesanan"
              description={
                orderType === "PARTNER"
                  ? "Harga memakai daftar harga partner; total dihitung ulang oleh server."
                  : "Harga dihitung ulang di server dari katalog, bukan dari nilai yang dikirim browser."
              }
              actions={<AddItemButton onClick={addItem} />}
            />
            <CardBody className="space-y-3">
              {items.map((item, index) => (
                <OrderItemEditor
                  key={item.key}
                  item={item}
                  index={index}
                  services={services}
                  treatments={treatments}
                  priceOverrides={activePrices}
                  canOverride={canOverride}
                  canRemove={items.length > 1}
                  onChange={(patch) => updateItem(item.key, patch)}
                  onRemove={() => removeItem(item.key)}
                />
              ))}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Catatan" description="Catatan pelanggan dan catatan internal tim." />
            <CardBody>
              <FormGrid>
                <Field label="Catatan untuk pelanggan" htmlFor="order-notes">
                  <Textarea
                    id="order-notes"
                    rows={2}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Contoh: ambil sendiri, jangan pakai pewangi."
                    maxLength={500}
                  />
                </Field>
                <Field label="Catatan internal" htmlFor="order-internal-notes" hint="Tidak dicetak di struk.">
                  <Textarea
                    id="order-internal-notes"
                    rows={2}
                    value={internalNotes}
                    onChange={(event) => setInternalNotes(event.target.value)}
                    placeholder="Contoh: pelanggan langganan, minta dikerjakan pagi."
                    maxLength={500}
                  />
                </Field>
              </FormGrid>
            </CardBody>
          </Card>
        </div>


        <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
          <Card>
            <CardHeader title="Ringkasan" description={`${formatNumber(totals.totalQty)} unit · ${items.length} baris`} />
            <CardBody className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Subtotal</span>
                <span className="tabular-nums">{formatIDR(totals.subtotal)}</span>
              </div>
              {totals.itemDiscount > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Diskon item</span>
                  <span className="tabular-nums" style={{ color: "rgb(var(--danger))" }}>
                    −{formatIDR(totals.itemDiscount)}
                  </span>
                </div>
              ) : null}

              <FormGrid cols={2} className="gap-2">
                <Field label="Jenis diskon" htmlFor="order-discount-type">
                  <Select
                    id="order-discount-type"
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
                  htmlFor="order-discount-value"
                >
                  <Input
                    id="order-discount-value"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={discountType === "PERCENT" ? 100 : undefined}
                    value={discountValue}
                    onChange={(event) => setDiscountValue(event.target.value)}
                    disabled={!discountType}
                  />
                </Field>
              </FormGrid>

              {discountType ? (
                <Field label="Alasan diskon" htmlFor="order-discount-reason">
                  <Input
                    id="order-discount-reason"
                    value={discountReason}
                    onChange={(event) => setDiscountReason(event.target.value)}
                    placeholder="Contoh: pelanggan langganan"
                    maxLength={200}
                  />
                </Field>
              ) : null}

              {totals.discountAmount > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Diskon pesanan</span>
                  <span className="tabular-nums" style={{ color: "rgb(var(--danger))" }}>
                    −{formatIDR(totals.discountAmount)}
                  </span>
                </div>
              ) : null}


              <FormGrid cols={2} className="gap-2">
                <Field label="Antar-jemput (Rp)" htmlFor="order-pickup">
                  <Input
                    id="order-pickup"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={500}
                    value={pickupFee}
                    onChange={(event) => setPickupFee(event.target.value)}
                  />
                </Field>
                <Field label="Pengantaran (Rp)" htmlFor="order-delivery">
                  <Input
                    id="order-delivery"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={500}
                    value={deliveryFee}
                    onChange={(event) => setDeliveryFee(event.target.value)}
                  />
                </Field>
                <Field label="Biaya tambahan (Rp)" htmlFor="order-additional">
                  <Input
                    id="order-additional"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={500}
                    value={additionalFee}
                    onChange={(event) => setAdditionalFee(event.target.value)}
                  />
                </Field>
                <Field label="Pajak (%)" htmlFor="order-tax">
                  <Input
                    id="order-tax"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={taxRate}
                    onChange={(event) => setTaxRate(event.target.value)}
                  />
                </Field>
              </FormGrid>

              {totals.taxAmount > 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted">Pajak</span>
                  <span className="tabular-nums">{formatIDR(totals.taxAmount)}</span>
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-3 border-t pt-3 text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatIDR(totals.total)}</span>
              </div>

              <FormGrid cols={2} className="gap-2">
                <Field label="Uang muka (Rp)" htmlFor="order-advance">
                  <Input
                    id="order-advance"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={500}
                    value={advanceAmount}
                    onChange={(event) => setAdvanceAmount(event.target.value)}
                  />
                </Field>
                <Field label="Metode" htmlFor="order-advance-method">
                  <Select
                    id="order-advance-method"
                    value={advanceMethod}
                    onChange={(event) => setAdvanceMethod(event.target.value)}
                  >
                    {PAYMENT_METHODS.map((method) => (
                      <option key={method.value} value={method.value}>
                        {method.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </FormGrid>

              <CheckboxField
                label="Kirim notifikasi WhatsApp"
                description="Pesan konfirmasi pesanan dikirim ke pelanggan (mode simulasi bila gateway belum aktif)."
                checked={sendNotification}
                onChange={(event) => setSendNotification(event.target.checked)}
              />

              <Button type="submit" loading={saving} className="w-full">
                Simpan pesanan
              </Button>
              <p className="text-center text-xs text-muted">
                Total akhir dihitung ulang oleh server saat pesanan disimpan.
              </p>
            </CardBody>
          </Card>
        </div>
      </div>
    </form>
  );
}

