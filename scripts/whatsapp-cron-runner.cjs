const path = require("node:path");

process.env.WHATSAPP_GATEWAY_SEND_ENABLED = "true";

const { spawnSync } = require("node:child_process");

const result = spawnSync(
  process.execPath,
  [
    "--import",
    "tsx",
    "scripts/whatsapp-worker.ts"
  ],
  {
    cwd: path.resolve(__dirname, ".."),
    env: {
      ...process.env,
      WHATSAPP_GATEWAY_SEND_ENABLED: "true"
    },
    stdio: "inherit",
    timeout: 120000
  }
);

if (result.error) {
  console.error("Worker error:", result.error.message);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
