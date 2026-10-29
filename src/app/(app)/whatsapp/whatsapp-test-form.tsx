"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/http";

const DEFAULT_MESSAGE =
  "Halo, ini pesan uji dari Buna Laundry. Jika Anda menerima pesan ini, konfigurasi WhatsApp sudah benar.";

type TestResponse = { result: { status: string; error?: string } };

/** Kirim satu pesan uji; hasilnya tetap tercatat di riwayat notifikasi. */
export function WhatsappTestForm({ canSend }: { canSend: boolean }) {
  const router = useRouter();
  const { success, error: toastError } = useToast();
  const [to, setTo] = useState("");
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [sending, setSending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;
    setSending(true);
    const result = await api.post<TestResponse>("/api/notifications/test", {
      to: to.trim(),
      message: message.trim(),
    });
    setSending(false);

    if (!result.ok) {
      toastError("Gagal mengirim pesan uji", result.message);
      return;
    }

    const status = result.data?.result.status;
    if (status === "SENT") {
      success("Pesan uji terkirim", "Periksa WhatsApp pada nomor tujuan.");
    } else if (status === "PENDING" || status === "QUEUED") {
      success("Pesan masuk antrean", "Pantau status di riwayat WhatsApp.");
    } else if (status === "UNKNOWN" || status === "UNCERTAIN") {
      toastError("Hasil belum pasti", "Jangan kirim ulang. Periksa status gateway terlebih dahulu.");
    } else if (status === "SIMULATED") {
      success("Tercatat sebagai simulasi", "Aktifkan pengiriman nyata di Pengaturan untuk benar-benar mengirim.");
    } else if (status === "SKIPPED") {
      toastError("Pesan tidak dikirim", result.data?.result.error ?? "Notifikasi WhatsApp dinonaktifkan.");
    } else {
      toastError("Pesan gagal terkirim", result.data?.result.error ?? "Periksa konfigurasi provider.");
    }
    router.refresh();
  }

  if (!canSend) {
    return (
      <p className="text-xs text-muted">
        Anda tidak memiliki izin <strong>whatsapp.send</strong>, sehingga hanya dapat melihat riwayat.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <Field label="Nomor tujuan" htmlFor="test-to" required hint="Format 08xx atau 62xx.">
        <Input
          id="test-to"
          value={to}
          onChange={(event) => setTo(event.target.value)}
          placeholder="0812xxxxxxx"
          inputMode="tel"
          maxLength={24}
          required
          autoComplete="off"
        />
      </Field>
      <Field label="Isi pesan" htmlFor="test-message" required>
        <Textarea
          id="test-message"
          rows={4}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={1000}
          required
        />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" size="sm" loading={sending}>
          <Send className="h-4 w-4" />
          Kirim pesan uji
        </Button>
      </div>
    </form>
  );
}
