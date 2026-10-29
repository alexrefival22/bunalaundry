/** Opt-in integration validation against a disposable local PostgreSQL only.
 * Every HTTP request is intercepted; this script cannot send WhatsApp messages.
 */
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join, sep } from "node:path";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/db";
import { saveSettings } from "../src/lib/settings";
import { enqueueGateway, processGatewayOutbox } from "../src/lib/whatsapp-outbox";
import { sendWhatsapp } from "../src/lib/whatsapp";
import { createOrder, changeOrderStatus } from "../src/lib/orders";
import { issueInvoice } from "../src/lib/invoices";
import { createPartnerInvoice } from "../src/lib/partner-invoices";
import { orderCreateSchema, partnerInvoiceSchema } from "../src/lib/validation";
import type { SessionUser } from "../src/lib/auth";

const url = new URL(process.env.DATABASE_URL ?? "http://invalid");
if (process.env.BUNA_WA_DB_TEST !== "1" || url.protocol !== "postgresql:"
  || url.hostname !== "127.0.0.1" || url.port !== "55439" || url.pathname !== "/buna_wa_validation") {
  throw new Error("Refusing database tests: use the dedicated loopback database and BUNA_WA_DB_TEST=1.");
}
process.env.BUNA_SEND_TOKEN = "synthetic-test-token-not-a-real-credential";
process.env.SESSION_SECRET = "synthetic-validation-signing-secret-only";
process.env.WHATSAPP_GATEWAY_SEND_ENABLED = "true";
const childMode = process.argv[2];
const behavior = process.env.BUNA_WA_TEST_BEHAVIOR ?? "normal";
const traceRoot = resolve(process.cwd(), "../whatsapp-db-tests");
mkdirSync(traceRoot, { recursive: true });
const traceDir = process.env.BUNA_WA_TEST_DIR ?? mkdtempSync(join(traceRoot, "run-"));
assert.ok(resolve(traceDir).startsWith(traceRoot + sep));
const tracePath = join(traceDir, "requests.jsonl");
const trace = (entry: object) => appendFileSync(tracePath, JSON.stringify(entry) + "\n");

// No reference to native fetch is retained. Unknown requests fail closed.
globalThis.fetch = async (input, init) => {
  const target = String(input);
  assert.ok(target.startsWith("https://wa-api.bunalaundry.com/api/v1/"));
  if (init?.method === "POST") {
    if (behavior === "crash-before-accept") process.exit(73);
    const body = JSON.parse(String(init.body));
    trace({ method: "POST", key: body.idempotencyKey, pid: process.pid });
    if (behavior === "crash-after-accept") process.exit(73);
    if (behavior === "response-lost") throw new TypeError("Synthetic response lost");
    await new Promise(resolve => setTimeout(resolve, 25));
    return new Response(JSON.stringify({ id: `mock-${body.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, "-")}`, status: "queued" }), { status: 202 });
  }
  assert.equal(init?.method, "GET");
  const id = decodeURIComponent(target.split("/").at(-1)!);
  trace({ method: "GET", id, pid: process.pid });
  if (behavior === "lookup-404") return new Response("{}", { status: 404 });
  return new Response(JSON.stringify({ id, status: behavior === "sent" ? "sent" : behavior === "uncertain" ? "uncertain" : "queued" }));
};

function requests(): Array<{ method: string; key?: string; id?: string }> {
  return existsSync(tracePath) ? readFileSync(tracePath, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line)) : [];
}
async function child(mode = "normal", expectedExit = 0) {
  await new Promise<void>((resolvePromise, reject) => {
    const p = spawn(process.execPath, ["--import", "tsx", resolve(process.argv[1]), "worker"], {
      cwd: process.cwd(), windowsHide: true,
      env: { ...process.env, BUNA_WA_TEST_DIR: traceDir, BUNA_WA_TEST_BEHAVIOR: mode },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    p.stdout.on("data", value => output += value);
    p.stderr.on("data", value => output += value);
    p.once("error", reject);
    p.once("exit", code => code === expectedExit ? resolvePromise() : reject(new Error(`Worker exit ${code}, expected ${expectedExit}: ${output}`)));
  });
}
async function clearMessages() {
  await prisma.gatewayOutbox.deleteMany();
  await prisma.notificationLog.deleteMany();
  writeFileSync(tracePath, "");
}
async function queue(key: string) {
  return enqueueGateway({ to: "628000000000", event: "VALIDATION", message: "Synthetic validation only" }, "628000000000", key);
}
const results: string[] = [];
async function check(name: string, fn: () => Promise<void>) {
  await clearMessages();
  await fn();
  results.push(name);
  console.log(`PASS ${name}`);
}

async function main() {
  if (childMode === "worker") { await processGatewayOutbox(50); return; }
  await saveSettings({ "whatsapp.provider": "gateway", "whatsapp.enabled": "true", "whatsapp.simulate": "false" });
  const runId = randomUUID();
  const dbUser = await prisma.user.create({ data: { name: "Validation", email: `${runId}@example.invalid`, role: "OWNER", passwordHash: "not-a-login-hash" } });
  const actor: SessionUser = { ...dbUser, role: "OWNER", partnerName: null };
  const input = orderCreateSchema.parse({ customerName: "Synthetic customer", customerPhone: "628000000000",
    items: [{ serviceName: "Synthetic service", serviceUnit: "KG", quantity: 1, unitPrice: 10000 }], sendNotification: true });

  await check("atomic rollback of business data and outbox", async () => {
    const code = `rollback-${runId}`;
    await assert.rejects(prisma.$transaction(async tx => {
      await tx.customer.create({ data: { code, name: "Rollback only" } });
      await enqueueGateway({ to: "628000000000", event: "READY", message: "rollback", tx }, "628000000000", code);
      throw new Error("Injected rollback");
    }), /Injected rollback/);
    assert.equal(await prisma.customer.count({ where: { code } }), 0);
    assert.equal(await prisma.notificationLog.count(), 0);
    assert.equal(await prisma.gatewayOutbox.count(), 0);
  });

  await check("real order creation rolls back when outbox insertion fails", async () => {
    const before = await prisma.order.count();
    await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION validation_reject_outbox() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected outbox failure'; END $$`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER validation_reject_outbox BEFORE INSERT ON "GatewayOutbox" FOR EACH ROW EXECUTE FUNCTION validation_reject_outbox()`);
    try { await assert.rejects(createOrder(input, actor)); }
    finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER validation_reject_outbox ON "GatewayOutbox"`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION validation_reject_outbox()`);
    }
    assert.equal(await prisma.order.count(), before);
    assert.equal(await prisma.notificationLog.count(), 0);
  });

  await check("order, status, retail invoice and partner invoice enqueue without HTTP", async () => {
    const created = await createOrder(input, actor);
    assert.equal(created.notification?.status, "PENDING");
    await changeOrderStatus(created.order.id, { status: "READY" }, actor);
    await issueInvoice(created.order.id, actor, { sendNotification: true });
    const partner = await prisma.partner.create({ data: { code: `p-${runId}`, name: "Synthetic partner", phone: "628000000000" } });
    const partnerOrder = await createOrder(orderCreateSchema.parse({ ...input, type: "PARTNER", partnerId: partner.id, sendNotification: false }), actor);
    const invoice = await createPartnerInvoice(partnerInvoiceSchema.parse({ partnerId: partner.id,
      periodStart: new Date(Date.now() - 86400000), periodEnd: new Date(Date.now() + 86400000), orderIds: [partnerOrder.order.id] }), actor);
    assert.equal(invoice.notification?.status, "PENDING");
    assert.deepEqual((await prisma.notificationLog.findMany()).map(row => row.event).sort(), ["INVOICE", "ORDER_RECEIVED", "PARTNER_INVOICE", "READY"]);
    assert.equal(await prisma.gatewayOutbox.count(), 4);
    assert.equal(requests().length, 0);
  });

  await check("concurrent duplicate requests create one durable message", async () => {
    const items = await Promise.all(Array.from({ length: 8 }, () => queue("duplicate")));
    assert.equal(new Set(items.map(item => item.id)).size, 1);
    assert.equal(await prisma.gatewayOutbox.count(), 1);
  });

  await check("two worker processes submit each business key once", async () => {
    for (let i = 0; i < 20; i++) await queue(`parallel-${i}`);
    await Promise.all([child(), child()]);
    const posts = requests().filter(row => row.method === "POST");
    assert.equal(posts.length, 20);
    assert.equal(new Set(posts.map(row => row.key)).size, 20);
    assert.equal(await prisma.gatewayOutbox.count({ where: { status: "QUEUED" } }), 20);
  });

  for (const mode of ["crash-before-accept", "crash-after-accept", "response-lost"]) {
    await check(`${mode}: restarting a worker never repeats POST`, async () => {
      await queue(mode);
      await child(mode, mode.startsWith("crash") ? 73 : 0);
      assert.equal((await prisma.gatewayOutbox.findFirstOrThrow()).status, "UNKNOWN");
      const posts = requests().filter(row => row.method === "POST").length;
      await child();
      assert.equal(requests().filter(row => row.method === "POST").length, posts);
      assert.equal(posts, mode === "crash-before-accept" ? 0 : 1);
    });
  }

  await check("database failure after gateway acceptance does not resend", async () => {
    await queue("result-write-failure");
    await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION validation_reject_result() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.status = 'QUEUED' THEN RAISE EXCEPTION 'injected result failure'; END IF; RETURN NEW; END $$`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER validation_reject_result BEFORE UPDATE ON "NotificationLog" FOR EACH ROW EXECUTE FUNCTION validation_reject_result()`);
    try { await child("normal", 1); }
    finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER validation_reject_result ON "NotificationLog"`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION validation_reject_result()`);
    }
    assert.equal((await prisma.gatewayOutbox.findFirstOrThrow()).status, "UNKNOWN");
    await child();
    assert.equal(requests().filter(row => row.method === "POST").length, 1);
  });

  await check("uncertain and 404 lookup never cause resend; sent can reconcile", async () => {
    await queue("reconcile"); await child("uncertain");
    assert.equal((await prisma.gatewayOutbox.findFirstOrThrow()).status, "UNCERTAIN");
    await child("lookup-404");
    assert.equal((await prisma.gatewayOutbox.findFirstOrThrow()).status, "UNCERTAIN");
    await child("sent");
    assert.equal((await prisma.notificationLog.findFirstOrThrow()).status, "SENT");
    assert.equal(requests().filter(row => row.method === "POST").length, 1);
  });

  await check("backlog greater than batch size is eventually polled", async () => {
    for (let i = 0; i < 25; i++) await queue(`backlog-${i}`);
    await child(); writeFileSync(tracePath, "");
    for (let i = 0; i < 3; i++) await processGatewayOutbox(10);
    assert.equal(new Set(requests().filter(row => row.method === "GET").map(row => row.id)).size, 25);
    assert.equal(requests().filter(row => row.method === "POST").length, 0);
  });

  await check("simulation and cross-provider forced resend guards", async () => {
    await queue("blocked"); await child("response-lost");
    await saveSettings({ "whatsapp.provider": "meta" });
    const result = await sendWhatsapp({ to: "628000000000", event: "VALIDATION", message: "retry", dedupeKey: "blocked", force: true });
    assert.equal(result.status, "UNKNOWN");
    await saveSettings({ "whatsapp.provider": "gateway", "whatsapp.simulate": "true" });
    assert.equal((await queue("simulation")).status, "SIMULATED");
    await child();
    assert.equal(requests().filter(row => row.method === "POST").length, 1);
  });
  writeFileSync(join(traceDir, "results.json"), JSON.stringify({ tests: results, passed: results.length, realHttpRequests: 0 }, null, 2));
  console.log(`${results.length}/${results.length} PostgreSQL scenarios PASS. Real HTTP requests: 0. Evidence: ${traceDir}`);
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
