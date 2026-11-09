import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/db";
import { createIntake, createDispatch, createAdjustment } from "../src/lib/partner-ops";
import { deleteIntake, intakeMutationState, intakeUpdateSchema, updateIntake } from "../src/lib/intake-mutations";
import { intakeSchema, dispatchSchema, adjustmentSchema } from "../src/lib/validation";
import type { SessionUser } from "../src/lib/auth";

async function main() {
  const url = new URL(process.env.DATABASE_URL || "");
  assert(url.hostname === "127.0.0.1" && url.pathname === "/buna_partner_update", "Disposable local test database only");
  const suffix = randomUUID();
  const user = await prisma.user.create({ data: { name: "Intake owner", email: `${suffix}@test.invalid`, passwordHash: "unused", role: "OWNER" } });
  const actor: SessionUser = { ...user, role: "OWNER", partnerName: null };
  const operator: SessionUser = { ...actor, role: "OPERATOR" };
  const partner = await prisma.partner.create({ data: { code: `EDIT-${suffix}`, name: "Partner intake edit" } });
  await prisma.partnerItemType.create({ data: { name: "Sprei", partnerId: partner.id } });
  const make = () => createIntake(intakeSchema.parse({ partnerId: partner.id, items: [{ itemName: "Sprei", quantity: 5, unit: "PCS", weightKg: 2 }] }), actor);
  const batch = await make();
  const first = await intakeMutationState(batch.id);
  await updateIntake(batch.id, intakeUpdateSchema.parse({ ...first.batch, expectedRevision: first.revision, referenceNo: "EDITED", items: [{ ...first.batch.items[0], quantity: 4 }] }), operator);
  assert.equal((await intakeMutationState(batch.id)).batch.items[0].quantity, 4);
  await assert.rejects(updateIntake(batch.id, intakeUpdateSchema.parse({ ...first.batch, expectedRevision: first.revision }), actor), /berubah/);
  let state = await intakeMutationState(batch.id);
  await assert.rejects(deleteIntake(batch.id, state.revision, operator), /Owner\/Admin/);
  await createDispatch(dispatchSchema.parse({ partnerId: partner.id, intakeBatchId: batch.id, items: [{ itemName: "Sprei", quantity: 1, unit: "PCS" }] }), actor);
  state = await intakeMutationState(batch.id);
  assert.equal(state.canDelete, false);
  await assert.rejects(updateIntake(batch.id, intakeUpdateSchema.parse({ ...state.batch, expectedRevision: state.revision, items: [{ ...state.batch.items[0], quantity: 2 }] }), actor), /terhubung|diproses/);
  await updateIntake(batch.id, intakeUpdateSchema.parse({ ...state.batch, expectedRevision: state.revision, notes: "Metadata only" }), actor);
  state = await intakeMutationState(batch.id);
  assert.equal(state.batch.notes, "Metadata only");
  assert.equal(state.batch.items[0].quantity, 4);
  await assert.rejects(deleteIntake(batch.id, state.revision, actor), /Hanya batch/);
  const free = await make();
  state = await intakeMutationState(free.id);
  await deleteIntake(free.id, state.revision, actor);
  assert.equal(await prisma.intakeBatch.count({ where: { id: free.id } }), 0);
  assert.equal(await prisma.intakeItem.count({ where: { batchId: free.id } }), 0);
  assert.equal(await prisma.auditLog.count({ where: { entityId: free.id, action: "intake.delete" } }), 1);
  const race = await make();
  state = await intakeMutationState(race.id);
  const concurrent = await Promise.allSettled([
    updateIntake(race.id, intakeUpdateSchema.parse({ ...state.batch, expectedRevision: state.revision, items: [{ ...state.batch.items[0], quantity: 2 }] }), actor),
    createDispatch(dispatchSchema.parse({ partnerId: partner.id, intakeBatchId: race.id, items: [{ itemName: "Sprei", quantity: 5, unit: "PCS" }] }), actor),
  ]);
  assert.equal(concurrent.filter((result) => result.status === "fulfilled").length, 1, "Edit and dispatch must serialize without stale quantities");
  const reconciled = await make();
  await createAdjustment(adjustmentSchema.parse({ partnerId: partner.id, intakeBatchId: reconciled.id, itemName: "Sprei", quantity: -1, reason: "Selisih uji" }), actor);
  assert.equal((await intakeMutationState(reconciled.id)).canEditItems, false);
  console.log("PASS: full edit, metadata edit, permissions, stale forms, safe deletion, cascade, audit, dispatch/edit concurrency and reconciliation protection.");
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
