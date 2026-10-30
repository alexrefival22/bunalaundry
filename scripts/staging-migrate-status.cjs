const { spawnSync } = require("node:child_process");
const fs = require("node:fs");

const url = new URL(process.env.DATABASE_URL || "postgres://invalid");

if (
  url.hostname !== "localhost" ||
  url.port !== "5432" ||
  url.pathname !== "/bunalaun_staging" ||
  decodeURIComponent(url.username) !== "bunalaun_stage"
) {
  console.error("STOP: DATABASE_URL bukan database staging yang diharapkan.");
  process.exit(1);
}

const result = spawnSync(
  process.execPath,
  ["node_modules/prisma/build/index.js", "migrate", "status"],
  { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 }
);

const output = (result.stdout || "") + "\n" + (result.stderr || "");
fs.writeFileSync("/tmp/buna-staging-migrate-status.log", output, { mode: 0o600 });

console.log("EXIT CODE:", result.status);
console.log("OUTPUT TERAKHIR:");
console.log(output.slice(-1800).replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "[DATABASE_URL DISENSOR]"));

if (result.error) console.error("PROCESS ERROR:", result.error.message);
if (result.status !== 0) process.exitCode = 1;
