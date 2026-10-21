"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Ban, Download, Printer, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { PAYMENT_METHODS } from "@/lib/constants";
import { formatIDR, fromWibInput, toWibInput } from "@/lib/format";
import { api, describeFieldErrors } from "@/lib/http";

/** Aksi dokumen invoice partner: cetak, catat pembayaran, batalkan invoice. */
export function PartnerInvoiceToolbar({
  invoiceId,
  invoiceNo,
  dueAmount,
  status,
}: {
  invoiceId: string;
  invoiceNo: string;
  dueAmount: number;
  status: string;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [payOpen, setPayOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [amount, setAmount] = useState(String(dueAmount));
  const [method, setMethod] = useState("TRANSFER");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [paidAt, setPaidAt] = useState(toWibInput(new Date()));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canPay = status !== "PAID" && status !== "VOID" && dueAmount > 0;
  const canVoid = status !== "VOID";

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const value = Number(amount.replace(/\D/g, ""));
    if (!Number.isFinite(value) || value <= 0) {
      setError("Nominal pembayaran harus lebih dari 0.");
      return;
    }

    setBusy(true);
    const result = await api.post(`/api/partner-invoices/${invoiceId}/payments`, {
      amount: value,
      method,
      reference: reference.trim(),
      note: note.trim(),
      paidAt: fromWibInput(paidAt)?.toISOString() ?? null,
    });
    setBusy(false);

    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError("Gagal mencatat pembayaran", result.message);
      return;
    }

    success("Pembayaran dicatat", `${formatIDR(value)} untuk ${invoiceNo}`);
    setPayOpen(false);
    setReference("");
    setNote("");
    router.refresh();
  }

  async function submitVoid() {
    setError(null);
    if (reason.trim().length < 3) {
      setError("Alasan pembatalan minimal 3 karakter.");
      return;
    }

    setBusy(true);
    const result = await api.post(`/api/partner-invoices/${invoiceId}/void`, { reason: reason.trim() });
    setBusy(false);

    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      toastError("Gagal membatalkan invoice", result.message);
      return;
    }

    success("Invoice dibatalkan", `${invoiceNo} ditandai VOID`);
    setVoidOpen(false);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <Button variant="secondary" size="sm" onClick={() => window.print()}>
        <Printer className="h-4 w-4" />
        Cetak
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          window.location.href = `/api/partner-invoices/${invoiceId}/pdf`;
        }}
      >
        <Download className="h-4 w-4" />
        Unduh PDF
      </Button>
      {canPay ? (
        <Button
          size="sm"
          onClick={() => {
            setAmount(String(dueAmount));
            setError(null);
            setPayOpen(true);
          }}
        >
          <Wallet className="h-4 w-4" />
          Catat pembayaran
        </Button>
      ) : null}
      {canVoid ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setReason("");
            setError(null);
            setVoidOpen(true);
          }}
        >
          <Ban className="h-4 w-4" />
          Batalkan
        </Button>
      ) : null}

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Catat pembayaran invoice"
        description={`Sisa tagihan ${formatIDR(dueAmount)}. Pembayaran dialokasikan ke pesanan partner.`}
        size="md"
      >
        <form onSubmit={submitPayment} className="space-y-4" noValidate>
          {error ? <FormError>{error}</FormError> : null}

          <FormGrid>
            <Field label="Nominal (Rp)" htmlFor="pinv-pay-amount" required>
              <Input
                id="pinv-pay-amount"
                type="number"
                min={1}
                step={1000}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
                autoFocus
              />
            </Field>
            <Field label="Metode" htmlFor="pinv-pay-method">
              <Select id="pinv-pay-method" value={method} onChange={(event) => setMethod(event.target.value)}>
                {PAYMENT_METHODS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Waktu bayar (WIB)" htmlFor="pinv-pay-at">
              <Input
                id="pinv-pay-at"
                type="datetime-local"
                value={paidAt}
                onChange={(event) => setPaidAt(event.target.value)}
              />
            </Field>
            <Field label="Referensi" htmlFor="pinv-pay-ref" hint="Nomor transfer / bukti bayar.">
              <Input
                id="pinv-pay-ref"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                maxLength={80}
                placeholder="TRF-2026-101"
              />
            </Field>
          </FormGrid>

          <Field label="Catatan" htmlFor="pinv-pay-note">
            <Textarea
              id="pinv-pay-note"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={200}
              placeholder="Catatan pembayaran (opsional)."
            />
          </Field>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setPayOpen(false)} disabled={busy}>
              Batal
            </Button>
            <Button type="submit" loading={busy}>
              Simpan pembayaran
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        title="Batalkan invoice partner?"
        description="Invoice tanpa pembayaran dapat dibatalkan; pesanannya bisa ditagihkan kembali."
        size="sm"
      >
        <div className="space-y-4">
          {error ? <FormError>{error}</FormError> : null}
          <Field label="Alasan" htmlFor="pinv-void-reason" required>
            <Textarea
              id="pinv-void-reason"
              rows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={3}
              maxLength={240}
              placeholder="Contoh: periode salah, diterbitkan ulang."
              autoFocus
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setVoidOpen(false)} disabled={busy}>
              Tidak
            </Button>
            <Button variant="danger" onClick={submitVoid} loading={busy}>
              Batalkan invoice
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}