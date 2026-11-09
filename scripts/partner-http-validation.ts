import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../src/lib/db";

async function main() {
  const db = new URL(process.env.DATABASE_URL || "");
  assert(db.hostname === "127.0.0.1" && db.pathname === "/buna_partner_update", "Local disposable database only");
  const base = "http://127.0.0.1:3063";
  const owner = await prisma.user.findFirstOrThrow({ where: { role: "OWNER" } });
  const partner = await prisma.partner.findFirstOrThrow({ where: { name: "Partner test" } });
  const batch = await prisma.intakeBatch.findFirstOrThrow({ where: { partnerId: partner.id } });
  const token = randomBytes(32).toString("hex");
  const sessionId = createHash("sha256").update(token).digest("hex");
  await prisma.session.create({ data: { id: sessionId, userId: owner.id, expiresAt: new Date(Date.now() + 600_000) } });
  const headers = { cookie: `buna_session=${token}`, "content-type": "application/json", origin: base };
  const path = `/api/partners/${partner.id}/catalog`;
  try {
    assert.equal((await fetch(base + path)).status, 401);
    assert.equal((await fetch(base + path, { headers })).status, 200);
    const name = `Barang HTTP ${Date.now()}`;
    const post = (body: unknown, extra = {}) => fetch(base + path, { method: "POST", headers: { ...headers, ...extra }, body: JSON.stringify(body) });
    const created = await post({ kind: "item", name });
    assert.equal(created.status, 200);
    const row = (await created.json()).data;
    assert.equal((await post({ kind: "item", name: name.toLowerCase() })).status, 409);
    assert.equal((await post({ kind: "item", name: "X" })).status, 422);
    assert.equal((await post({ kind: "category", name: "Wrong origin" }, { origin: "https://foreign.invalid" })).status, 403);
    const other = await prisma.partner.findFirstOrThrow({ where: { id: { not: partner.id } } });
    const foreign = await prisma.partnerItemType.create({ data: { partnerId: other.id, name: `Foreign ${Date.now()}` } });
    assert.equal((await post({ kind: "item", id: foreign.id, name: "Wrong partner" })).status, 404);
    assert.equal((await post({ kind: "item", id: row.id, name, active: false })).status, 200);
    const operator = await prisma.user.create({ data: { name: "HTTP operator", email: `${Date.now()}@http.invalid`, passwordHash: "unused", role: "OPERATOR" } });
    await prisma.session.update({ where: { id: sessionId }, data: { userId: operator.id } });
    assert.equal((await post({ kind: "item", name: "Unauthorized" })).status, 403);
    await prisma.session.update({ where: { id: sessionId }, data: { userId: owner.id } });
    for (const [url, text] of [["/partners", "Barang &amp; kategori"], [`/orders/new?intakeBatchId=${batch.id}`, "List barang"], ["/partner-ops", "Operasional"], ["/partner-invoices", "Invoice"]]) {
      const response = await fetch(base + url, { headers });
      assert.equal(response.status, 200, url);
      assert((await response.text()).includes(text), `Expected content in ${url}`);
    }
    console.log("PASS: production pages, authenticated catalog, validation, duplicate names, CSRF and role permissions.");
  } finally {
    await prisma.session.delete({ where: { id: sessionId } });
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
