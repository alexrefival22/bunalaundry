# Buna Laundry — Persyaratan Hosting untuk Deployment Produksi

> **Status dokumen:** laporan pemeriksaan (read-only). Dibuat 22 Oktober 2026.
> **Tidak ada** kode aplikasi, skema/database, atau dokumentasi deployment yang diubah.
> **Tidak ada** layanan hosting yang dibeli atau dibuat.
>
> Dokumen ini **melengkapi** `deployment.md` (panduan langkah demi langkah), bukan menggantikannya.
> `deployment.md` tetap utuh dan tidak diedit.

---

## 0. Ringkasan eksekutif

| Pertanyaan | Jawaban singkat (dasar: konfigurasi proyek, bukan asumsi) |
| --- | --- |
| Bisa di-host sebagai situs statis? | **Tidak.** Aplikasi butuh proses Node.js yang berjalan terus + PostgreSQL. |
| Jenis hosting yang cocok | **Hosting Node.js terkelola** (utama) atau **VPS** (alternatif). **Shared hosting/cPanel PHP: tidak cocok.** |
| Database | **PostgreSQL 17** (wajib), diakses lewat Prisma. Sebaiknya **dibeli/dikonfigurasi terpisah** (managed), kecuali VPS yang diurus sendiri. |
| Butuh object storage / CDN file? | **Tidak.** Tidak ada fitur upload; tidak ada folder `public/`. |
| Butuh cron/worker? | **Tidak** dari sisi aplikasi. Cron hanya berguna untuk **backup** database. |
| Butuh HTTPS? | **Wajib**, bukan opsional — cookie sesi memakai flag `Secure` saat `NODE_ENV=production`. |
| Environment variable wajib | `DATABASE_URL`, `SESSION_SECRET`, `APP_URL` (+ `NODE_ENV` diatur otomatis oleh Next.js). |
| Ukuran aplikasi saat ini | `node_modules` **≈ 874 MB** (33.556 file), sumber `src` **≈ 1 MB** (209 file), 28 model Prisma, 43 route API, 30 halaman. |
| Estimasi minimum realistis (uji) | 1 vCPU / 1 GB RAM / 10 GB disk untuk app; PostgreSQL 1 vCPU / 0,5–1 GB RAM / 5 GB. |
| Estimasi produksi awal | 2 vCPU / 2 GB RAM / 20 GB SSD untuk app; PostgreSQL 1–2 vCPU / 2 GB RAM / 10–20 GB + backup harian. |

**Peringatan penting soal angka:** bagian "spesifikasi" di bawah adalah **estimasi kapasitas operasional**
yang diturunkan dari arsitektur aplikasi. Angka itu **bukan** persyaratan resmi dari vendor mana pun dan
**bukan** hasil benchmark beban produksi. Yang benar-benar **mengikat** (karena tertulis di kode/konfigurasi)
adalah daftar di **Bagian 4** dan **Bagian 10**.

---

## 1. Metode pemeriksaan dan bukti

Pemeriksaan dilakukan langsung pada folder proyek yang terbuka, tanpa mengubah apa pun:

| Yang diperiksa | Cara | Hasil |
| --- | --- | --- |
| Manifest & dependency | `package.json`, `package-lock.json` | Terverifikasi (Bagian 2) |
| Konfigurasi Next.js | `next.config.ts`, `tsconfig.json`, `vitest.config.ts`, `postcss.config.mjs` | Terverifikasi |
| Skema & migrasi DB | `prisma/schema.prisma`, `prisma/migrations/` | 28 model, **6 migrasi** |
| Env | `.env.example` + pembacaan **nama** variabel di `.env` (nilai tidak dibaca/ditampilkan) | 11 nama variabel |
| Pemakaian env di kode | pencarian `process.env.*` di seluruh `src/` | 8 variabel benar-benar dipakai |
| Route & halaman | hitung `src/app/**/route.ts` dan `page.tsx` | 43 route API, 30 halaman |
| Upload / tulis file | pencarian `writeFile`/`mkdir`/`public/uploads` di `src/` | **Tidak ada** kode upload |
| Cron / worker | pencarian `cron`/`setInterval`/`queue`/`worker` di `src/` | **Tidak ada** |
| Auth | `src/lib/auth.ts`, `src/lib/password.ts`, `src/lib/signed-link.ts`, `src/lib/login-throttle.ts` | Session cookie + scrypt + throttle DB |
| Rate limit | `src/lib/api.ts` | In-memory `Map` (per proses) |
| Integrasi eksternal | `src/lib/whatsapp.ts` | WhatsApp Cloud API (opsional, default simulasi) |
| Runtime versi | `node -v`, `npm -v`, `npx prisma -v` | Node **v24.22.0**, npm **11.19.1**, Prisma **6.19.3** |
| Database lokal | `npx prisma migrate status`, `psql` | PostgreSQL **17.11**, 6 migrasi, "up to date", ukuran DB seed **10 MB** |
| Test | `npx vitest run` | **12 file / 217 test lolos** |
| Build produksi | `npm run build` | **Gagal di mesin ini** karena `EPERM` (file Prisma DLL dikunci proses `next dev` yang sedang berjalan) — bukan cacat konfigurasi; lihat 3.13 |

**Yang tidak diverifikasi di sesi ini:** hasil `next build` end-to-end (dev server sedang berjalan dan
mengunci binary Prisma; mematikannya akan mengubah kondisi lingkungan kerja Anda), `npm audit`, dan
perilaku runtime di Linux. Riwayat proyek (`PROGRESS.md`) mencatat `npm run build` pernah sukses
(`Compiled successfully`, ±48 detik).

---

## 2. Stack teknologi yang benar-benar ditemukan

| Lapisan | Yang ditemukan | Bukti |
| --- | --- | --- |
| Framework | **Next.js 15.5.28** (App Router, Server Components) | `package.json`, `package-lock.json` |
| UI runtime | **React 19.2.0** / React DOM 19.2.0 | `package.json` |
| Bahasa | **TypeScript 5.9.x** (`strict: true`, target ES2022) | `tsconfig.json` |
| Styling | **Tailwind CSS 3.4.19** + PostCSS 8 + Autoprefixer 10 | `tailwind.config.ts`, `postcss.config.mjs` |
| Ikon / util | `lucide-react`, `clsx`, `tailwind-merge`, `date-fns` | `package.json` |
| Validasi | **Zod 3.25.76** | `package.json`, `src/lib/validation.ts` |
| ORM | **Prisma 6.19.3** (`prisma` + `@prisma/client`) | `prisma/schema.prisma` |
| Database | **PostgreSQL** (target tunggal dev + produksi) — lokal **17.11** | komentar skema + `select version()` |
| PDF | **pdf-lib 1.17.1** (font standar Helvetica, tanpa file font eksternal) | `src/lib/invoice-pdf.ts`, `src/lib/partner-invoice-pdf.ts` |
| Excel | **exceljs 4.4.0** (dibuat di memori, dikirim sebagai buffer) | `src/lib/export-excel.ts` |
| Test | **Vitest 3.2.7** (environment `node`) | `vitest.config.ts` |
| Package manager | **npm** — `package-lock.json`, `lockfileVersion: 3` | root proyek |
| Runtime yang dipakai saat audit | **Node v24.22.0** (tidak dipatok di repo) | `node -v` |
| Script runner tambahan | `tsx` (untuk `prisma/seed.ts`) | `package.json` |

**Tidak ditemukan (penting untuk hosting):** `Dockerfile`, `vercel.json`, `netlify.toml`, `.nvmrc`,
`.node-version`, `engines.node`, folder `.github/` (CI/CD), `middleware.ts`, `instrumentation.ts`,
folder `public/`, konfigurasi ESLint, dan **repo Git lokal (`.git` tidak ada)**.

---

## 3. Temuan konfigurasi yang memengaruhi hosting

### 3.1 Aplikasi butuh server dinamis (bukan statis)

- Semua data berasal dari PostgreSQL melalui Prisma (`src/lib/db.ts`) — tidak ada sumber data statis.
- 28 dari 30 halaman menulis `export const dynamic = "force-dynamic"`; 2 sisanya (`/` dan `/login`)
  memakai `cookies()` sehingga tetap dirender per request.
- Semua route API (`src/app/api/**/route.ts`) adalah Route Handler Node.js; 4 di antaranya menulis
  eksplisit `export const runtime = "nodejs"` (3 route PDF + ekspor Excel).
- Autentikasi berbasis cookie `httpOnly` + tabel `Session` di database.

**Kesimpulan:** `next build` menghasilkan server yang harus dijalankan dengan `next start`.
Tidak ada mode ekspor statis (`output: "export"`), tidak ada `next/image`, tidak ada ISR.

### 3.2 Tidak ada `output: "standalone"`

`next.config.ts` hanya berisi `reactStrictMode`, `poweredByHeader: false`, dan
`experimental.serverActions.bodySizeLimit: "2mb"`. Karena `standalone` tidak diaktifkan,
**runtime membutuhkan `node_modules` lengkap** di direktori aplikasi (bukan satu file server mandiri).
Konsekuensi untuk VPS: jangan hanya menyalin `.next`; jalankan `npm ci` (atau `npm ci --omit=dev`
setelah build) di server.

### 3.3 `prisma` ada di `devDependencies`

`prisma` (CLI) dan `tsx` ada di `devDependencies`, sedangkan `@prisma/client` di `dependencies`.
Karena `build` = `prisma generate && next build`, dan migrasi produksi memakai `prisma migrate deploy`:

- **Build/pre-deploy WAJIB menginstal devDependencies.** Jika platform menjalankan
  `npm ci --omit=dev`, perintah build dan migrasi akan gagal (`prisma: not found`).
- Ini bukan bug, tetapi harus dikonfigurasi benar di hosting.

### 3.4 Versi Node tidak dipatok

Tidak ada `engines.node`, `.nvmrc`, atau `.node-version`. Batas minimum dari dependency terpasang:

| Paket | `engines.node` |
| --- | --- |
| next 15.5.28 | `^18.18.0 \|\| ^19.8.0 \|\| >= 20.0.0` |
| prisma / @prisma/client 6.19.3 | `>=18.18` |
| vitest 3.2.7 (dev) | `^18.0.0 \|\| ^20.0.0 \|\| >=22.0.0` |

**Rekomendasi:** pilih satu versi LTS modern (Node 20/22/24) dan **patok di hosting**; Node 18 sudah
EOL sehingga jangan memilih paket hosting yang hanya menyediakan Node 18. Versi yang terverifikasi
di mesin audit: **v24.22.0**.

### 3.5 Env: `.env.example` tidak sinkron dengan kode

| Variabel | Dibaca kode? | Ada di `.env.example`? |
| --- | --- | --- |
| `DATABASE_URL` | Ya | Ya |
| `SESSION_SECRET` | Ya | Ya |
| `APP_URL` | Ya | Ya |
| `WHATSAPP_PHONE_NUMBER_ID` | Ya | Ya |
| `WHATSAPP_ACCESS_TOKEN` | Ya | Ya |
| `WHATSAPP_SIMULATE` | Ya (`src/lib/whatsapp.ts`) | **Tidak** |
| `WHATSAPP_SENDER` | Ya (`src/lib/whatsapp.ts`) | **Tidak** |
| `NODE_ENV` | Ya (hanya dibandingkan) | Ya — tapi **jangan diset manual** di hosting |
| `WHATSAPP_API_VERSION` | **Tidak** (versi `v21.0` di-hardcode) | Ya |
| `WHATSAPP_TEMPLATE_LANGUAGE` | **Tidak** | Ya |
| `WHATSAPP_BUSINESS_NUMBER` | **Tidak** | Ya |
| `DEFAULT_TIMEZONE` | **Tidak** (timezone dari tabel `Setting`) | Ya |
| `DEFAULT_CURRENCY` | **Tidak** (mata uang dari tabel `Setting`) | Ya |

Konsekuensi: dua variabel yang **benar-benar berpengaruh** (`WHATSAPP_SIMULATE`, `WHATSAPP_SENDER`)
tidak tercantum di template env. Saat menyiapkan hosting, salin daftar dari **Bagian 16**, bukan dari
`.env.example` saja. (Laporan ini tidak mengubah `.env.example`.)

### 3.6 Rate limit in-memory → utamakan satu instance

`src/lib/api.ts` menyimpan counter di `Map` global per proses (`rateLimit()`). Artinya:

- Pada **satu** instance Node yang berjalan lama: berfungsi.
- Pada **serverless / multi-instance**: batas tidak konsisten antar instance dan hilang saat restart.

Proteksi brute-force password tetap kuat karena memakai tabel `LoginAttempt` di database
(`src/lib/login-throttle.ts`, 5 gagal/15 menit → kunci 15 menit per email+IP). Namun **disarankan
satu instance** (atau tambahkan rate limit di platform/WAF).

### 3.7 `getIp()` mempercayai `x-forwarded-for`

`getIp()` mengambil elemen pertama `x-forwarded-for`, lalu `x-real-ip`. Untuk audit log dan throttle:

- Reverse proxy/load balancer **harus menimpa** header itu (bukan hanya menambahkan), jika tidak
  klien bisa memalsukan IP.
- Hosting tanpa proxy (Node terekspos langsung) akan membuat semua request tercatat tanpa IP.

### 3.8 `assertSameOrigin()` membandingkan `Origin` dengan header `Host`

Semua mutasi API memakai proteksi CSRF berbasis origin (`src/lib/api.ts`). Jika reverse proxy
mengganti header `Host` menjadi alamat internal (mis. `localhost:3000`), maka **POST/PUT/DELETE dari
browser akan ditolak 403**. Proxy harus meneruskan `Host` asli (atau Next.js harus dikonfigurasi
mempercayai `X-Forwarded-Host`).

### 3.9 Tidak ada upload file & tidak ada penyimpanan persisten

- Tidak ada folder `public/` (`.gitignore` menyebut `/public/uploads/*`, tetapi folder dan kodenya
  tidak ada — sisa rencana lama).
- Tidak ada `writeFile`/`mkdir` di `src/`.
- Logo invoice diisi sebagai **URL eksternal** di `/settings` (dirender `<img>`, bukan `next/image`).

**Konsekuensi:** filesystem boleh read-only, tidak perlu object storage, tidak perlu volume persisten.
Semua data bisnis ada di PostgreSQL.

### 3.10 Tidak ada background job / scheduler

Notifikasi WhatsApp dikirim **sinkron di dalam request** (`sendWhatsapp()` memanggil
`https://graph.facebook.com/v21.0/...`). Tidak ada retry worker, tidak ada queue.
Konsekuensi: request bisa tertahan bila jaringan keluar lambat (tidak ada `AbortSignal`/timeout eksplisit
di `fetch` tersebut) → host harus mengizinkan koneksi keluar dan punya timeout request yang wajar.

### 3.11 Beban CPU/memori in-process: PDF & Excel

- PDF dibuat dengan `pdf-lib` di memori proses (`renderInvoicePdf`, `renderPartnerInvoicePdf`).
- Excel dibuat dengan `exceljs` di memori, dan `buildReport()` memuat **semua** payment/order/expense
  dalam rentang tanggal (maksimum **366 hari**, lihat `src/lib/reports.ts`) tanpa pagination.

Konsekuensi: ekspor laporan setahun adalah operasi paling berat (CPU + RAM) dan memblokir event loop
Node. Ini alasan utama RAM/CPU tidak boleh terlalu kecil.

### 3.12 Tabel yang tumbuh tanpa pembersihan otomatis

- `Session`: masa berlaku 7 hari, baris kedaluwarsa hanya dihapus saat token itu dipakai.
  `cleanupExpiredSessions()` **ada tetapi tidak dipanggil dari mana pun**.
- `AuditLog` dan `NotificationLog`: hanya bertambah (tidak ada retensi otomatis).
- `LoginAttempt`: dibersihkan oportunistik saat login gagal.

Konsekuensi: ukuran database naik monoton. Perlu kebijakan retensi/arsip (lihat Bagian 13 dan 18).

### 3.13 Build di Windows gagal bila aplikasi sedang berjalan (temuan lingkungan)

`npm run build` = `prisma generate && next build`. Saat audit, perintah itu berhenti dengan:

```
EPERM: operation not permitted, rename '...\node_modules\.prisma\client\query_engine-windows.dll.node.tmp2732'
      -> '...\node_modules\.prisma\client\query_engine-windows.dll.node'
```

Penyebab: proses `next dev` (port 3000) sedang berjalan dan mengunci DLL Prisma di Windows.
**Bukan** masalah konfigurasi produksi (Linux tidak mengunci file seperti ini), tetapi penting untuk
alur kerja: hentikan dev server sebelum build, dan hindari menjalankan build dari folder OneDrive
(riwayat `PROGRESS.md` mencatat kendala `EINVAL readlink` akibat OneDrive).

### 3.14 Belum ada repo Git

`.git` tidak ada di folder proyek. Platform yang melakukan deploy dari Git (Railway/Vercel/Render)
memerlukan repo. Ini prasyarat administratif, bukan cacat kode — dan tidak diubah dalam laporan ini.

### 3.15 Dokumentasi lama sedikit tertinggal dari kode

`deployment.md` menyebut **5 migrasi** dan **195 test**; kondisi sekarang **6 migrasi** dan
**217 test**. Selain itu `deployment.md` menyatakan "tidak ada folder `public/`" — itu masih benar.
Laporan ini memakai angka terbaru; `deployment.md` **tidak diubah** sesuai instruksi.

### 3.16 Tidak ada health check endpoint

Tidak ada `/api/health`, `/healthz`, atau sejenisnya. Untuk uptime monitor, gunakan `GET /login`
(200 tanpa login) atau tambahkan endpoint khusus (perubahan kode, di luar cakupan laporan ini).

---

## 4. Kebutuhan teknis per area (sesuai 10 poin yang diminta)

### 4.1 Framework, runtime, package manager, lockfile

| Item | Nilai |
| --- | --- |
| Framework | Next.js 15.5.28 (App Router) + React 19.2.0 |
| Runtime | Node.js — **wajib** (bukan PHP/Python, bukan hosting file statis) |
| Versi minimum dari dependency | Node ≥ 18.18 (Next), ≥ 18.18 (Prisma); **rekomendasi Node 20/22/24 LTS** |
| Versi saat audit | Node v24.22.0, npm 11.19.1 |
| Package manager | npm |
| Lockfile | `package-lock.json`, `lockfileVersion: 3` → gunakan `npm ci` |
| Native dependency | `@prisma/client` membawa **query engine binary** (spesifik per OS/arsitektur) |

### 4.2 Script development, build, start, dan test

| Script | Perintah | Dipakai di hosting? |
| --- | --- | --- |
| `dev` | `next dev` | Tidak (hanya lokal) |
| `build` | `prisma generate && next build` | **Ya — build command wajib** |
| `start` | `next start` | **Ya — start command wajib** (`PORT` dari platform) |
| `test` | `vitest run` | Tidak wajib (disarankan di CI) |
| `typecheck` | `tsc --noEmit` | Tidak wajib (disarankan di CI) |
| `lint` | `next lint` | **Tidak bisa dipakai** — tidak ada konfigurasi ESLint |
| `db:deploy` | `prisma migrate deploy` | **Ya — pre-deploy/release command** |
| `db:seed` | `tsx prisma/seed.ts` | **Jangan** di produksi (membuat akun demo) |
| `db:start` / `db:stop` / `db:status` | `scripts/pg.ps1` (PowerShell) | Tidak — khusus Windows/lokal |
| `db:backup` | `scripts/backup.ps1` (PowerShell) | Tidak — khusus Windows (lihat 13.2) |

### 4.3 Server dinamis atau situs statis?

**Server dinamis.** Bukti: Prisma + PostgreSQL, `cookies()` untuk sesi, Route Handler untuk PDF/Excel,
`force-dynamic` pada hampir semua halaman. Tidak ada `output: "export"`.

### 4.4 Database, ORM, migrasi, dan koneksi produksi

| Item | Nilai |
| --- | --- |
| Engine | **PostgreSQL** (lokal terverifikasi **17.11**) |
| ORM | Prisma 6.19.3, `provider = "postgresql"` |
| Koneksi | `DATABASE_URL` (satu variabel; **tidak ada `directUrl`**) |
| Migrasi | 6 migrasi SQL di `prisma/migrations/` → `prisma migrate deploy` |
| Ekstensi khusus | Tidak ada (SQL murni, tanpa `CREATE EXTENSION`) |
| Pool koneksi | Default Prisma (`num_cpus * 2 + 1` per proses) — tidak diatur di URL |
| TLS | Didukung lewat parameter URL (`sslmode=require`); belum dipakai di lokal |

**Implikasi produksi:**

- Migrasi butuh **koneksi langsung (direct/unpooled)**. Jika database memakai PgBouncer/pooler,
  `prisma migrate deploy` bisa gagal karena skema tidak punya `directUrl`. Solusi tanpa ubah kode:
  jalankan migrasi dengan URL direct (dari mesin deploy/CI) atau pilih penyedia yang memberi URL
  langsung terpisah.
- Bila memakai pooler, tambahkan parameter yang didokumentasikan Prisma (`pgbouncer=true`,
  `connection_limit=...`) — periksa dokumentasi Prisma 6 saat menerapkannya.
- Database harus **persisten** dan **satu region** dengan app, karena setiap request halaman
  melakukan query `Session`.

### 4.5 Environment variables

Lihat **Bagian 16** (hanya nama, tanpa nilai). Ringkas: **3 wajib** (`DATABASE_URL`,
`SESSION_SECRET`, `APP_URL`) dan **4 opsional** (WhatsApp). Variabel lain di `.env.example`
tidak dibaca kode.

### 4.6 Autentikasi, API, upload, penyimpanan, job, integrasi

| Aspek | Fakta |
| --- | --- |
| Autentikasi | Cookie `buna_session` (`httpOnly`, `sameSite=lax`, `secure` saat production), token 32 byte acak, **hash SHA-256** di tabel `Session`, TTL 7 hari |
| Password | `scrypt` (Node `crypto`), format `scrypt:<salt>:<digest>` — tanpa library eksternal |
| Otorisasi | RBAC 5 role (`OWNER`, `ADMIN`, `CASHIER`, `OPERATOR`, `PARTNER`); guard di layout/halaman dan `requireApiUser()` |
| Brute-force | Tabel `LoginAttempt` (persisten) + rate limit in-memory |
| API | 43 Route Handler (`/api/...`), JSON, same-origin (CSRF check) |
| Tautan invoice publik | `/i/<token>` — HMAC-SHA256 dengan `SESSION_SECRET`, **tanpa kedaluwarsa** |
| Upload file | **Tidak ada** |
| Penyimpanan persisten | **Tidak perlu** (semua data di PostgreSQL) |
| Background job / queue | **Tidak ada** |
| Scheduler | **Tidak ada** di aplikasi |
| Integrasi eksternal | **WhatsApp Cloud API** (`graph.facebook.com`), opsional, default simulasi |
| Email / payment gateway | **Tidak ada** |
| Layanan lain | Tidak ada (tanpa Redis, S3, auth provider, analytics) |

### 4.7 Domain, HTTPS, dan konfigurasi jaringan

- **Domain:** tidak wajib (subdomain platform cukup), tetapi `APP_URL` harus URL publik final
  karena dipakai untuk tautan invoice yang dikirim lewat WhatsApp.
- **HTTPS:** **wajib**. Cookie sesi memakai `secure: NODE_ENV === "production"`; tanpa TLS browser
  menolak cookie → login tidak berfungsi.
- **Jaringan keluar:** hanya untuk WhatsApp (opsional) dan registry npm saat build.
- **Jaringan masuk:** satu port HTTP di belakang proxy TLS. Tidak ada WebSocket.
- **Header proxy:** `Host` harus dipertahankan (CSRF), `X-Forwarded-For` harus ditimpa (throttle/audit).

### 4.8 Persyaratan build dan runtime

| Tahap | Persyaratan |
| --- | --- |
| Install | `npm ci` **dengan devDependencies** (Prisma CLI dibutuhkan), akses registry npm, ±874 MB untuk `node_modules` |
| Generate | `prisma generate` — binary engine harus cocok OS target; **build dan runtime di OS/arsitektur sama** |
| Build | `next build` — CPU + RAM signifikan; riwayat proyek mencatat ±48 detik |
| Start | `next start` (Node, `PORT` dari env), **satu proses jangka panjang** |
| Filesystem | `.next` harus ada; tidak perlu disk persisten untuk data; read-only di luar folder build/cache |
| OS | Linux x64/arm64 dengan OpenSSL (Prisma butuh `libssl`); Alpine butuh `openssl` + `libc6-compat` |

### 4.9 Backup dan pemulihan data

Seluruh state bisnis ada di PostgreSQL — termasuk pengaturan bisnis (tabel `Setting`), template
WhatsApp, audit log, dan sesi login. Tidak ada file yang perlu dibackup. Detail di **Bagian 13**.

### 4.10 Keterbatasan hosting gratis

Ringkasan di **Bagian 15**. Yang paling menentukan: cold start/sleep, batas koneksi database,
ketentuan non-komersial, dan tidak adanya SLA.

---

## 5. Spesifikasi hosting

> Dua tabel di bawah adalah **estimasi** untuk operasional awal, bukan angka resmi dari kode
> maupun dari vendor. Justifikasi tiap angka ada di **Bagian 6**.

### 5.1 Minimum yang masuk akal untuk pengujian (staging / uji internal)

| Komponen | Spesifikasi | Catatan |
| --- | --- | --- |
| Aplikasi (Node) | **1 vCPU (shared) / 1 GB RAM / 10 GB disk** | Cukup untuk 1–3 penguji, data uji |
| Runtime | Node **20/22 LTS** dipatok | Jangan Node 18 (EOL) |
| Database | **PostgreSQL 16/17**, 1 vCPU shared, **0,5–1 GB RAM**, 5 GB storage | Boleh add-on platform |
| Instance | **1 instance**, tanpa autoscaling | Rate limit in-memory & sesi DB paling stabil di satu proses |
| Build | Dijalankan di builder platform (RAM builder ≥ 1,5 GB) | Jangan build di VPS 1 GB tanpa swap |
| HTTPS | Wajib (sertifikat otomatis) | Cookie `Secure` |
| Env | 3 wajib + 4 opsional WhatsApp | Bagian 16 |
| Backup | Minimal backup manual sebelum uji migrasi | Belum perlu SLA |
| Biaya | Paket termurah yang punya Node + PostgreSQL + HTTPS | Harga berubah-ubah; cek halaman resmi |

### 5.2 Rekomendasi untuk produksi awal (satu outlet, tim kecil)

| Komponen | Spesifikasi | Alasan ringkas |
| --- | --- | --- |
| Aplikasi (Node) | **2 vCPU / 2 GB RAM / 20 GB SSD** | PDF & Excel in-process; headroom GC; ruang dua deployment |
| Runtime | Node **22 LTS** (atau 20/24 LTS) dipatok di platform | Konsisten dengan build |
| Instance | **1 instance** (boleh 2 hanya bila rate limit dipindah ke platform) | `rateLimit()` in-memory |
| Database | **PostgreSQL 17**, **1–2 vCPU**, **2 GB RAM**, **10–20 GB SSD** | Session lookup tiap request + query laporan |
| Koneksi DB | Pool ≥ 20 koneksi; URL **direct** tersedia untuk migrasi | Prisma default pool + `migrate deploy` |
| Region | **Singapore / Jakarta** (terdekat pengguna) | Latensi per request |
| Backup | **Harian otomatis, retensi 14–30 hari**, + salinan off-site | Data bisnis 100% di DB |
| Monitoring | Uptime check ke `/login` + log retention 7–30 hari | Tidak ada endpoint health |
| HTTPS/Domain | Sertifikat terkelola + domain sendiri (opsional) | `APP_URL` final |
| WhatsApp | Opsional: kredensial + `WHATSAPP_SIMULATE=false` | Butuh egress internet |

**Tidak perlu dibeli:** object storage, CDN file, Redis, message queue, worker/cron aplikasi,
layanan email transaksional.

---

## 6. Kebutuhan RAM, CPU, penyimpanan, runtime, dan database (beserta alasan)

### 6.1 Runtime

| Kebutuhan | Nilai | Dasar |
| --- | --- | --- |
| Node.js | **Wajib**, ≥ 18.18; rekomendasi **20/22/24 LTS** | `engines` Next 15 & Prisma 6 |
| Bukan Edge/serverless-only | Ya | Prisma + `crypto` + `runtime = "nodejs"` |
| `node_modules` saat runtime | **Wajib ada** | Tidak ada `output: "standalone"` |
| OS | Linux x64/arm64 + OpenSSL | Binary Prisma |
| Proses | Jangka panjang, satu instance | Sesi DB + rate limit in-memory |

### 6.2 RAM

| Fakta terukur | Nilai |
| --- | --- |
| `node_modules` | 873,7 MB / 33.556 file |
| `.next` (artefak dev saat audit) | 382,1 MB (cache dev 350,8 MB; server 17,6 MB; static 13,4 MB) |
| Sumber `src` | 1,0 MB / 209 file |
| Database seed lokal | 10 MB |

| Estimasi (bukan angka resmi) | Nilai | Alasan |
| --- | --- | --- |
| Runtime `next start` idle–normal | **±150–400 MB RSS** | Baseline Node + Next + Prisma engine |
| Puncak saat ekspor Excel setahun | **+300–800 MB** | `buildReport()` memuat semua baris + workbook `exceljs` di memori |
| Puncak saat render PDF besar | **+50–200 MB** | `pdf-lib` membangun dokumen di memori |
| **Minimum aman produksi** | **2 GB** | Menghindari OOM saat ekspor/PDF bersamaan dengan trafik kasir |
| Minimum uji | 1 GB | Trafik rendah, ekspor jarang |

> Catatan: dev server di mesin audit terlihat memakai ~1,1 GB working set setelah kompilasi panjang.
> Itu **bukan** angka produksi (dev menyimpan banyak cache), tetapi menunjukkan bahwa 512 MB
> sangat tidak disarankan.

### 6.3 CPU

| Estimasi | Nilai | Alasan |
| --- | --- | --- |
| Minimum uji | 1 vCPU shared | Trafik internal |
| Produksi awal | **2 vCPU** | Node single-thread: pembuatan PDF/Excel memblokir event loop; vCPU kedua menampung request lain + OS |
| Build | 2 vCPU lebih nyaman | `next build` + type-check |

### 6.4 Penyimpanan

| Kebutuhan | Nilai | Alasan |
| --- | --- | --- |
| Disk app minimum | **10 GB** | `node_modules` ±874 MB + `.next` + log + margin |
| Disk app produksi | **20 GB** | Ruang dua build (rollback) + cache + log |
| Disk database | **10–20 GB** | Lihat estimasi pertumbuhan di 6.5 |
| Penyimpanan persisten untuk file | **Tidak perlu** | Tidak ada upload |

### 6.5 Database

| Estimasi pertumbuhan (asumsi, bukan dari kode) | Perkiraan |
| --- | --- |
| Baseline kosong + 6 migrasi | < 50 MB |
| ±50–100 order/hari | ±0,1–0,3 GB/tahun (order + item + payment + audit + notifikasi) |
| Rekomendasi alokasi awal | **10 GB** (memberi ruang beberapa tahun) |
| RAM database | 1–2 GB (shared buffers + koneksi Prisma) |

Angka pertumbuhan bergantung pada volume nyata dan retensi `AuditLog`/`NotificationLog`/`Session`
(tidak ada pembersihan otomatis — lihat 3.12). Ini **belum bisa dipastikan** dari kode; lihat Bagian 18.

---

## 7. Shared hosting, hosting Node.js terkelola, atau VPS?

| Opsi | Cocok? | Alasan (berdasarkan konfigurasi proyek) |
| --- | --- | --- |
| **Shared hosting / cPanel (PHP)** | **TIDAK** | Tidak menjalankan proses Node.js jangka panjang; biasanya hanya MySQL (proyek butuh PostgreSQL); tidak ada `next start`; tidak ada dukungan build Next 15. Mengunggah folder proyek ke `public_html` tidak akan membuat aplikasi jalan. |
| **Static hosting** (GitHub Pages, Netlify Drop, S3 statis) | **TIDAK** | Tidak ada server, tidak ada DB, tidak ada sesi login. Tidak ada `output: "export"`. |
| **Hosting Node.js terkelola** (Railway/Render/Fly/Koyeb + PostgreSQL terkelola) | **YA — pilihan utama** | Menjalankan `npm run build` + `npm run start` seperti lokal; mendukung env var, HTTPS, log, dan pre-deploy `prisma migrate deploy`; satu instance mudah dipertahankan. |
| **Serverless functions** (Vercel/Netlify Functions) | **Bisa, dengan syarat** | Perlu connection pooling DB, URL direct untuk migrasi, durasi fungsi cukup untuk PDF/Excel, dan rate limit in-memory melemah. Paket Hobby umumnya non-komersial. |
| **VPS** (Nginx + systemd/PM2 + PostgreSQL) | **YA — alternatif** | Paling fleksibel, tetapi Anda mengurus OS update, TLS, firewall, supervisor, backup, dan monitoring. Butuh ≥ 2 GB RAM bila build di mesin yang sama. |
| **Docker/PaaS berbasis image** | Bisa | Namun **tidak ada `Dockerfile`** di repo — harus dibuat sendiri (perubahan file, di luar laporan ini). |

**Kesimpulan:** untuk produksi awal, **hosting Node.js terkelola** adalah pilihan paling rendah risiko.
VPS masuk akal bila ada orang yang siap menangani operasional server, atau bila volume sudah membuat
biaya terkelola tidak efisien.

---

## 8. Apakah database harus dibeli/dikonfigurasi terpisah?

| Skenario | Saran |
| --- | --- |
| Hosting Node.js terkelola | **Ya — pakai PostgreSQL terkelola** (add-on platform atau penyedia terpisah). Alasan: backup otomatis, patch, PITR, dan koneksi langsung untuk migrasi. |
| VPS | **Bisa menyatu** (PostgreSQL di server yang sama) untuk skala kecil, tetapi **disarankan tetap terpisah/terkelola** agar backup dan pemulihan tidak bergantung pada satu mesin. Jika menyatu: wajib backup otomatis + uji restore. |
| Shared hosting | Tidak relevan (tidak bisa menjalankan aplikasi). |

**Catatan teknis penting:**

- Proyek memakai **satu** `DATABASE_URL`. Tidak ada `directUrl`. Jika penyedia hanya memberi URL
  pooled, migrasi harus dijalankan dengan URL direct (dari CI/laptop) — tanpa mengubah kode.
- Database harus berada di **region yang sama** dengan aplikasi. Setiap request halaman melakukan
  query ke tabel `Session`.
- Aktifkan **TLS** (`sslmode=require`) untuk koneksi publik.
- **Jangan** memakai database gratis yang **auto-pause** sebagai produksi: request pertama setelah
  idle akan lambat/timeout, dan Prisma akan melaporkan error koneksi.

---

## 9. Fitur hosting yang WAJIB tersedia

| # | Fitur | Mengapa wajib (dari kode) |
| --- | --- | --- |
| 1 | Runtime **Node.js** yang bisa dipatok versinya (20/22/24 LTS) | Next 15 + Prisma 6; `next start` |
| 2 | Perintah **build** dapat dikonfigurasi = `npm run build` | Build harus menjalankan `prisma generate` |
| 3 | Perintah **start** dapat dikonfigurasi = `npm run start` | `next start`, membaca `PORT` |
| 4 | **devDependencies terpasang saat build** | `prisma` CLI ada di devDependencies |
| 5 | **PostgreSQL** terkelola/instance sendiri, persisten, satu region | Semua data bisnis |
| 6 | **Environment variables** (secret) yang bisa diisi tanpa commit | `DATABASE_URL`, `SESSION_SECRET`, `APP_URL` |
| 7 | **HTTPS** dengan sertifikat valid | Cookie sesi `Secure` |
| 8 | **Restart otomatis** bila proses mati | Proses Node jangka panjang |
| 9 | **Log** aplikasi (stdout/stderr) yang bisa diakses | `console.error` dipakai untuk error API |
| 10 | **Koneksi keluar (egress) HTTP/HTTPS** | WhatsApp (opsional) + registry npm saat build |
| 11 | **Pre-deploy/release command** (atau akses menjalankan migrasi) | `prisma migrate deploy` |
| 12 | **Backup database** otomatis **atau** akses `pg_dump` | Tidak ada backup bawaan di aplikasi |
| 13 | **Header proxy benar** (`Host` dipertahankan, `X-Forwarded-For` ditimpa) | CSRF check + throttle login |
| 14 | **Disk ≥ 10 GB** untuk build + runtime | `node_modules` ±874 MB + `.next` |
| 15 | **Satu instance** (atau rate limit di platform) | `rateLimit()` in-memory |

---

## 10. Fitur opsional yang bisa ditambahkan kemudian

| # | Fitur | Manfaat | Kapan perlu |
| --- | --- | --- | --- |
| 1 | Domain kustom + DNS | Profesionalisme, `APP_URL` stabil | Sebelum go-live komersial |
| 2 | Backup retensi panjang / PITR | RPO lebih kecil | Setelah ada transaksi nyata |
| 3 | Uptime monitoring eksternal | Deteksi downtime | Segera setelah online (pakai `/login`) |
| 4 | Log retention lebih lama / agregator | Investigasi insiden | Saat mulai ada insiden |
| 5 | Staging environment terpisah | Uji migrasi & rilis | Sebelum perubahan skema berikutnya |
| 6 | Rate limit di platform/WAF | Pengganti `Map` in-memory | Jika pindah ke multi-instance |
| 7 | Object storage (S3/R2) | **Belum dibutuhkan** — hanya jika nanti ada upload | Jika fitur upload ditambahkan |
| 8 | CDN | Mempercepat aset `/_next/static` | Jika pengguna tersebar |
| 9 | Read replica DB | Skala baca laporan | Volume besar |
| 10 | Worker/queue | Notifikasi async, retry | Jika WhatsApp dipakai intensif |
| 11 | Autoscaling multi-instance | Kapasitas | Setelah rate limit dipindah keluar proses |
| 12 | CI/CD (GitHub Actions) | typecheck + test + build otomatis | Saat tim bertambah |
| 13 | Alert biaya & budget | Kontrol pengeluaran | Segera setelah memilih paket berbayar |

---

## 11. Risiko jika membeli paket yang tidak sesuai

| Paket yang salah | Yang terjadi | Dampak bisnis |
| --- | --- | --- |
| Shared hosting / cPanel PHP | `next start` tidak bisa dijalankan; PostgreSQL tidak tersedia | Aplikasi tidak bisa online sama sekali |
| Static hosting (GitHub Pages/Netlify statis) | Tidak ada server & DB | Sama seperti di atas |
| Node 18 saja | Dependency masih jalan, tetapi runtime EOL | Risiko keamanan tanpa patch |
| RAM 512 MB (produksi) | Berisiko OOM saat ekspor Excel/PDF atau beberapa user bersamaan | Proses restart, request gagal |
| RAM 1 GB + build di mesin yang sama (VPS tanpa swap) | `next build` bisa kehabisan memori | Deploy gagal |
| Serverless tanpa connection pooling | Koneksi PostgreSQL habis (`too many connections`) | Aplikasi error acak |
| Serverless tanpa URL direct | `prisma migrate deploy` gagal | Rilis tidak bisa memperbarui skema |
| Multi-instance tanpa rate limit platform | Batas percobaan login tidak konsisten | Proteksi brute-force melemah (throttle DB tetap ada) |
| Tanpa HTTPS | Cookie `Secure` ditolak browser | Login tidak berfungsi |
| Proxy yang menulis ulang `Host` | `assertSameOrigin()` menolak | Semua simpan/ubah data gagal 403 |
| Tanpa backup otomatis | Tidak ada titik pulih | Kehilangan data transaksi permanen |
| Database auto-pause (free tier) | Request pertama lambat/timeout | Kasir terganggu saat sepi |
| Region jauh (mis. Eropa/US) | Setiap halaman menunggu query `Session` | Aplikasi terasa lambat |
| Paket "gratis komersial" (mis. Hobby) | Melanggar ketentuan penyedia | Akun bisa ditangguhkan |
| Disk 5 GB dipakai untuk build berulang | `node_modules` ±874 MB + beberapa build | Deploy berikutnya gagal karena disk penuh |
| Menyetel `NODE_ENV=development` di produksi | Cookie tidak `Secure`, akun demo muncul di `/login` | Risiko keamanan serius |

---

## 12. Domain, HTTPS, dan konfigurasi jaringan

| Kebutuhan | Detail |
| --- | --- |
| Domain | Tidak wajib. Subdomain platform cukup. Jika memakai domain sendiri: arahkan A/CNAME sesuai instruksi penyedia dan set `APP_URL` final. |
| HTTPS | **Wajib.** Sertifikat harus valid (bukan self-signed) karena cookie `Secure` dan tautan invoice dibagikan ke pihak lain. |
| Redirect HTTP→HTTPS | Disarankan, agar tautan lama tetap berfungsi. |
| Port | Aplikasi mendengarkan `PORT` yang diberikan platform (default Next: 3000). Jangan hardcode. |
| Reverse proxy | Harus meneruskan `Host` asli dan menimpa `X-Forwarded-For`/`X-Real-IP`. |
| Firewall | Hanya 80/443 terbuka untuk publik; port Node internal tidak diekspos. |
| Egress | Diperbolehkan ke `graph.facebook.com` (jika WhatsApp aktif) dan registry npm (saat build). |
| WebSocket | Tidak diperlukan. |
| Timeout request | Minimal ±30 detik (estimasi) agar pembuatan PDF/Excel tidak terputus. |
| DNS/TTL | Tidak ada kebutuhan khusus; hindari perubahan DNS berulang setelah `APP_URL` dipakai di pesan WhatsApp. |

**Catatan tautan publik:** `/i/<token>` ditandatangani dengan `SESSION_SECRET` dan **tidak memiliki
kedaluwarsa**. Mengganti `SESSION_SECRET` akan mematikan semua tautan invoice lama (bukan sesi login,
karena sesi memakai token acak di DB).

---

## 13. Backup dan pemulihan data

### 13.1 Apa yang harus dibackup

| Objek | Wajib? | Catatan |
| --- | --- | --- |
| Database PostgreSQL | **Wajib** | Satu-satunya sumber data bisnis + pengaturan (`Setting`) |
| `SESSION_SECRET` | **Wajib (rahasia)** | Tanpa ini, tautan invoice lama tidak bisa diverifikasi setelah restore/rotasi |
| File aplikasi | Tidak | Dapat dibangun ulang dari repo |
| Log | Opsional | Untuk audit insiden |

### 13.2 Status backup di repo

`scripts/backup.ps1` melakukan `pg_dump -Fc`, retensi default 14 hari, verifikasi `pg_restore -l`,
dan log ke `backups/`. Namun skrip ini **khusus Windows** (PowerShell, mencari `pg_dump.exe`,
dijadwalkan lewat Task Scheduler) sehingga **tidak bisa dipakai apa adanya di hosting Linux**.

**Konsekuensi:** untuk produksi, gunakan **backup otomatis dari penyedia** atau jadwalkan
`pg_dump -Fc` versi Linux lewat cron (perubahan skrip = di luar cakupan laporan ini).

### 13.3 Rekomendasi kebijakan

| Parameter | Rekomendasi awal |
| --- | --- |
| Frekuensi | Harian (minimum), idealnya + PITR/WAL |
| Retensi | 14–30 hari |
| Lokasi | 2 lokasi (penyedia + off-site/objek storage) |
| Uji restore | Minimal sekali sebelum go-live, lalu berkala |
| Sebelum migrasi | Backup manual wajib |
| Setelah restore | **Hapus tabel `Session`** agar sesi lama tidak hidup kembali |

### 13.4 Prosedur restore (ringkas)

1. Buat database baru (jangan menimpa produksi saat verifikasi).
2. `pg_restore -d <db_uji> --no-owner <file.dump>`.
3. Jalankan `npx prisma migrate status` untuk memastikan skema sesuai.
4. Uji login + buka satu invoice + satu laporan.
5. Setelah yakin, arahkan `DATABASE_URL` produksi ke database hasil restore, lalu **revoke sesi**
   (`DELETE FROM "Session";`) dan minta pengguna login ulang.

---

## 14. Perintah build, deploy, dan verifikasi yang harus dipakai

| Tahap | Perintah | Catatan |
| --- | --- | --- |
| Install | `npm ci` | **Jangan** `--omit=dev` |
| Generate | `prisma generate` | Sudah termasuk di `npm run build` |
| Build | `npm run build` | Jangan diganti `next build` saja |
| Migrasi | `npx prisma migrate deploy` | Pre-deploy/release step; butuh koneksi direct |
| Start | `npm run start` | `PORT` dari platform |
| Seed | **Jangan** di produksi | Membuat akun demo dengan password publik |
| Smoke test | `GET /login` → 200; login; buka `/dashboard`; buat 1 pesanan uji; unduh 1 PDF; ekspor 1 laporan | Menutup jalur kritis |

**Verifikasi konfigurasi tanpa membocorkan secret:**

```powershell
# panjang SESSION_SECRET (jangan cetak nilainya)
(Get-Content .env | Select-String '^SESSION_SECRET=').Line.Length

# host & nama database saja
(Get-Content .env | Select-String '^DATABASE_URL=').Line -replace '://[^@]+@','://***@'
```

---

## 15. Keterbatasan hosting gratis (potensi)

> Bagian ini menjelaskan **pola umum** paket gratis, bukan ketentuan resmi penyedia tertentu.
> Kebijakan/kuota berubah kapan saja — periksa halaman resmi sebelum memutuskan.

| Keterbatasan umum | Pengaruh ke Buna Laundry | Tingkat risiko |
| --- | --- | --- |
| **Aplikasi tidur saat idle** (cold start) | Request pertama lambat beberapa detik — mengganggu pemakaian kasir | **Tinggi** |
| **Database auto-pause** | Koneksi Prisma gagal/timeout setelah idle | **Tinggi** |
| **Batas koneksi DB kecil** | Error `too many connections` saat beberapa user | Tinggi |
| **Disk ephemeral** | Tidak masalah (tidak ada upload), tetapi build ulang selalu dari nol | Rendah |
| **Kuota build menit/jam** | Deploy sering bisa terhenti | Sedang |
| **Batas durasi fungsi** (serverless) | Ekspor Excel setahun / PDF besar bisa terputus | Sedang–tinggi |
| **Tanpa backup / retensi pendek** | Tidak ada titik pulih | **Tinggi** |
| **Ketentuan non-komersial** | Aplikasi bisnis laundry bisa melanggar ToS | **Tinggi** |
| **Tanpa SLA** | Downtime tanpa jaminan | Sedang |
| **Bandwidth/egress terbatas** | Unduhan PDF/Excel mengurangi kuota | Rendah–sedang |
| **Log retensi pendek** | Sulit investigasi insiden | Sedang |
| **Tidak ada region Indonesia** | Latensi lebih tinggi | Sedang |

**Kesimpulan:** paket gratis layak untuk **uji coba/demo**, tetapi **tidak** untuk operasional harian
laundry yang dipakai kasir setiap hari.

---

## 16. Environment variables (nama saja — tanpa nilai)

| Variabel | Wajib? | Fungsi di kode | Catatan |
| --- | --- | --- | --- |
| `DATABASE_URL` | **Wajib** | Koneksi Prisma | PostgreSQL; gunakan TLS di produksi |
| `SESSION_SECRET` | **Wajib** | Menandatangani tautan invoice (`src/lib/signed-link.ts`) | Minimal 16 karakter (kode menolak < 16); `.env.example` menyarankan 32+ acak. Rotasi = tautan lama mati |
| `APP_URL` | **Wajib** | Basis URL tautan invoice publik | Harus URL publik final (`https://...`), tanpa slash di akhir |
| `WHATSAPP_PHONE_NUMBER_ID` | Opsional | WhatsApp Cloud API | Kosong = mode simulasi |
| `WHATSAPP_ACCESS_TOKEN` | Opsional | Bearer token WhatsApp | Rahasia; perhatikan masa berlaku |
| `WHATSAPP_SIMULATE` | Opsional | `"false"` untuk pengiriman nyata | **Tidak ada di `.env.example`** |
| `WHATSAPP_SENDER` | Opsional | Nomor pengirim untuk pencatatan | **Tidak ada di `.env.example`** |
| `NODE_ENV` | **Jangan diset manual** | Diatur Next.js (`production` saat build/start) | Jika salah, cookie tidak `Secure` & akun demo muncul |
| `PORT` | Disediakan platform | Port `next start` | Jangan hardcode |

**Tidak dibaca kode (boleh diabaikan/dihapus di hosting):** `WHATSAPP_API_VERSION`,
`WHATSAPP_TEMPLATE_LANGUAGE`, `WHATSAPP_BUSINESS_NUMBER`, `DEFAULT_TIMEZONE`, `DEFAULT_CURRENCY`.

**Pengaturan yang tersimpan di database (bukan env):** `business.timezone`, `business.currency`,
`whatsapp.simulate`, dan pengaturan bisnis lain di tabel `Setting` — diubah dari halaman `/settings`
dan **ikut terbawa saat backup/restore database**.

---

## 17. Checklist sebelum membeli paket

- [ ] Penyedia mendukung **Node.js** dan bisa mematok versi (20/22/24 LTS).
- [ ] Build command bisa diset `npm run build`; start command `npm run start`.
- [ ] Build **menginstal devDependencies** (bukan `--omit=dev`).
- [ ] Tersedia **PostgreSQL** (bukan hanya MySQL) dengan **URL direct** untuk migrasi.
- [ ] Tersedia **pre-deploy/release command** atau akses terminal untuk `prisma migrate deploy`.
- [ ] **HTTPS** otomatis dan domain kustom didukung.
- [ ] **Backup otomatis** tersedia (dan retensinya jelas).
- [ ] **RAM ≥ 2 GB** untuk produksi (≥ 1 GB hanya untuk uji).
- [ ] **Disk ≥ 10 GB** (20 GB lebih nyaman).
- [ ] **Region** Singapore/Jakarta tersedia.
- [ ] **Satu instance** bisa dipertahankan (tanpa autoscaling paksa).
- [ ] **Log** dapat diakses dan disimpan minimal 7 hari.
- [ ] Proxy penyedia **mempertahankan `Host`** dan menimpa `X-Forwarded-For`.
- [ ] Ketentuan paket **mengizinkan penggunaan komersial**.
- [ ] Ada cara **rollback** ke deployment sebelumnya.
- [ ] Harga perpanjangan & biaya pemakaian (egress/build) dipahami.

---

## 18. Pertanyaan yang belum dapat dijawab dari kode proyek

Pertanyaan berikut **tidak bisa** dipastikan dari repo; jawabannya menentukan ukuran paket akhir.

**Kapasitas & beban**

1. Berapa jumlah **order per hari** dan berapa **outlet** yang akan memakai sistem ini?
2. Berapa **jumlah pengguna aktif bersamaan** (kasir, operator, admin, partner)?
3. Berapa rentang tanggal **ekspor laporan terbesar** yang realistis (1 bulan/1 tahun)?
4. Berapa target waktu respons halaman yang dapat diterima saat jam sibuk?

**Data & kepatuhan**

5. Berapa lama **retensi** `AuditLog`, `NotificationLog`, dan `Session` yang diinginkan?
6. Apakah ada kewajiban **data residency** (data pelanggan harus di Indonesia)?
7. Apakah ada kebutuhan **audit/regulasi** (bukti transaksi, nomor invoice) yang mengatur retensi?
8. Siapa yang berhak memegang **akses database produksi** dan bagaimana rotasi kredensialnya?

**Operasional**

9. Berapa **RPO/RTO** yang dapat diterima bila database hilang?
10. Apakah perlu **staging** terpisah dan siapa yang mengelolanya?
11. Apakah ada **jam operasional** sehingga deploy hanya boleh di luar jam tersebut?
12. Siapa yang akan **memonitor** aplikasi dan menindaklanjuti error?

**Integrasi**

13. Apakah **WhatsApp** akan benar-benar diaktifkan di produksi (butuh token Meta valid & biaya)?
14. Apakah tautan invoice publik boleh **tanpa kedaluwarsa** (saat ini demikian), atau perlu dibatasi?
15. Apakah nanti akan ada **upload file** (bukti pembayaran, foto)? Jika ya, perlu object storage.
16. Apakah akan ada **integrasi pembayaran online / email**? Saat ini tidak ada.

**Hosting & biaya**

17. Berapa **anggaran bulanan** untuk hosting + database + domain?
18. Apakah **domain** sudah dimiliki dan siapa yang mengelola DNS-nya?
19. Apakah tim siap mengelola **VPS** (OS, TLS, backup, monitoring), atau lebih memilih terkelola?
20. Apakah repo akan di-**hosting di GitHub/GitLab** (saat ini `.git` belum ada)?

**Teknis yang belum diverifikasi**

21. Apakah `npm run build` berhasil **end-to-end** di lingkungan bersih (di sesi ini terhalang file
    lock Windows dari dev server yang sedang berjalan)?
22. Apakah ada **kerentanan dependency** yang perlu ditambal sebelum go-live (`npm audit` belum dijalankan)?
23. Apakah performa di Linux (musl vs glibc) sama dengan hasil uji di Windows?

---

## 19. Batasan laporan ini

1. **Tidak ada perubahan kode aplikasi**, skema Prisma, database, `.env`, `.env.example`, atau
   `deployment.md`. Satu-satunya file baru adalah `hosting-requirements.md` ini.
2. **Tidak ada layanan hosting yang dibeli atau dibuat**, dan tidak ada akun cloud yang didaftarkan.
3. Angka **RAM/CPU/disk/pertumbuhan data** adalah **estimasi** yang diturunkan dari arsitektur
   aplikasi dan pengukuran lokal — **bukan** persyaratan resmi vendor dan **bukan** hasil uji beban.
4. Angka **harga** tidak dicantumkan karena berubah menurut wilayah, kurs, dan waktu; periksa halaman
   resmi penyedia masing-masing.
5. Verifikasi yang **belum** dilakukan: `next build` end-to-end di lingkungan bersih, `npm audit`,
   dan pengujian runtime di Linux.
6. `deployment.md` tetap menjadi panduan langkah-demi-langkah; laporan ini fokus pada **persyaratan
   dan pemilihan paket**. Jika angkanya berbeda (mis. jumlah migrasi/test), laporan ini yang lebih baru.

---

*Selesai. Dokumen ini adalah laporan pemeriksaan; keputusan pembelian sepenuhnya ada di tangan Anda.*
