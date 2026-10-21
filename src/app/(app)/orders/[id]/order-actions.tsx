"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, CreditCard, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/field";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { ORDER_STATUS_LABELS, PAYMENT_METHODS, type OrderStatus } from "@/lib/constants";
import { formatIDR } from "@/lib/format";
import { api, describeFieldErrors } from "@/lib/http";

/**
 * Aksi pesanan: ubah status, catat pembayaran, dan pembatalan.
 * Semua aturan transisi tetap divalidasi ulang di server.
 */
export function OrderActions({
  orderId,
  orderNo,
  status,
  dueAmount,
  paidAmount,
  allowedStatuses,
  canCancel,
  canPay,
  canDelete,
}: {
  orderId: string;
  orderNo: string;
  status: string;
  dueAmount: number;
  paidAmount: number;
  allowedStatuses: OrderStatus[];
  canCancel: boolean;
  canPay: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const { success, error: toastError } = useToast();

  const [statusOpen, setStatusOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nextStatus, setNextStatus] = useState<OrderStatus | "">(allowedStatuses[0] ?? "");
  const [statusNote, setStatusNote] = useState("");
  const [notify, setNotify] = useState(true);

  const [amount, setAmount] = useState(String(dueAmount));
  const [method, setMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [paymentType, setPaymentType] = useState<"PAYMENT" | "REFUND">("PAYMENT");

  const [cancelReason, setCancelReason] = useState("");

  async function submitStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nextStatus) return;
    setBusy(true);
    setError(null);
    const result = await api.patch(`/api/orders/${orderId}/status`, {
      status: nextStatus,
      note: statusNote.trim(),
      notify,
    });
    setBusy(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      return;
    }
    success("Status pesanan diperbarui", ORDER_STATUS_LABELS[nextStatus]);
    setStatusOpen(false);
    setStatusNote("");
    router.refresh();
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await api.post<{ receiptNo: string }>(`/api/orders/${orderId}/payments`, {
      amount: Number(amount || 0),
      method,
      reference: reference.trim(),
      note: paymentNote.trim(),
      type: paymentType,
    });
    setBusy(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      return;
    }
    success(
      paymentType === "REFUND" ? "Refund dicatat" : "Pembayaran dicatat",
      `Kuitansi ${result.data.receiptNo}`,
    );
    setPaymentOpen(false);
    setReference("");
    setPaymentNote("");
    router.refresh();
  }

  async function submitCancel() {
    setBusy(true);
    setError(null);
    const result = await api.post(`/api/orders/${orderId}/cancel`, { reason: cancelReason.trim() });
    setBusy(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      return;
    }
    success("Pesanan dibatalkan", orderNo);
    setCancelOpen(false);
    router.refresh();
  }

  async function submitDelete() {
    setBusy(true);
    setError(null);
    const result = await api.del<{ orderNo: string }>(`/api/orders/${orderId}`);
    setBusy(false);
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      return;
    }
    success("Pesanan dihapus permanen", orderNo);
    setDeleteOpen(false);
    router.push("/orders");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {allowedStatuses.length > 0 ? (
        <Button size="sm" onClick={() => setStatusOpen(true)}>
          <CheckCircle2 className="h-4 w-4" />
          Ubah status
        </Button>
      ) : null}

      {canPay && dueAmount > 0 ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setPaymentType("PAYMENT");
            setAmount(String(dueAmount));
            setPaymentOpen(true);
          }}
        >
          <CreditCard className="h-4 w-4" />
          Catat pembayaran
        </Button>
      ) : null}

      {canPay && paidAmount > 0 ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setPaymentType("REFUND");
            setAmount("");
            setPaymentOpen(true);
          }}
        >
          Refund
        </Button>
      ) : null}

      {canCancel ? (
        <Button
          size="sm"
          variant="danger"
          onClick={() => {
            setError(null);
            setCancelOpen(true);
          }}
        >
          <Ban className="h-4 w-4" />
          Batalkan
        </Button>
      ) : null}

      {canDelete ? (
        <Button
          size="sm"
          variant="danger"
          onClick={() => {
            setError(null);
            setDeleteOpen(true);
          }}
        >
          <Trash2 className="h-4 w-4" />
          Hapus permanen
        </Button>
      ) : null}

      <Modal
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        title="Ubah status pesanan"
        description={`${orderNo} saat ini: ${ORDER_STATUS_LABELS[status as OrderStatus] ?? status}`}
      >
        <form onSubmit={submitStatus} className="space-y-4" noValidate>
          {error ? <FormError>{error}</FormError> : null}
          <Field label="Status baru" htmlFor="order-next-status" required>
            <Select
              id="order-next-status"
              value={nextStatus}
              onChange={(event) => setNextStatus(event.target.value as OrderStatus)}
              required
            >
              {allowedStatuses.map((item) => (
                <option key={item} value={item}>
                  {ORDER_STATUS_LABELS[item]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Catatan" htmlFor="order-status-note" hint="Opsional, tersimpan di riwayat status.">
            <Input
              id="order-status-note"
              value={statusNote}
              onChange={(event) => setStatusNote(event.target.value)}
              maxLength={240}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={notify}
              onChange={(event) => setNotify(event.target.checked)}
              className="h-4 w-4"
            />
            Kirim notifikasi WhatsApp
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setStatusOpen(false)} disabled={busy}>
              Batal
            </Button>
            <Button type="submit" loading={busy}>
              Simpan status
            </Button>
          </div>
        </form>
      </Modal>


      <Modal
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        title={paymentType === "REFUND" ? "Catat refund" : "Catat pembayaran"}
        description={`${orderNo} · sisa tagihan ${formatIDR(dueAmount)}`}
      >
        <form onSubmit={submitPayment} className="space-y-4" noValidate>
          {error ? <FormError>{error}</FormError> : null}
          <FormGrid>
            <Field label="Nominal (Rp)" htmlFor="payment-amount" required>
              <Input
                id="payment-amount"
                type="number"
                inputMode="numeric"
                min={1}
                step={500}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
                autoFocus
              />
            </Field>
            <Field label="Metode" htmlFor="payment-method" required>
              <Select id="payment-method" value={method} onChange={(event) => setMethod(event.target.value)}>
                {PAYMENT_METHODS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
          </FormGrid>
          <Field label="Referensi" htmlFor="payment-reference" hint="Nomor transfer / ID transaksi QRIS.">
            <Input
              id="payment-reference"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              maxLength={80}
            />
          </Field>
          <Field label="Catatan" htmlFor="payment-note">
            <Input
              id="payment-note"
              value={paymentNote}
              onChange={(event) => setPaymentNote(event.target.value)}
              maxLength={200}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPaymentOpen(false)} disabled={busy}>
              Batal
            </Button>
            <Button type="submit" loading={busy}>
              Simpan
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={cancelOpen}
        title="Batalkan pesanan?"
        message="Pembatalan tidak menghapus data. Bila sudah ada pembayaran, catat refund setelah pembatalan."
        confirmLabel="Batalkan pesanan"
        destructive
        loading={busy}
        onConfirm={submitCancel}
        onClose={() => setCancelOpen(false)}
      >
        <Field label="Alasan pembatalan" htmlFor="cancel-reason" required className="mt-3">
          <Textarea
            id="cancel-reason"
            rows={2}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            minLength={3}
            maxLength={240}
            required
          />
        </Field>
        {error ? (
          <div className="mt-2">
            <FormError>{error}</FormError>
          </div>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={deleteOpen}
        title="Hapus pesanan permanen?"
        message={`${orderNo} beserta item, riwayat status, dan notifikasinya akan dihapus. Tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus permanen"
        destructive
        loading={busy}
        onConfirm={submitDelete}
        onClose={() => setDeleteOpen(false)}
      >
        {error ? (
          <div className="mt-2">
            <FormError>{error}</FormError>
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

