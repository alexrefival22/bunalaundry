"use client";

import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Image as ImageIcon, RotateCcw, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, SectionTitle } from "@/components/ui/card";
import { CheckboxField, Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { NOTIFICATION_EVENTS, NOTIFICATION_EVENT_LABELS, PLANS, PLAN_LABELS, type NotificationEvent, type Plan } from "@/lib/constants";
import { api, describeFieldErrors } from "@/lib/http";
import type { AppSettings } from "@/lib/settings";
import type { WhatsappConfig } from "@/lib/whatsapp";

type NumericKey =
  | "taxRate"
  | "pickupFee"
  | "deliveryFee"
  | "maxDiscountPercent"
  | "ownerApprovalDiscountPercent";

export type SettingsFormValues = {
  businessName: string;
  tagline: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  logoUrl: string;
  heroImage: string;
  timezone: string;
  currency: string;
  plan: Plan;
  orderPrefix: string;
  invoicePrefix: string;
  taxRate: string;
  pickupFee: string;
  deliveryFee: string;
  maxDiscountPercent: string;
  ownerApprovalDiscountPercent: string;
  invoiceAccent: string;
  invoiceFooter: string;
  invoiceTerms: string;
  paymentInfo: string;
  invoiceBrandingEnabled: boolean;
  invoiceShowPartnerIdentity: boolean;
  invoiceLogoEnabled: boolean;
  whatsappEnabled: boolean;
  whatsappSimulate: boolean;
  whatsappSender: string;
  whatsappProvider: "meta" | "fonnte" | "wablas" | "gateway";
  whatsappFonnteToken: string;
  whatsappWablasToken: string;
  whatsappWablasUrl: string;
  notifyOnStatusChange: boolean;
  templates: Record<NotificationEvent, string>;
  qrisEnabled: boolean;
  qrisImage: string;
  qrisMerchantName: string;
  qrisInstructions: string;
  qrisWhatsappNumber: string;
};

function toForm(settings: AppSettings): SettingsFormValues {
  return {
    businessName: settings.businessName,
    tagline: settings.tagline,
    phone: settings.phone,
    whatsapp: settings.whatsapp,
    email: settings.email,
    address: settings.address,
    logoUrl: settings.logoUrl,
    heroImage: settings.heroImage,
    timezone: settings.timezone,
    currency: settings.currency,
    plan: settings.plan,
    orderPrefix: settings.orderPrefix,
    invoicePrefix: settings.invoicePrefix,
    taxRate: String(settings.taxRate),
    pickupFee: String(settings.pickupFee),
    deliveryFee: String(settings.deliveryFee),
    maxDiscountPercent: String(settings.maxDiscountPercent),
    ownerApprovalDiscountPercent: String(settings.ownerApprovalDiscountPercent),
    invoiceAccent: settings.invoiceAccent,
    invoiceFooter: settings.invoiceFooter,
    invoiceTerms: settings.invoiceTerms,
    paymentInfo: settings.paymentInfo,
    invoiceBrandingEnabled: settings.invoiceBrandingEnabled,
    invoiceShowPartnerIdentity: settings.invoiceShowPartnerIdentity,
    invoiceLogoEnabled: settings.invoiceLogoEnabled,
    whatsappEnabled: settings.whatsappEnabled,
    whatsappSimulate: settings.whatsappSimulate,
    whatsappSender: settings.whatsappSender,
    whatsappProvider: settings.whatsappProvider,
    whatsappFonnteToken: settings.whatsappFonnteToken,
    whatsappWablasToken: settings.whatsappWablasToken,
    whatsappWablasUrl: settings.whatsappWablasUrl,
    notifyOnStatusChange: settings.notifyOnStatusChange,
    templates: { ...settings.templates },
    qrisEnabled: settings.qrisEnabled,
    qrisImage: settings.qrisImage,
    qrisMerchantName: settings.qrisMerchantName,
    qrisInstructions: settings.qrisInstructions,
    qrisWhatsappNumber: settings.qrisWhatsappNumber,
  };
}

/** Angka rupiah/persen: string kosong dianggap 0, nilai negatif dijepit ke 0. */
function numeric(value: string): number {
  const parsed = Number(value.replace(/[^\d.-]/g, ""));
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed);
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody className="space-y-4">{children}</CardBody>
    </Card>
  );
}


export function SettingsForm({
  initial,
  defaultTemplates,
  canManage,
  whatsapp,
}: {
  initial: AppSettings;
  defaultTemplates: Record<NotificationEvent, string>;
  canManage: boolean;
  whatsapp: WhatsappConfig;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [values, setValues] = useState<SettingsFormValues>(() => toForm(initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [heroUploading, setHeroUploading] = useState(false);
  const [qrisUploading, setQrisUploading] = useState(false);
  const [previewEvent, setPreviewEvent] = useState<NotificationEvent>("READY");
  const logoInputRef = useRef<HTMLInputElement>(null);
  const heroInputRef = useRef<HTMLInputElement>(null);
  const qrisInputRef = useRef<HTMLInputElement>(null);

  function set<K extends keyof SettingsFormValues>(key: K, value: SettingsFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function setNumeric(key: NumericKey, value: string) {
    set(key, value);
  }

  function setTemplate(event: NotificationEvent, value: string) {
    setValues((current) => ({ ...current, templates: { ...current.templates, [event]: value } }));
  }

  async function onLogoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      toastError("Format tidak didukung", "Logo harus berupa PNG, JPEG, atau WebP.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toastError("File terlalu besar", "Ukuran logo maksimal 2 MB.");
      event.target.value = "";
      return;
    }

    setLogoUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/settings/logo", { method: "POST", body: formData });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toastError("Gagal mengunggah logo", payload?.error?.message ?? "Silakan coba lagi.");
        return;
      }
      const next = (payload as { data?: { settings?: AppSettings } } | null)?.data?.settings;
      if (next) {
        set("logoUrl", next.logoUrl);
        set("invoiceLogoEnabled", true);
      }
      success("Logo diperbarui", "Logo baru langsung dipakai pada invoice.");
    } catch {
      toastError("Gagal mengunggah logo", "Tidak dapat terhubung ke server.");
    } finally {
      setLogoUploading(false);
      event.target.value = "";
    }
  }

  async function onRemoveLogo() {
    setLogoUploading(true);
    try {
      const response = await fetch("/api/settings/logo", { method: "DELETE" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toastError("Gagal menghapus logo", payload?.error?.message ?? "Silakan coba lagi.");
        return;
      }
      set("logoUrl", "");
      set("invoiceLogoEnabled", false);
      success("Logo dihapus", "Invoice kini tampil tanpa logo.");
    } catch {
      toastError("Gagal menghapus logo", "Tidak dapat terhubung ke server.");
    } finally {
      setLogoUploading(false);
    }
  }

  async function onHeroFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      toastError("Format tidak didukung", "Gambar hero harus berupa PNG, JPEG, atau WebP.");
      event.target.value = "";
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toastError("File terlalu besar", "Ukuran gambar hero maksimal 3 MB.");
      event.target.value = "";
      return;
    }

    setHeroUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/settings/hero", { method: "POST", body: formData });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toastError("Gagal mengunggah gambar hero", payload?.error?.message ?? "Silakan coba lagi.");
        return;
      }
      const next = (payload as { data?: { settings?: AppSettings } } | null)?.data?.settings;
      if (next) set("heroImage", next.heroImage);
      success("Gambar hero diperbarui", "Gambar baru langsung tampil di beranda.");
    } catch {
      toastError("Gagal mengunggah gambar hero", "Tidak dapat terhubung ke server.");
    } finally {
      setHeroUploading(false);
      event.target.value = "";
    }
  }

  async function onRemoveHero() {
    setHeroUploading(true);
    try {
      const response = await fetch("/api/settings/hero", { method: "DELETE" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toastError("Gagal menghapus gambar hero", payload?.error?.message ?? "Silakan coba lagi.");
        return;
      }
      set("heroImage", "");
      success("Gambar hero dihapus", "Beranda kembali memakai gambar bawaan.");
    } catch {
      toastError("Gagal menghapus gambar hero", "Tidak dapat terhubung ke server.");
    } finally {
      setHeroUploading(false);
    }
  }

  async function onQrisFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      toastError("Format tidak didukung", "Gambar QRIS harus berupa PNG, JPEG, atau WebP.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toastError("File terlalu besar", "Ukuran gambar QRIS maksimal 2 MB.");
      event.target.value = "";
      return;
    }

    setQrisUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/settings/qris", { method: "POST", body: formData });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toastError("Gagal mengunggah QRIS", payload?.error?.message ?? "Silakan coba lagi.");
        return;
      }
      const next = (payload as { data?: { settings?: AppSettings } } | null)?.data?.settings;
      if (next) set("qrisImage", next.qrisImage);
      success("QRIS diperbarui", "Gambar QRIS baru siap dipakai pelanggan.");
    } catch {
      toastError("Gagal mengunggah QRIS", "Tidak dapat terhubung ke server.");
    } finally {
      setQrisUploading(false);
      event.target.value = "";
    }
  }

  async function onRemoveQris() {
    if (!confirm("Hapus gambar QRIS? Pembayaran QRIS akan otomatis dinonaktifkan.")) return;
    setQrisUploading(true);
    try {
      const response = await fetch("/api/settings/qris", { method: "DELETE" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toastError("Gagal menghapus QRIS", payload?.error?.message ?? "Silakan coba lagi.");
        return;
      }
      set("qrisImage", "");
      set("qrisEnabled", false);
      success("QRIS dihapus", "Pelanggan tidak dapat membayar via QRIS sampai gambar diunggah ulang.");
    } catch {
      toastError("Gagal menghapus QRIS", "Tidak dapat terhubung ke server.");
    } finally {
      setQrisUploading(false);
    }
  }

  const previewVars: Record<string, string> = {
    customer: "Ibu Sari",
    partner: "Hotel Mawar",
    order_no: "BL-ORD-20261021-0001",
    invoice_no: "BL-PINV-20261021-0001",
    period: "01 Okt 2026 - 20 Okt 2026",
    order_count: "12",
    due_date: "04 Nov 2026",
    total: "Rp 75.000",
    payment_status: "Belum Dibayar",
    due: "22 Okt 2026, 14:00",
    business: values.businessName.trim() || "Buna Laundry",
    invoice_url: "https://buna.local/invoice/xxxxxxxx",
    tracking_url: "https://buna.local/lacak?orderNo=BL-ORD-20261021-0001",
    payment_info: values.paymentInfo.trim(),
  };

  function previewMessage(template: string): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => previewVars[key] ?? match);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setError(null);

    const patch: Record<string, string> = {
      "business.name": values.businessName.trim(),
      "business.tagline": values.tagline.trim(),
      "business.phone": values.phone.trim(),
      "business.whatsapp": values.whatsapp.trim(),
      "business.email": values.email.trim(),
      "business.address": values.address.trim(),
      "business.timezone": values.timezone.trim() || "Asia/Jakarta",
      "business.currency": values.currency.trim() || "IDR",
      "business.plan": values.plan,
      "business.orderPrefix": values.orderPrefix.trim() || "BL-ORD",
      "business.invoicePrefix": values.invoicePrefix.trim() || "BL-INV",
      "business.taxRate": String(numeric(values.taxRate)),
      "business.pickupFee": String(numeric(values.pickupFee)),
      "business.deliveryFee": String(numeric(values.deliveryFee)),
      "business.maxDiscountPercent": String(numeric(values.maxDiscountPercent)),
      "business.ownerApprovalDiscountPercent": String(numeric(values.ownerApprovalDiscountPercent)),
      "invoice.accent": values.invoiceAccent.trim() || "#1d68d8",
      "invoice.footer": values.invoiceFooter.trim(),
      "invoice.terms": values.invoiceTerms.trim(),
      "invoice.paymentInfo": values.paymentInfo.trim(),
      "invoice.brandingEnabled": String(values.invoiceBrandingEnabled),
      "invoice.showPartnerIdentity": String(values.invoiceShowPartnerIdentity),
      "invoice.logoEnabled": String(values.invoiceLogoEnabled),
      "whatsapp.enabled": String(values.whatsappEnabled),
      "whatsapp.simulate": String(values.whatsappSimulate),
      "whatsapp.sender": values.whatsappSender.trim(),
      "whatsapp.provider": values.whatsappProvider,
      "whatsapp.fonnteToken": values.whatsappFonnteToken.trim(),
      "whatsapp.wablasToken": values.whatsappWablasToken.trim(),
      "whatsapp.wablasUrl": values.whatsappWablasUrl.trim(),
      "whatsapp.notifyOnStatusChange": String(values.notifyOnStatusChange),
      "whatsapp.templates": JSON.stringify(values.templates),
      "qris.enabled": String(values.qrisEnabled && Boolean(values.qrisImage.trim())),
      "qris.merchantName": values.qrisMerchantName.trim(),
      "qris.instructions": values.qrisInstructions.trim(),
      "qris.whatsappNumber": values.qrisWhatsappNumber.trim(),
    };

    const result = await api.patch<{ settings: AppSettings }>("/api/settings", { values: patch });
    setSaving(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError("Gagal menyimpan pengaturan", result.message);
      return;
    }

    success("Pengaturan disimpan", "Perubahan langsung berlaku untuk pesanan dan invoice berikutnya.");
    router.refresh();
  }

  const readOnly = !canManage;

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error ? <FormError>{error}</FormError> : null}
      {readOnly ? (
        <p
          className="rounded-lg px-3 py-2 text-xs font-medium"
          style={{ backgroundColor: "rgb(var(--warning-soft))", color: "rgb(var(--warning))" }}
        >
          Anda hanya dapat melihat pengaturan. Perubahan memerlukan izin <strong>settings.manage</strong> (Owner).
        </p>
      ) : null}

      <Section
        title="Identitas bisnis"
        description="Nama, kontak, dan logo yang tampil di aplikasi, invoice, serta pesan WhatsApp."
      >
        <FormGrid>
          <Field label="Nama bisnis" htmlFor="business-name" required>
            <Input
              id="business-name"
              value={values.businessName}
              onChange={(event) => set("businessName", event.target.value)}
              maxLength={120}
              disabled={readOnly}
              required
            />
          </Field>
          <Field label="Tagline" htmlFor="business-tagline" hint="Muncul di header invoice bila branding aktif.">
            <Input
              id="business-tagline"
              value={values.tagline}
              onChange={(event) => set("tagline", event.target.value)}
              maxLength={140}
              disabled={readOnly}
            />
          </Field>
          <Field label="Nomor telepon" htmlFor="business-phone">
            <Input
              id="business-phone"
              value={values.phone}
              onChange={(event) => set("phone", event.target.value)}
              placeholder="021-xxxxxxx"
              maxLength={24}
              disabled={readOnly}
            />
          </Field>
          <Field label="Nomor WhatsApp bisnis" htmlFor="business-whatsapp" hint="Format 08xx atau 62xx.">
            <Input
              id="business-whatsapp"
              value={values.whatsapp}
              onChange={(event) => set("whatsapp", event.target.value)}
              placeholder="0812xxxxxxx"
              inputMode="tel"
              maxLength={24}
              disabled={readOnly}
            />
          </Field>
          <Field label="Email" htmlFor="business-email">
            <Input
              id="business-email"
              type="email"
              value={values.email}
              onChange={(event) => set("email", event.target.value)}
              placeholder="halo@bunalaundry.id"
              maxLength={160}
              disabled={readOnly}
            />
          </Field>
          <Field
            label="Logo"
            htmlFor="business-logo"
            hint="Gunakan PNG/JPEG tanpa ruang transparan/putih berlebih (tight-crop) agar logo tampil tepat di tengah invoice web & PDF. WebP tidak ikut ditampilkan di PDF. Maksimal 2 MB."
          >
            <div className="flex items-center gap-4">
              <div
                className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border"
                style={{ backgroundColor: "rgb(var(--surface-muted))" }}
              >
                {values.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={values.logoUrl} alt="Pratinjau logo bisnis" className="h-full w-full object-contain" />
                ) : (
                  <ImageIcon className="h-6 w-6 text-muted" />
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={logoUploading}
                    disabled={readOnly}
                    onClick={() => logoInputRef.current?.click()}
                  >
                    {!logoUploading ? <Upload className="h-3.5 w-3.5" /> : null}
                    {values.logoUrl ? "Ganti logo" : "Unggah logo"}
                  </Button>
                  {values.logoUrl ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={readOnly || logoUploading}
                      onClick={onRemoveLogo}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus logo
                    </Button>
                  ) : null}
                </div>
                {values.logoUrl ? <p className="truncate text-xs text-muted">{values.logoUrl}</p> : null}
              </div>
            </div>
            <input
              ref={logoInputRef}
              id="business-logo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={readOnly}
              onChange={onLogoFile}
            />
          </Field>
          <Field
            label="Gambar hero (beranda)"
            htmlFor="business-hero"
            hint="PNG, JPEG, atau WebP, maksimal 3 MB, rasio disarankan 4:3. Ditampilkan di bagian atas beranda."
          >
            <div className="flex items-center gap-4">
              <div
                className="flex aspect-[4/3] w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border"
                style={{ backgroundColor: "rgb(var(--surface-muted))" }}
              >
                {values.heroImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={values.heroImage} alt="Pratinjau gambar hero" className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon className="h-6 w-6 text-muted" />
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={heroUploading}
                    disabled={readOnly}
                    onClick={() => heroInputRef.current?.click()}
                  >
                    {!heroUploading ? <Upload className="h-3.5 w-3.5" /> : null}
                    {values.heroImage ? "Ganti gambar" : "Unggah gambar"}
                  </Button>
                  {values.heroImage ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={readOnly || heroUploading}
                      onClick={onRemoveHero}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus gambar
                    </Button>
                  ) : null}
                </div>
                {values.heroImage ? <p className="truncate text-xs text-muted">{values.heroImage}</p> : null}
              </div>
            </div>
            <input
              ref={heroInputRef}
              id="business-hero"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={readOnly}
              onChange={onHeroFile}
            />
          </Field>
        </FormGrid>

        <Field label="Alamat" htmlFor="business-address">
          <Textarea
            id="business-address"
            rows={2}
            value={values.address}
            onChange={(event) => set("address", event.target.value)}
            maxLength={400}
            disabled={readOnly}
          />
        </Field>

        <FormGrid cols={3}>
          <Field label="Zona waktu" htmlFor="business-timezone" hint="Dipakai untuk tanggal pesanan & laporan.">
            <Select
              id="business-timezone"
              value={values.timezone}
              onChange={(event) => set("timezone", event.target.value)}
              disabled={readOnly}
            >
              <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
              <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
              <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
              <option value="Asia/Pontianak">Asia/Pontianak (WIB)</option>
            </Select>
          </Field>
          <Field label="Mata uang" htmlFor="business-currency" hint="Format angka mengikuti IDR (tanpa desimal).">
            <Select
              id="business-currency"
              value={values.currency}
              onChange={(event) => set("currency", event.target.value)}
              disabled={readOnly}
            >
              <option value="IDR">IDR — Rupiah</option>
            </Select>
          </Field>
          <Field label="Paket langganan" htmlFor="business-plan" hint="Menentukan fitur premium yang aktif.">
            <Select
              id="business-plan"
              value={values.plan}
              onChange={(event) => set("plan", event.target.value as Plan)}
              disabled={readOnly}
            >
              {PLANS.map((plan) => (
                <option key={plan} value={plan}>
                  {PLAN_LABELS[plan]}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
      </Section>

      <Section
        title="Operasional, diskon & pajak"
        description="Prefix nomor dokumen, tarif pajak default, biaya antar-jemput, dan batas diskon."
      >
        <FormGrid>
          <Field label="Prefix nomor pesanan" htmlFor="order-prefix" hint="Contoh hasil: BL-ORD-20261021-0001.">
            <Input
              id="order-prefix"
              value={values.orderPrefix}
              onChange={(event) => set("orderPrefix", event.target.value.toUpperCase())}
              maxLength={16}
              disabled={readOnly}
            />
          </Field>
          <Field label="Prefix nomor invoice" htmlFor="invoice-prefix" hint="Contoh hasil: BL-INV-20261021-0001.">
            <Input
              id="invoice-prefix"
              value={values.invoicePrefix}
              onChange={(event) => set("invoicePrefix", event.target.value.toUpperCase())}
              maxLength={16}
              disabled={readOnly}
            />
          </Field>
          <Field label="Tarif pajak default (%)" htmlFor="tax-rate" hint="Diterapkan pada pesanan baru; bisa diubah per pesanan.">
            <Input
              id="tax-rate"
              type="number"
              min={0}
              max={100}
              step={1}
              value={values.taxRate}
              onChange={(event) => setNumeric("taxRate", event.target.value)}
              disabled={readOnly}
            />
          </Field>
          <Field label="Batas diskon (%)" htmlFor="max-discount" hint="Diskon di atas batas ini ditolak sistem.">
            <Input
              id="max-discount"
              type="number"
              min={0}
              max={100}
              step={1}
              value={values.maxDiscountPercent}
              onChange={(event) => setNumeric("maxDiscountPercent", event.target.value)}
              disabled={readOnly}
            />
          </Field>
          <Field
            label="Ambang persetujuan Owner (%)"
            htmlFor="owner-discount"
            hint="Diskon di atas nilai ini memerlukan persetujuan Owner."
          >
            <Input
              id="owner-discount"
              type="number"
              min={0}
              max={100}
              step={1}
              value={values.ownerApprovalDiscountPercent}
              onChange={(event) => setNumeric("ownerApprovalDiscountPercent", event.target.value)}
              disabled={readOnly}
            />
          </Field>
          <Field label="Biaya antar-jemput default" htmlFor="pickup-fee" hint="Dalam rupiah, 0 = gratis.">
            <Input
              id="pickup-fee"
              type="number"
              min={0}
              step={500}
              value={values.pickupFee}
              onChange={(event) => setNumeric("pickupFee", event.target.value)}
              disabled={readOnly}
            />
          </Field>
          <Field label="Biaya pengantaran default" htmlFor="delivery-fee" hint="Dalam rupiah, 0 = gratis.">
            <Input
              id="delivery-fee"
              type="number"
              min={0}
              step={500}
              value={values.deliveryFee}
              onChange={(event) => setNumeric("deliveryFee", event.target.value)}
              disabled={readOnly}
            />
          </Field>
        </FormGrid>

        {numeric(values.maxDiscountPercent) < numeric(values.ownerApprovalDiscountPercent) ? (
          <p className="flex items-start gap-2 text-xs" style={{ color: "rgb(var(--warning))" }}>
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Ambang persetujuan Owner lebih besar dari batas diskon, sehingga persetujuan tidak pernah diperlukan.
          </p>
        ) : null}
      </Section>

      <Section
        title="Invoice & branding"
        description="Warna aksen, catatan kaki, syarat, dan informasi pembayaran yang tercetak pada invoice."
      >
        <FormGrid>
          <Field label="Warna aksen invoice" htmlFor="invoice-accent" hint="Format hex, mis. #1d68d8.">
            <div className="flex items-center gap-2">
              <input
                id="invoice-accent"
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(values.invoiceAccent) ? values.invoiceAccent : "#1d68d8"}
                onChange={(event) => set("invoiceAccent", event.target.value)}
                disabled={readOnly}
                className="h-10 w-12 cursor-pointer rounded-lg border"
                aria-label="Pilih warna aksen invoice"
              />
              <Input
                value={values.invoiceAccent}
                onChange={(event) => set("invoiceAccent", event.target.value)}
                maxLength={7}
                disabled={readOnly}
                aria-label="Kode warna aksen invoice"
              />
            </div>
          </Field>
          <Field label="Informasi pembayaran" htmlFor="invoice-payment-info" hint="Contoh: Transfer BCA 1234567890 a.n. Buna Laundry.">
            <Input
              id="invoice-payment-info"
              value={values.paymentInfo}
              onChange={(event) => set("paymentInfo", event.target.value)}
              maxLength={300}
              disabled={readOnly}
            />
          </Field>
        </FormGrid>

        <FormGrid>
          <Field label="Catatan kaki invoice" htmlFor="invoice-footer">
            <Textarea
              id="invoice-footer"
              rows={2}
              value={values.invoiceFooter}
              onChange={(event) => set("invoiceFooter", event.target.value)}
              maxLength={300}
              disabled={readOnly}
            />
          </Field>
          <Field label="Syarat & ketentuan" htmlFor="invoice-terms">
            <Textarea
              id="invoice-terms"
              rows={2}
              value={values.invoiceTerms}
              onChange={(event) => set("invoiceTerms", event.target.value)}
              maxLength={500}
              disabled={readOnly}
            />
          </Field>
        </FormGrid>

        <div className="grid gap-1 sm:grid-cols-3">
          <CheckboxField
            label="Aktifkan branding invoice"
            description="Header bisnis dan warna aksen ditampilkan."
            checked={values.invoiceBrandingEnabled}
            onChange={(event) => set("invoiceBrandingEnabled", event.target.checked)}
            disabled={readOnly}
          />
          <CheckboxField
            label="Tampilkan identitas partner"
            description="Cantumkan nama partner pada invoice pesanan partner."
            checked={values.invoiceShowPartnerIdentity}
            onChange={(event) => set("invoiceShowPartnerIdentity", event.target.checked)}
            disabled={readOnly}
          />
          <CheckboxField
            label="Tampilkan logo"
            description="Tampilkan logo yang sudah diunggah pada invoice."
            checked={values.invoiceLogoEnabled}
            onChange={(event) => set("invoiceLogoEnabled", event.target.checked)}
            disabled={readOnly || !values.logoUrl.trim()}
          />
        </div>
        {values.invoiceLogoEnabled && !values.logoUrl.trim() ? (
          <p className="flex items-start gap-2 text-xs" style={{ color: "rgb(var(--warning))" }}>
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Logo belum diunggah. Unggah logo di bagian identitas bisnis agar invoice menampilkannya.
          </p>
        ) : null}
      </Section>

      <Section
        title="Pembayaran QRIS"
        description="Tampilkan QRIS statis merchant di halaman lacak pesanan. Verifikasi pembayaran tetap manual oleh admin."
      >
        <CheckboxField
          label="Aktifkan pembayaran QRIS"
          description="Tombol Bayar Sekarang hanya muncul bila aktif dan gambar QRIS sudah diunggah."
          checked={values.qrisEnabled}
          onChange={(event) => set("qrisEnabled", event.target.checked)}
          disabled={readOnly}
        />

        <Field
          label="Gambar QRIS merchant"
          htmlFor="qris-image"
          hint="PNG/JPEG/WebP, maksimal 2 MB. Gunakan gambar QRIS resmi GoPay Merchant apa adanya (jangan di-crop/diedit)."
        >
          <div className="flex flex-wrap items-center gap-4">
            <div
              className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border"
              style={{ backgroundColor: "rgb(var(--surface-muted))" }}
            >
              {values.qrisImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={values.qrisImage} alt="Pratinjau QRIS" className="h-full w-full object-contain" />
              ) : (
                <ImageIcon className="h-6 w-6 text-muted" />
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={qrisUploading}
                  disabled={readOnly}
                  onClick={() => qrisInputRef.current?.click()}
                >
                  {!qrisUploading ? <Upload className="h-3.5 w-3.5" /> : null}
                  {values.qrisImage ? "Ganti QRIS" : "Unggah QRIS"}
                </Button>
                {values.qrisImage ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={readOnly || qrisUploading}
                    onClick={onRemoveQris}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus QRIS
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted">
                {values.qrisEnabled && !values.qrisImage
                  ? "Aktif, tetapi gambar QRIS belum ada — pelanggan tidak akan melihat tombol bayar."
                  : "Gambar disimpan di direktori upload persisten (UPLOAD_DIR), di luar folder build."}
              </p>
            </div>
          </div>
          <input
            ref={qrisInputRef}
            id="qris-image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={readOnly}
            onChange={onQrisFile}
          />
        </Field>

        <FormGrid>
          <Field
            label="Nama merchant"
            htmlFor="qris-merchant-name"
            hint="Ditampilkan pada panel pembayaran pelanggan."
          >
            <Input
              id="qris-merchant-name"
              value={values.qrisMerchantName}
              onChange={(event) => set("qrisMerchantName", event.target.value)}
              maxLength={80}
              placeholder="Buna Laundry"
              disabled={readOnly}
            />
          </Field>
          <Field
            label="Nomor WhatsApp konfirmasi"
            htmlFor="qris-wa-number"
            hint="Nomor admin tujuan bukti pembayaran (08xx atau 62xx)."
          >
            <Input
              id="qris-wa-number"
              value={values.qrisWhatsappNumber}
              onChange={(event) => set("qrisWhatsappNumber", event.target.value)}
              maxLength={20}
              inputMode="tel"
              placeholder="0812xxxxxxx"
              disabled={readOnly}
            />
          </Field>
        </FormGrid>

        <Field
          label="Instruksi pembayaran"
          htmlFor="qris-instructions"
          hint="Tampil di bawah gambar QRIS pada halaman pelacakan."
        >
          <Textarea
            id="qris-instructions"
            rows={3}
            value={values.qrisInstructions}
            onChange={(event) => set("qrisInstructions", event.target.value)}
            maxLength={600}
            disabled={readOnly}
          />
        </Field>
      </Section>

      <Section
        title="Notifikasi WhatsApp"
        description="Status pengiriman, preferensi notifikasi, dan template pesan untuk setiap kejadian."
      >
        <div
          className="rounded-lg px-3 py-2.5 text-xs"
          style={{
            backgroundColor: whatsapp.configured ? "rgb(var(--success-soft))" : "rgb(var(--warning-soft))",
            color: whatsapp.configured ? "rgb(var(--success))" : "rgb(var(--warning))",
          }}
        >
          <p className="flex items-center gap-2 font-semibold">
            {whatsapp.configured ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
            {whatsapp.configured ? "Provider WhatsApp terhubung" : "Provider WhatsApp belum dikonfigurasi"}
          </p>
          <p className="mt-1 leading-relaxed">
            {whatsapp.simulated
              ? "Mode simulasi aktif: pesan hanya dicatat di riwayat notifikasi tanpa dikirim keluar."
              : "Mode simulasi nonaktif: pesan benar-benar dikirim ke nomor tujuan."}
            {whatsapp.missing.length > 0
              ? ` Variabel lingkungan yang belum diisi: ${whatsapp.missing.join(", ")}.`
              : ""}
          </p>
          <p className="mt-1 text-[11px] opacity-80">
            Provider aktif:{" "}
            {whatsapp.provider === "gateway" ? "BUNA WhatsApp Gateway" : whatsapp.provider === "fonnte"
              ? "Fonnte"
              : whatsapp.provider === "wablas"
                ? "Wablas"
                : "WhatsApp Cloud API (Meta)"}
            .
            {whatsapp.provider === "gateway" ? " Token dan aktivasi worker dikonfigurasi di server." : whatsapp.provider === "fonnte" || whatsapp.provider === "wablas"
              ? " Isi token di bawah untuk pengiriman nyata."
              : " Isi WHATSAPP_PHONE_NUMBER_ID dan WHATSAPP_ACCESS_TOKEN di environment untuk pengiriman nyata."}
          </p>
        </div>

        <div className="grid gap-1 sm:grid-cols-3">
          <CheckboxField
            label="Aktifkan notifikasi WhatsApp"
            description="Mematikan opsi ini menghentikan semua pengiriman."
            checked={values.whatsappEnabled}
            onChange={(event) => set("whatsappEnabled", event.target.checked)}
            disabled={readOnly}
          />
          <CheckboxField
            label="Mode simulasi"
            description="Pesan dicatat sebagai SIMULATED, tidak dikirim."
            checked={values.whatsappSimulate}
            onChange={(event) => set("whatsappSimulate", event.target.checked)}
            disabled={readOnly}
          />
          <CheckboxField
            label="Kirim saat status berubah"
            description="Berlaku untuk status siap, diantar, dan selesai."
            checked={values.notifyOnStatusChange}
            onChange={(event) => set("notifyOnStatusChange", event.target.checked)}
            disabled={readOnly}
          />
        </div>

        <Field label="Nama pengirim (opsional)" htmlFor="whatsapp-sender" hint="Ditampilkan pada pesan bila provider mendukung.">
          <Input
            id="whatsapp-sender"
            value={values.whatsappSender}
            onChange={(event) => set("whatsappSender", event.target.value)}
            maxLength={60}
            disabled={readOnly}
          />
        </Field>

        <Field
          label="Provider WhatsApp"
          htmlFor="whatsapp-provider"
          hint="Fonnte & Wablas memakai token perangkat; Cloud API memakai kredensial Meta di environment."
        >
          <Select
            id="whatsapp-provider"
            value={values.whatsappProvider}
            onChange={(event) => set("whatsappProvider", event.target.value as "meta" | "fonnte" | "wablas" | "gateway")}
            disabled={readOnly}
          >
            <option value="meta">WhatsApp Cloud API (Meta)</option>
            <option value="fonnte">Fonnte</option>
            <option value="wablas">Wablas</option>
            <option value="gateway">BUNA WhatsApp Gateway</option>
          </Select>
        </Field>

        {values.whatsappProvider === "gateway" && (<p className="text-sm text-muted">Gateway BUNA: https://wa-api.bunalaundry.com. Token rahasia dikonfigurasi di server. Pesan disimpan dalam antrean; status belum pasti perlu diperiksa sebelum pengiriman ulang.</p>)}
        {values.whatsappProvider === "fonnte" ? (
          <Field
            label="Token Fonnte"
            htmlFor="whatsapp-fonnte-token"
            hint={readOnly ? "Hanya Owner yang dapat melihat dan mengubah token." : "Token rahasia dari dashboard Fonnte; disimpan di database."}
          >
            <Input
              id="whatsapp-fonnte-token"
              type="password"
              value={values.whatsappFonnteToken}
              onChange={(event) => set("whatsappFonnteToken", event.target.value)}
              maxLength={200}
              disabled={readOnly}
              placeholder={readOnly ? "••••••••" : "Token perangkat Fonnte"}
              autoComplete="off"
            />
          </Field>
        ) : null}

        {values.whatsappProvider === "wablas" ? (
          <>
            <Field
              label="URL Server Wablas"
              htmlFor="whatsapp-wablas-url"
              hint="Base URL subdomain Wablas dari dashboard, mis. https://namaanda.wablas.com."
            >
              <Input
                id="whatsapp-wablas-url"
                type="url"
                value={values.whatsappWablasUrl}
                onChange={(event) => set("whatsappWablasUrl", event.target.value)}
                maxLength={200}
                disabled={readOnly}
                placeholder="https://xxx.wablas.com"
                autoComplete="off"
              />
            </Field>
            <Field
              label="Token Wablas"
              htmlFor="whatsapp-wablas-token"
              hint={readOnly ? "Hanya Owner yang dapat melihat dan mengubah token." : "Token rahasia dari dashboard Wablas; disimpan di database."}
            >
              <Input
                id="whatsapp-wablas-token"
                type="password"
                value={values.whatsappWablasToken}
                onChange={(event) => set("whatsappWablasToken", event.target.value)}
                maxLength={200}
                disabled={readOnly}
                placeholder={readOnly ? "••••••••" : "Token perangkat Wablas"}
                autoComplete="off"
              />
            </Field>
          </>
        ) : null}

        <div>
          <SectionTitle>Template pesan</SectionTitle>
          <div className="space-y-2">
            {NOTIFICATION_EVENTS.map((event) => (
              <details key={event} className="rounded-lg border px-3 py-2">
                <summary className="cursor-pointer text-sm font-medium">
                  {NOTIFICATION_EVENT_LABELS[event]}
                  <span className="ml-2 text-xs font-normal text-muted">
                    {values.templates[event].length} karakter
                  </span>
                </summary>
                <div className="mt-3 space-y-2">
                  <Textarea
                    rows={4}
                    value={values.templates[event]}
                    onChange={(changeEvent) => setTemplate(event, changeEvent.target.value)}
                    maxLength={4000}
                    disabled={readOnly}
                    aria-label={`Template pesan ${NOTIFICATION_EVENT_LABELS[event]}`}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted">
                      Placeholder: {"{customer}"}, {"{order_no}"}, {"{total}"}, {"{payment_status}"}, {"{due}"},{" "}
                      {"{business}"}, {"{invoice_url}"}, {"{tracking_url}"}
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setTemplate(event, defaultTemplates[event])}
                      disabled={readOnly}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Pulihkan default
                    </Button>
                  </div>
                </div>
              </details>
            ))}
          </div>
        </div>

        <Field
          label="Pratinjau pesan"
          htmlFor="preview-event"
          hint="Contoh data: pelanggan Ibu Sari, pesanan BL-ORD-20261021-0001."
        >
          <Select
            id="preview-event"
            value={previewEvent}
            onChange={(event) => setPreviewEvent(event.target.value as NotificationEvent)}
            className="sm:max-w-xs"
          >
            {NOTIFICATION_EVENTS.map((event) => (
              <option key={event} value={event}>
                {NOTIFICATION_EVENT_LABELS[event]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="rounded-lg p-3 text-sm" style={{ backgroundColor: "rgb(var(--surface-muted))" }}>
          <p className="whitespace-pre-wrap">{previewMessage(values.templates[previewEvent])}</p>
        </div>
      </Section>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => setValues(toForm(initial))} disabled={saving}>
          Batalkan perubahan
        </Button>
        <Button type="submit" loading={saving} disabled={readOnly}>
          Simpan pengaturan
        </Button>
      </div>
    </form>
  );
}
