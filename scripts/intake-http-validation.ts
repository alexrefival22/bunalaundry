import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../src/lib/db";

async function main() {
  const db = new URL(process.env.DATABASE_URL || "");
  assert(db.hostname === "127.0.0.1" && db.pathname === "/buna_partner_update", "Disposable local database only");
  const base = "http://127.0.0.1:3063";
  const owner = await prisma.user.findFirstOrThrow({ where: { role: "OWNER" } });
  const partner = await prisma.partner.findFirstOrThrow({ where: { itemTypes: { some: { active: true } } }, include: { itemTypes: { where: { active: true } }, serviceCategories: true } });
  const token = randomBytes(32).toString("hex");
  const sessionId = createHash("sha256").update(token).digest("hex");
  await prisma.session.create({ data: { id: sessionId, userId: owner.id, expiresAt: new Date(Date.now() + 600_000) } });
  const headers = { cookie: `buna_session=${token}`, "content-type": "application/json", origin: base };
  try {
    const created = await fetch(base + "/api/partner-ops/intake", { method: "POST", headers, body: JSON.stringify({ partnerId: partner.id, items: [{ itemName: partner.itemTypes[0].name, quantity: 5, unit: "PCS" }] }) });
    assert.equal(created.status, 201);
    const { id } = (await created.json()).data;
    const path = `${base}/api/partner-ops/intake/${id}`;
    let state = (await (await fetch(path, { headers })).json()).data.edit;
    assert.equal(state.canEditItems, true);
    const put = (body: unknown, extra = {}) => fetch(path, { method: "PUT", headers: { ...headers, ...extra }, body: JSON.stringify(body) });
    const payload = { ...state.batch, expectedRevision: state.revision, referenceNo: "HTTP EDIT", items: [{ ...state.batch.items[0], quantity: 9 }] };
    assert.equal((await put(payload, { origin: "https://wrong.invalid" })).status, 403);
    assert.equal((await put({ ...payload, expectedRevision: "invalid" })).status, 422);
    assert.equal((await put(payload)).status, 200);
    assert.equal((await put(payload)).status, 409);
    assert.equal((await prisma.intakeBatch.findUniqueOrThrow({ where: { id } })).referenceNo, "HTTP EDIT");
    state = (await (await fetch(path, { headers })).json()).data.edit;
    const operator = await prisma.user.create({ data: { name: "Intake HTTP operator", email: `${randomUUID()}@http.invalid`, passwordHash: "unused", role: "OPERATOR" } });
    await prisma.session.update({ where: { id: sessionId }, data: { userId: operator.id } });
    assert.equal((await fetch(path, { method: "DELETE", headers, body: JSON.stringify({ expectedRevision: state.revision }) })).status, 403);
    await prisma.session.update({ where: { id: sessionId }, data: { userId: owner.id } });
    const page = await fetch(base + "/partner-ops", { headers });
    assert.equal(page.status, 200);
    const html = await page.text();
    for (const label of ["Detail", "Edit", "Hapus"]) assert(html.includes(label));
    assert.equal((await fetch(path, { method: "DELETE", headers, body: JSON.stringify({ expectedRevision: state.revision }) })).status, 200);
    assert.equal((await fetch(path, { headers })).status, 404);
    console.log("PASS: intake list actions, GET edit state, PUT validation/save/conflict/CSRF, DELETE role restrictions and deletion.");
  } finally { await prisma.session.delete({ where: { id: sessionId } }); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
