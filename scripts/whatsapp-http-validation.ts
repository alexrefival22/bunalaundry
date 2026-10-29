/** Runs the existing production build on loopback against the disposable test DB. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { prisma } from "../src/lib/db";
import { saveSettings } from "../src/lib/settings";

const target = new URL(process.env.DATABASE_URL ?? "http://invalid");
assert.ok(process.env.BUNA_WA_DB_TEST === "1" && target.protocol === "postgresql:"
  && target.hostname === "127.0.0.1" && target.port === "55439" && target.pathname === "/buna_wa_validation",
"Refusing HTTP validation without the disposable loopback database.");

async function main() {
  const dir = resolve("../whatsapp-http-tests"); mkdirSync(dir, { recursive: true });
  const blocker = join(dir, "block-external.cjs");
  writeFileSync(blocker, `globalThis.fetch = async () => { throw new Error("External HTTP disabled in validation"); };`);
  // Prevent accidentally talking to a server owned by another task.
  const { createServer } = await import("node:net");
  await new Promise<void>((accept, reject) => {
    const probe = createServer(); probe.on("error", reject); probe.listen(3309, "127.0.0.1", () => probe.close(() => accept()));
  });
  await saveSettings({ "whatsapp.provider": "gateway", "whatsapp.simulate": "true", "whatsapp.enabled": "true" });
  async function cookie(role: string) {
    const token = randomUUID();
    const user = await prisma.user.create({ data: { name: "HTTP validation", email: `${token}@example.invalid`, role, passwordHash: "invalid" } });
    await prisma.session.create({ data: { id: createHash("sha256").update(token).digest("hex"), userId: user.id, expiresAt: new Date(Date.now() + 300000) } });
    return `buna_session=${token}`;
  }
  const owner = await cookie("OWNER"), cashier = await cookie("CASHIER");
  const server = spawn(process.execPath, ["--require", blocker, ".next/standalone/server.js"], {
    cwd: process.cwd(), windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, HOSTNAME: "127.0.0.1", PORT: "3309", NODE_ENV: "production", BUNA_SEND_TOKEN: "",
      WHATSAPP_GATEWAY_SEND_ENABLED: "false", SESSION_SECRET: "synthetic-http-validation-secret-only" },
  });
  let output = "";
  server.stdout.on("data", data => output += data); server.stderr.on("data", data => output += data);
  const exited = new Promise<void>(accept => server.once("exit", () => accept()));
  try {
    const base = "http://127.0.0.1:3309";
    let ready = false;
    for (let i = 0; i < 50; i++) {
      try { await fetch(`${base}/api/notifications/connection`); ready = true; break; }
      catch { await new Promise(accept => setTimeout(accept, 200)); }
    }
    assert.ok(ready, output);
    assert.equal((await fetch(`${base}/api/notifications/connection`)).status, 401);
    assert.equal((await fetch(`${base}/api/notifications/connection`, { headers: { cookie: cashier } })).status, 403);
    const connection = await fetch(`${base}/api/notifications/connection`, { headers: { cookie: owner } });
    assert.equal(connection.status, 200);
    assert.deepEqual(await connection.json(), { data: { state: "unknown" } });
    const options = { method: "POST", headers: { cookie: owner, "content-type": "application/json", origin: base },
      body: JSON.stringify({ to: "628000000000", message: "Synthetic HTTP validation" }) };
    const first = await fetch(`${base}/api/notifications/test`, options);
    assert.equal(first.status, 200);
    const result = (await first.json()).data.result;
    assert.equal(result.status, "SIMULATED");
    const second = await fetch(`${base}/api/notifications/test`, options);
    assert.equal((await second.json()).data.result.id, result.id);
    assert.equal((await fetch(`${base}/api/notifications/test`, { ...options,
      headers: { ...options.headers, origin: "https://untrusted.example" } })).status, 403);
    writeFileSync(join(dir, "results.json"), JSON.stringify({ passed: 6, checks: ["anonymous 401", "cashier 403", "owner connection state only",
      "authenticated simulated send", "duplicate request same message id", "cross-origin 403"], externalHttpDisabled: true }, null, 2));
    console.log("6/6 production HTTP smoke checks PASS; external fetch disabled.");
  } finally {
    server.kill(); await exited;
    writeFileSync(join(dir, "server.log"), output);
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
