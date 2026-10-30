#!/usr/bin/env node
// Lightweight health watchdog: checks worker freshness + gateway reachability.
// Writes to ~/buna/health-alert.log on anomaly only (no WA sends).
const fs = require("fs");
const path = require("path");
const HOME = "/home/bunalaun";
const log = (m) => fs.appendFileSync(path.join(HOME, "buna/health-alert.log"),
  `${new Date().toISOString()} ${m}\n`);
try {
  const wl = path.join(HOME, "buna/whatsapp-worker.log");
  const st = fs.statSync(wl);
  if (Date.now() - st.mtimeMs > 5 * 60_000) log("ALERT: worker log stale >5min");
} catch (e) { log("ALERT: cannot stat worker log: " + e.message); }
try {
  const env = fs.readFileSync(path.join(HOME, "buna/.env"), "utf8");
  const token = (env.match(/^BUNA_SEND_TOKEN=(.*)$/m) || [])[1]?.trim();
  fetch("https://wa-api.bunalaundry.com/api/v1/health", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(10_000),
  }).then(r => { if (!r.ok) log("ALERT: gateway health HTTP " + r.status); })
    .catch(e => log("ALERT: gateway unreachable: " + e.message));
} catch (e) { log("ALERT: cannot read env: " + e.message); }
