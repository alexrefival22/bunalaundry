import { z } from "zod";
import { prisma } from "./db";
import { ApiError } from "./api";
import { can } from "./constants";
import type { SessionUser } from "./auth";
import { intakeSchema } from "./validation";
import { intakeEditPolicy, intakeRevision } from "./intake-edit";

export const intakeUpdateSchema = intakeSchema.extend({ expectedRevision: z.string().length(64) });
export const intakeDeleteSchema = z.object({ expectedRevision: z.string().length(64) });
const include = { items: { orderBy: { id: "asc" as const } }, orders: { orderBy: { id: "asc" as const }, select: { id: true } }, dispatches: { orderBy: { id: "asc" as const }, select: { id: true } }, adjustments: { orderBy: { id: "asc" as const }, select: { id: true } } };

export async function intakeMutationState(id: string) {
  const batch = await prisma.intakeBatch.findUnique({ where: { id }, include });
  if (!batch) throw new ApiError(404, "Batch intake tidak ditemukan.");
  return { batch, revision: intakeRevision(batch), ...intakeEditPolicy(batch) };
}

export async function updateIntake(id: string, input: z.infer<typeof intakeUpdateSchema>, actor: SessionUser, meta: { ip?: string | null } = {}) {
  if (!can(actor.role, "partner.ops")) throw new ApiError(403, "Akses ditolak.");
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "IntakeBatch" WHERE id = ${id} FOR UPDATE`;
    const before = await tx.intakeBatch.findUnique({ where: { id }, include });
    if (!before) throw new ApiError(404, "Batch intake tidak ditemukan.");
    if (intakeRevision(before) !== input.expectedRevision) throw new ApiError(409, "Batch berubah sejak form dibuka. Tutup dan buka kembali form edit.");
    const policy = intakeEditPolicy(before);
    if (!policy.canEditItems) {
      const proposed = input.items.map((item) => ({ itemName: item.itemName, quantity: item.quantity, unit: item.unit.toUpperCase(), weightKg: item.weightKg ?? null, condition: item.condition ?? null, note: item.note || null }));
      const current = before.items.map((item) => ({ itemName: item.itemName, quantity: item.quantity, unit: item.unit.toUpperCase(), weightKg: item.weightKg, condition: item.condition, note: item.note || null }));
      if (input.partnerId !== before.partnerId || (input.receivedAt?.getTime() ?? before.receivedAt.getTime()) !== before.receivedAt.getTime() || JSON.stringify(proposed) !== JSON.stringify(current)) throw new ApiError(409, policy.reason!);
    } else {
      const partner = await tx.partner.findUnique({ where: { id: input.partnerId } });
      if (!partner || (partner.status !== "ACTIVE" && partner.id !== before.partnerId)) throw new ApiError(422, "Partner tidak tersedia.");
      const names = await tx.partnerItemType.findMany({ where: { partnerId: input.partnerId, active: true }, select: { name: true } });
      // Preserve an unchanged retired name, but never introduce a new retired name.
      const allowed = new Set(names.map((item) => item.name));
      if (input.partnerId === before.partnerId) before.items.forEach((item) => allowed.add(item.itemName));
      if (input.items.some((item) => item.quantity <= 0 || !allowed.has(item.itemName))) throw new ApiError(422, "Pilih jenis barang partner yang valid dengan jumlah lebih dari 0.");
      await tx.intakeItem.deleteMany({ where: { batchId: id } });
      await tx.intakeBatch.update({ where: { id }, data: {
        partnerId: input.partnerId, receivedAt: input.receivedAt ?? before.receivedAt,
        items: { create: input.items.map((item) => ({ categoryId: item.categoryId ?? null, itemName: item.itemName, quantity: item.quantity, unit: item.unit.toUpperCase(), weightKg: item.weightKg ?? null, condition: item.condition ?? null, note: item.note || null })) },
      } });
    }
    await tx.intakeBatch.update({ where: { id }, data: { referenceNo: input.referenceNo || null, notes: input.notes || null } });
    const after = await tx.intakeBatch.findUnique({ where: { id }, include });
    await tx.auditLog.create({ data: { userId: actor.id, actorName: actor.name, action: "intake.update", entity: "IntakeBatch", entityId: id, before: JSON.stringify(before), after: JSON.stringify(after), ip: meta.ip ?? null } });
  });
  return { id };
}

export async function deleteIntake(id: string, expectedRevision: string, actor: SessionUser, meta: { ip?: string | null } = {}) {
  if (!can(actor.role, "partners.manage")) throw new ApiError(403, "Hanya Owner/Admin yang dapat menghapus intake.");
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "IntakeBatch" WHERE id = ${id} FOR UPDATE`;
    const batch = await tx.intakeBatch.findUnique({ where: { id }, include });
    if (!batch) throw new ApiError(404, "Batch intake tidak ditemukan.");
    if (intakeRevision(batch) !== expectedRevision) throw new ApiError(409, "Batch berubah sejak dialog dibuka. Muat ulang sebelum menghapus.");
    if (!intakeEditPolicy(batch).canDelete) throw new ApiError(409, "Hanya batch berstatus diterima tanpa pesanan, pengiriman, atau rekonsiliasi yang dapat dihapus.");
    await tx.auditLog.create({ data: { userId: actor.id, actorName: actor.name, action: "intake.delete", entity: "IntakeBatch", entityId: id, before: JSON.stringify(batch), ip: meta.ip ?? null } });
    await tx.intakeBatch.delete({ where: { id } });
  });
  return { id };
}
