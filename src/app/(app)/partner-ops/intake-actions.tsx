"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/http";
import { IntakeForm, type IntakeInitial, type PartnerOptionLite } from "./intake-form";

type EditState = {
  revision: string; canEditItems: boolean; canDelete: boolean; reason: string | null;
  batch: Omit<IntakeInitial, "revision" | "canEditItems" | "reason">;
};

export function IntakeActions({ batchId, receiptNo, partners, canDelete }: {
  batchId: string; receiptNo: string; partners: PartnerOptionLite[]; canDelete: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState<EditState | null>(null);
  const [mode, setMode] = useState<"edit" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);

  async function open(next: "edit" | "delete") {
    setBusy(true);
    const result = await api.get<{ edit: EditState }>(`/api/partner-ops/intake/${batchId}`);
    setBusy(false);
    if (!result.ok) { toast.error("Gagal memuat intake", result.message); return; }
    if (next === "delete" && !result.data.edit.canDelete) {
      toast.error("Batch tidak dapat dihapus", result.data.edit.reason ?? "Batch sudah digunakan.");
      return;
    }
    setState(result.data.edit); setMode(next);
  }

  async function remove() {
    if (!state) return;
    setBusy(true);
    const result = await api.del(`/api/partner-ops/intake/${batchId}`, { expectedRevision: state.revision });
    setBusy(false); setMode(null);
    if (!result.ok) { toast.error("Gagal menghapus intake", result.message); return; }
    toast.success("Batch intake dihapus", receiptNo);
    router.refresh();
  }

  return <>
    <div className="flex flex-wrap justify-end gap-1">
      <ButtonLink href={`/partner-ops/${batchId}`} variant="secondary" size="sm">Detail</ButtonLink>
      <Button variant="secondary" size="sm" disabled={busy} onClick={() => void open("edit")}>Edit</Button>
      <Button variant="danger" size="sm" disabled={busy || !canDelete} title={!canDelete ? "Hanya Owner/Admin yang dapat menghapus" : "Hapus batch yang belum digunakan"} onClick={() => void open("delete")}>Hapus</Button>
    </div>
    <Modal open={mode === "edit"} onClose={() => setMode(null)} title={`Edit intake ${receiptNo}`} size="lg">
      {state && <IntakeForm partners={partners} initial={{ ...state.batch, revision: state.revision, canEditItems: state.canEditItems, reason: state.reason }} onDone={() => setMode(null)} onCancel={() => setMode(null)} />}
    </Modal>
    <ConfirmDialog open={mode === "delete"} title="Hapus batch intake?" message={`Batch ${receiptNo} beserta daftar barangnya akan dihapus permanen. Aksi ini tidak dapat dibatalkan.`} confirmLabel="Hapus intake" destructive loading={busy} onConfirm={() => void remove()} onClose={() => { if (!busy) setMode(null); }} />
  </>;
}
