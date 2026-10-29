#!/usr/bin/env node
import { accessSync, constants, existsSync } from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const option = (name, fallback) => {
  const prefix = `${name}=`;
  const found = argv.find((value) => value.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
};

const root = process.cwd();
const expectedDb = option("--db", process.env.STAGING_DB_NAME || "bunalaun_staging");
const expectedHost = option("--host", process.env.STAGING_HOST || "staging.bunalaundry.com");
const buildDir = option("--build-dir", process.env.BUNA_NEXT_DIST_DIR || ".next");
const allowEnvFile = flag("--allow-env-file");

let failed = false;
let warned = false;
const pass = (message) => console.log(`PASS  ${message}`);
const warn = (message) => {
  warned = true;
  console.log(`WARN  ${message}`);
};
const fail = (message) => {
  failed = true;
  console.log(`FAIL  ${message}`);
};

const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) {
    fail(`${name} wajib diisi.`);
    return "";
  }
  return value;
};

const secret = (name, requiredValue) => {
  const value = requiredValue ? required(name) : process.env[name]?.trim() || "";
  if (!value) return "";
  if (value.length < 16) fail(`${name} minimal 16 karakter (disarankan 32+).`);
  else if (value.length < 32) warn(`${name} kurang dari 32 karakter.`);
  else pass(`${name} terisi (${value.length} karakter).`);
  return value;
};

if (existsSync(path.join(root, ".env")) && !allowEnvFile) {
  fail(
    "File .env ditemukan di app root staging. Hapus/rename agar cPanel Environment Variables menjadi satu-satunya sumber konfigurasi.",
  );
} else {
  pass("Tidak ada .env yang membayangi environment cPanel.");
}

const databaseUrl = required("DATABASE_URL");
if (databaseUrl) {
  try {
    const url = new URL(databaseUrl);
    if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
      fail("DATABASE_URL harus memakai protokol postgresql:// atau postgres://.");
    }
    const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
    const target = `${url.hostname}:${url.port || "5432"}/${database}`;
    if (database !== expectedDb) {
      fail(`DATABASE_URL menunjuk database "${database}", bukan "${expectedDb}".`);
    } else {
      pass(`DATABASE_URL menunjuk ${target} (user ${url.username || "tidak terbaca"}).`);
    }
  } catch {
    fail("DATABASE_URL bukan URL yang valid.");
  }
}

const appUrl = required("APP_URL");
if (appUrl) {
  try {
    const url = new URL(appUrl);
    if (url.protocol !== "https:") warn("APP_URL bukan HTTPS; cookie Secure dan tautan publik staging sebaiknya HTTPS.");
    if (url.hostname !== expectedHost) {
      fail(`APP_URL host "${url.hostname}" bukan "${expectedHost}".`);
    } else {
      pass(`APP_URL staging: ${url.origin}.`);
    }
    if (url.pathname !== "/" || url.search || url.hash) {
      warn("APP_URL sebaiknya hanya origin (tanpa path/query/hash).");
    }
  } catch {
    fail("APP_URL bukan URL yang valid.");
  }
}

secret("SESSION_SECRET", true);
const trackingSecret = secret("TRACKING_TOKEN_SECRET", false);
if (!trackingSecret) warn("TRACKING_TOKEN_SECRET kosong; token memakai fallback SESSION_SECRET. Disarankan secret terpisah.");
const previous = secret("TRACKING_TOKEN_SECRET_PREVIOUS", false);
if (previous && trackingSecret && previous === trackingSecret) {
  warn("TRACKING_TOKEN_SECRET_PREVIOUS sama dengan secret aktif; rotasi tidak bermakna.");
}

const uploadDir = required("UPLOAD_DIR");
if (uploadDir) {
  if (!path.isAbsolute(uploadDir)) {
    fail("UPLOAD_DIR harus path absolut.");
  } else {
    const normalized = path.resolve(uploadDir);
    const segments = normalized.split(path.sep);
    if (segments.includes(".next") || segments.includes(".next-local")) {
      fail("UPLOAD_DIR berada di dalam folder build/.next; pindahkan ke luar build.");
    } else if (segments.includes("public")) {
      warn("UPLOAD_DIR berada di bawah public; sebaiknya gunakan direktori storage terpisah.");
    } else {
      pass("UPLOAD_DIR berada di luar folder build.");
    }
    try {
      accessSync(normalized, constants.W_OK);
      pass("UPLOAD_DIR ada dan dapat ditulis.");
    } catch {
      fail("UPLOAD_DIR belum ada atau tidak dapat ditulis; buat dan atur permission sebelum deploy.");
    }
  }
}

if (process.env.NODE_ENV && process.env.NODE_ENV !== "production") {
  warn(`NODE_ENV=${process.env.NODE_ENV}; server.js wrapper akan memaksa production saat start.`);
}

const whatsappCredentials = [
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_ACCESS_TOKEN",
  "FONNTE_TOKEN",
  "WABLAS_TOKEN",
  "WABLAS_URL",
].filter((name) => process.env[name]?.trim());
if (whatsappCredentials.length > 0) {
  fail(
    `Kredensial WhatsApp terdeteksi di environment staging (${whatsappCredentials.join(", ")}). Kosongkan/hapus agar fallback tidak bisa mengirim pesan.`,
  );
} else {
  pass("Tidak ada kredensial provider WhatsApp di environment staging.");
}

const unused = [
  "WHATSAPP_SENDER",
  "WHATSAPP_API_VERSION",
  "WHATSAPP_TEMPLATE_LANGUAGE",
  "WHATSAPP_BUSINESS_NUMBER",
  "DEFAULT_TIMEZONE",
  "DEFAULT_CURRENCY",
].filter((name) => process.env[name]?.trim());
if (unused.length > 0) warn(`Env tidak dibaca source (hapus bila tidak perlu): ${unused.join(", ")}.`);
if (process.env.BUNA_NEXT_DIST_DIR) warn("BUNA_NEXT_DIST_DIR di-set; pastikan Application Root menunjuk folder build yang sesuai.");

const standalone = path.join(root, buildDir, "standalone");
const standaloneServer = path.join(standalone, "server.js");
const staticDir = path.join(standalone, ".next", "static");
const publicDir = path.join(standalone, "public");

if (existsSync(standaloneServer)) pass(`Standalone server ditemukan: ${path.relative(root, standaloneServer)}.`);
else fail(`Standalone server tidak ditemukan: ${path.relative(root, standaloneServer)}. Jalankan build.`);

if (existsSync(staticDir)) pass("Static assets standalone ditemukan.");
else fail("Static assets belum disalin ke .next/standalone/.next/static.");

if (existsSync(publicDir)) pass("Public assets standalone ditemukan.");
else fail("Public assets belum disalin ke .next/standalone/public.");

for (const name of [".env", ".env.local", ".env.production", ".env.production.local"]) {
  if (existsSync(path.join(standalone, name))) {
    fail(`${name} ikut tercopy ke folder standalone (${path.relative(root, path.join(standalone, name))}); hapus sebelum deploy agar tidak membawa secret lokal.`);
  }
}

if (existsSync(path.join(root, "server.js"))) {
  pass("server.js wrapper ada di Application Root.");
} else if (path.basename(root) === "standalone" && existsSync(standaloneServer)) {
  pass("Application Root adalah folder standalone dengan server.js bawaan.");
} else {
  fail("Tidak ada server.js di Application Root dan root bukan folder standalone.");
}

if (!process.env.PORT?.trim()) warn("PORT tidak di-set; Passenger harus menyediakannya, jika tidak standalone memakai 3000.");
if (process.env.HOSTNAME && !["0.0.0.0", "::"].includes(process.env.HOSTNAME)) {
  warn(`HOSTNAME=${process.env.HOSTNAME} diabaikan oleh server.js wrapper (dipaksa 0.0.0.0).`);
}

if (!existsSync(path.join(root, "prisma", "migrations"))) {
  warn("Folder prisma/migrations tidak ditemukan di Application Root; jalankan migration dari folder repo, bukan folder standalone.");
}

console.log("");
if (failed) {
  console.log("RESULT: NO-GO (perbaiki FAIL di atas sebelum migration/deploy).");
  process.exit(1);
}
console.log(warned ? "RESULT: GO dengan WARN (tinjau warning sebelum eksekusi)." : "RESULT: GO (preflight bersih).");