# Buna Laundry — Panduan Deployment (Localhost → Produksi)

Dokumen ini adalah panduan **langkah demi langkah** untuk menjalankan Buna Laundry di komputer
sendiri, menyiapkan database, menguji, lalu memublikasikannya ke internet.

Seluruh isi dokumen ini disusun berdasarkan **pemeriksaan langsung** terhadap folder proyek
Buna Laundry di workspace ini (bukan tutorial umum). Perintah, nama file, nama skrip, nama
variabel, dan nomor port yang ditulis di sini diambil dari file proyek yang benar-benar ada.

- **Tanggal dokumentasi:** 21 Oktober 2026
- **Versi aplikasi:** `buna-laundry@1.0.0`
- **Lokasi proyek yang diaudit:** `C:\Users\ThinkPad\OneDrive\Documents\ClineProject\BunaLaundry`
- **Sistem operasi acuan:** Windows (PowerShell). Catatan untuk macOS/Linux hanya ditambahkan
  bila langkahnya benar-benar berbeda.

> **Aturan penting sebelum mulai**
>
> 1. Dokumen ini **tidak** meminta Anda menghapus database, menjalankan reset, atau mengubah kode
>    aplikasi. Semua langkah bersifat menambah/menjalankan, bukan merusak.
> 2. File `.env` berisi rahasia. **Jangan** membuka isinya di layar saat merekam/berbagi, jangan
>    meng-commit, dan jangan menempelkan isinya ke dokumen ini.
> 3. Perintah `git commit`, `git push`, dan pembuatan layanan berbayar **tidak** dijalankan oleh
>    dokumentasi ini. Anda yang memutuskan dan menjalankannya.

---

## Daftar Isi

1. [Kondisi Proyek Saat Dokumentasi Dibuat](#kondisi-proyek-saat-dokumentasi-dibuat)
2. [Bagian 1: Identitas dan Kondisi Proyek](#bagian-1-identitas-dan-kondisi-proyek)
3. [Bagian 2: Persiapan Sebelum Deployment](#bagian-2-persiapan-sebelum-deployment)
4. [Bagian 3: Menjalankan Aplikasi di Localhost](#bagian-3-menjalankan-aplikasi-di-localhost)
5. [Bagian 4: Penjelasan Environment Variables](#bagian-4-penjelasan-environment-variables)
6. [Bagian 5: Menentukan Metode Hosting yang Cocok](#bagian-5-menentukan-metode-hosting-yang-cocok)
7. [Bagian 6: Tutorial Deployment Production Step by Step](#bagian-6-tutorial-deployment-production-step-by-step)
8. [Bagian 7: Domain dan HTTPS](#bagian-7-domain-dan-https)
9. [Bagian 8: Keamanan Production](#bagian-8-keamanan-production)
10. [Bagian 9: Fitur Eksternal dan Ketergantungan Khusus](#bagian-9-fitur-eksternal-dan-ketergantungan-khusus)
11. [Bagian 10: Pemecahan Masalah](#bagian-10-pemecahan-masalah)
12. [Bagian 11: Pembaruan Aplikasi Setelah Online](#bagian-11-pembaruan-aplikasi-setelah-online)
13. [Bagian 12: Backup, Restore, dan Pemulihan](#bagian-12-backup-restore-dan-pemulihan)
14. [Bagian 13: Perkiraan Biaya dan Pemilihan Paket](#bagian-13-perkiraan-biaya-dan-pemilihan-paket)
15. [Bagian 14: Checklist Final](#bagian-14-checklist-final)
16. [Bagian 15: Format, Konvensi, dan Tautan Resmi](#bagian-15-format-konvensi-dan-tautan-resmi)
17. [Bagian 16: Asumsi, Keterbatasan, dan Hal yang Belum Diverifikasi](#bagian-16-asumsi-keterbatasan-dan-hal-yang-belum-diverifikasi)

---

## Kondisi Proyek Saat Dokumentasi Dibuat

Pemeriksaan dilakukan pada 21 Oktober 2026 tanpa mengubah kode aplikasi. Yang **benar-benar
dijalankan** saat audit (bukan asumsi):

| Pemeriksaan             | Perintah                      | Hasil aktual                                                               |
| ----------------------- | ----------------------------- | -------------------------------------------------------------------------- |
| Type checking           | `npm run typecheck`           | Selesai tanpa error                                                        |
| Unit test               | `npm test`                    | `Test Files 12 passed (12)`, `Tests 195 passed (195)`                      |
| Build produksi          | `npm run build`               | Sukses; `.next/BUILD_ID` = `OjEWoa_0OcL1ZqoMFEKID`                         |
| Status cluster DB lokal | `npm run db:status`           | `PostgreSQL berjalan (data: C:\pgsql\data, port: 5433)` — PostgreSQL 17.11 |
| Status migrasi          | `npx prisma migrate status`   | `5 migrations found`, `Database schema is up to date!`                     |
| Status Git              | `git status`                  | `fatal: not a git repository` → folder **belum** menjadi repo Git          |
| Versi runtime lokal     | `node -v` / `npm -v`          | Node `v24.22.0`, npm `11.19.1`                                             |
| Lockfile                | `Test-Path package-lock.json` | Ada (`package-lock.json`)                                                  |

Catatan hasil build: dari `.next/prerender-manifest.json`, satu-satunya halaman yang diprerender
adalah `/_not-found`. Artinya seluruh halaman aplikasi dirender dinamis (server) — build **tidak**
merender halaman yang membaca database. Meski begitu, sediakan `DATABASE_URL` saat build agar
`prisma generate` (bagian dari `npm run build`) tidak mengeluh soal environment variable.

**Yang belum ada di proyek (jangan diasumsikan ada):**

- Tidak ada `Dockerfile`, `docker-compose.yml`, `vercel.json`, `Procfile`, `railway.json`,
  `.nvmrc`, atau folder `.github/` (CI/CD).
- Tidak ada folder `public/` dan tidak ada fitur upload file. Logo invoice diisi sebagai **URL**
  di halaman `/settings` (dirender dengan `<img>`, bukan `next/image`).
- Tidak ada scheduler/background job, tidak ada layanan email, tidak ada payment gateway online.
- Tidak ada konfigurasi hosting apa pun yang tersimpan di repo.
- Tidak ada `engines.node` di `package.json` (versi Node tidak dipatok).
- Tidak ada seed khusus produksi; `prisma/seed.ts` membuat **akun demo + pesanan demo**.

---

## Bagian 1: Identitas dan Kondisi Proyek

### 1.1 Nama dan tujuan aplikasi

**Buna Laundry** adalah aplikasi manajemen operasional laundry (bukan hanya landing page).
Berdasarkan modul yang benar-benar ada di `src/app/(app)/` (termasuk `src/app/(app)/portal/`), aplikasi ini
menangani:

- pesanan retail (per pelanggan) dan pesanan partner/korporat (B2B),
- layanan & treatment beserta harga katalog,
- pembayaran, refund, dan kuitansi,
- invoice/nota pesanan + tautan invoice publik bertanda tangan (`/i/[token]`),
- operasional partner: intake → dispatch → rekonsiliasi selisih,
- invoice rekap partner (terbit, bayar, VOID, PDF),
- pengeluaran, target omzet, laporan + ekspor Excel,
- pengguna & hak akses, audit log, pengaturan bisnis, notifikasi WhatsApp,
- portal partner (ringkasan, pesanan, invoice, laporan, profil).

Nilai uang disimpan sebagai **integer rupiah**, dan seluruh perhitungan harga dilakukan di server
(`src/lib/pricing.ts`), bukan di browser.

### 1.2 Tabel komponen aktual

| Komponen                     | Teknologi/konfigurasi aktual                                                                                                                                                                 | Status                                      | Catatan                                                                                                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Framework                    | Next.js `15.5.28` (App Router, Server Components, Route Handlers, Server Actions)                                                                                                            | Terverifikasi                               | `next.config.ts` hanya berisi `reactStrictMode`, `poweredByHeader: false`, `serverActions.bodySizeLimit: "2mb"`                                                                            |
| UI runtime                   | React `19.2.0`, React DOM `19.2.0`                                                                                                                                                           | Terverifikasi                               | —                                                                                                                                                                                          |
| Bahasa                       | TypeScript `5.9.3`, mode `strict` (`tsconfig.json`)                                                                                                                                          | Terverifikasi                               | `npm run typecheck` = `tsc --noEmit`                                                                                                                                                       |
| Styling                      | Tailwind CSS `3.4.19`, PostCSS `8.5.31`, autoprefixer `10.6.1`                                                                                                                               | Terverifikasi                               | `postcss.config.mjs`, `tailwind.config.ts`                                                                                                                                                 |
| Package manager              | npm `11.19.1` + `package-lock.json`                                                                                                                                                          | Terverifikasi                               | Tidak ada `pnpm-lock.yaml`/`yarn.lock`                                                                                                                                                     |
| Runtime Node.js              | Node `v24.22.0` di mesin ini; README menyebut **Node.js 20+**                                                                                                                                | Terverifikasi lokal                         | **Tidak ada** `engines.node` di `package.json`, jadi versi tidak dipatok                                                                                                                   |
| Database                     | PostgreSQL `17.11` (lokal: cluster portabel `C:\pgsql`, port **5433**, listen `127.0.0.1`)                                                                                                   | Terverifikasi                               | Database lokal: `buna_laundry`, schema `public`                                                                                                                                            |
| ORM                          | Prisma `6.19.3` (`prisma` + `@prisma/client`), generator `prisma-client-js`                                                                                                                  | Terverifikasi                               | `datasource db { provider = "postgresql"; url = env("DATABASE_URL") }` — **tidak ada `directUrl`**                                                                                         |
| Migrasi                      | 5 migrasi di `prisma/migrations/`                                                                                                                                                            | Terverifikasi                               | `20261020202928_init_postgres`, `20261021111903_login_throttle`, `20261021113926_payment_cascade_order`, `20261021130000_partner_query_indexes`, `20261021140000_partner_invoice_snapshot` |
| Autentikasi                  | Session cookie `buna_session` (`httpOnly`, `sameSite=lax`, `secure` hanya saat `NODE_ENV=production`), token acak 32 byte, **hash SHA-256** disimpan di tabel `Session`, masa berlaku 7 hari | Terverifikasi (`src/lib/auth.ts`)           | Tidak memakai library auth pihak ketiga                                                                                                                                                    |
| Password                     | `scrypt` (Node `crypto`), format `scrypt:<salt>:<digest>`                                                                                                                                    | Terverifikasi (`src/lib/password.ts`)       | Salt 16 byte, derived key 64 byte                                                                                                                                                          |
| Otorisasi                    | RBAC 5 role (`OWNER`, `ADMIN`, `CASHIER`, `OPERATOR`, `PARTNER`) × 30 permission di `src/lib/constants.ts`                                                                                   | Terverifikasi                               | Guard halaman: `requireUser` / `requireStaff` / `requirePermission`; guard API: `requireApiUser`                                                                                           |
| Rate limit login             | Tabel `LoginAttempt`, 5 gagal / 15 menit → kunci 15 menit per pasangan (email + IP), respons `429` + `Retry-After`                                                                           | Terverifikasi (`src/lib/login-throttle.ts`) | Butuh header `x-forwarded-for`/`x-real-ip` dari reverse proxy agar akurat                                                                                                                  |
| Rate limit umum              | `rateLimit()` in-memory (`Map` di `src/lib/api.ts`)                                                                                                                                          | Terverifikasi                               | Hanya per-instance proses; bukan pengganti rate limit di edge/WAF                                                                                                                          |
| Validasi                     | Zod `3.25.76` untuk semua payload API                                                                                                                                                        | Terverifikasi                               | `parseBody` menolak `Content-Type` selain `application/json` (415)                                                                                                                         |
| Proteksi CSRF                | `assertSameOrigin` membandingkan header `Origin` dengan `Host`                                                                                                                               | Terverifikasi                               | Dipakai pada mutasi API                                                                                                                                                                    |
| Invoice publik               | HMAC-SHA256 dari `SESSION_SECRET`, rute `/i/[token]`                                                                                                                                         | Terverifikasi (`src/lib/signed-link.ts`)    | Mengganti `SESSION_SECRET` membuat semua tautan lama tidak valid                                                                                                                           |
| PDF                          | `pdf-lib` `1.17.1` (font standar Helvetica/WinAnsi)                                                                                                                                          | Terverifikasi                               | Rute: `/api/invoices/[id]/pdf`, `/api/partner-invoices/[id]/pdf`, `/api/portal/invoices/[id]/pdf`                                                                                          |
| Excel                        | `exceljs` `4.4.0` pada `/api/reports/export`                                                                                                                                                 | Terverifikasi                               | Tombol hanya untuk izin `reports.export`                                                                                                                                                   |
| WhatsApp                     | WhatsApp Cloud API (`https://graph.facebook.com/v21.0/...`), **opsional**                                                                                                                    | Terverifikasi                               | Default **simulasi**; pesan tetap dicatat di `NotificationLog` dengan status `SIMULATED`                                                                                                   |
| Penyimpanan file             | **Tidak ada** (tidak ada folder `public/`, tidak ada upload)                                                                                                                                 | Terverifikasi                               | Logo invoice = URL eksternal di `/settings`                                                                                                                                                |
| Scheduler/background job     | **Tidak ada**                                                                                                                                                                                | Terverifikasi                               | Notifikasi dikirim sinkron saat aksi pengguna                                                                                                                                              |
| Email / payment gateway      | **Tidak ada**                                                                                                                                                                                | Terverifikasi                               | Pembayaran dicatat manual (tunai/transfer)                                                                                                                                                 |
| Test                         | Vitest `3.2.7`, 12 file, 195 tes, **tanpa** database                                                                                                                                         | Terverifikasi                               | `npm test`                                                                                                                                                                                 |
| Lint                         | Skrip `npm run lint` ada (`next lint`) tetapi **belum ada konfigurasi ESLint**                                                                                                               | Perlu diperhatikan                          | Perintah ini menggantung menunggu input; jangan dipakai di terminal non-interaktif                                                                                                         |
| Docker / CI / hosting config | **Tidak ada**                                                                                                                                                                                | Terverifikasi                               | Deployment harus disiapkan dari nol (lihat Bagian 5–6)                                                                                                                                     |
| Git                          | Folder **belum** repo Git                                                                                                                                                                    | Terverifikasi                               | `git status` → `not a git repository`                                                                                                                                                      |

### 1.3 Struktur direktori yang relevan untuk deployment

Hanya bagian yang berpengaruh pada deployment:

```
BunaLaundry/
├─ package.json                 # skrip dev/build/start/db:*/test
├─ package-lock.json            # lockfile npm (dipakai `npm ci`)
├─ next.config.ts               # konfigurasi Next.js (tanpa output: standalone)
├─ tsconfig.json                # alias "@/..." → "src/..."
├─ postcss.config.mjs           # Tailwind + autoprefixer
├─ tailwind.config.ts
├─ vitest.config.ts
├─ .env                         # RAHASIA — tidak boleh di-commit / dibagikan
├─ .env.example                 # daftar variabel (placeholder, aman dibaca)
├─ .gitignore                   # mengabaikan .env, .next, node_modules, backups/, *.dump
├─ README.md                    # ringkasan stack, setup cepat, aturan bisnis
├─ PROGRESS.md                  # catatan status & risiko antar sesi
├─ prisma/
│  ├─ schema.prisma             # model PostgreSQL (uang = Int rupiah)
│  ├─ migrations/               # 5 migrasi SQL (dipakai `prisma migrate deploy`)
│  └─ seed.ts                   # data awal + AKUN DEMO + pesanan demo
├─ scripts/
│  ├─ pg.ps1                    # start/stop/status cluster PostgreSQL LOKAL (C:\pgsql, port 5433)
│  └─ backup.ps1                # pg_dump -Fc + retensi 14 hari + verifikasi + log
└─ src/
   ├─ app/
   │  ├─ login/                 # halaman login (akun demo hanya tampil saat NODE_ENV != production)
   │  ├─ i/[token]/             # invoice publik bertanda tangan (tanpa login)
   │  ├─ (app)/                 # area login: dashboard, orders, customers, services, payments,
   │  │                         # invoices, partners, partner-ops, partner-invoices, expenses,
   │  │                         # reports, targets, whatsapp, users, settings, audit, portal
   │  └─ api/                   # 18 grup route handler JSON (auth, orders, invoices, dst.)
   ├─ components/               # UI, dokumen invoice, dokumen invoice partner
   └─ lib/                      # domain logic + auth + whatsapp + validasi + *.test.ts
```

Catatan: `scripts/pg.ps1` dan `scripts/backup.ps1` adalah **PowerShell khusus Windows** dan hanya
untuk database lokal. Server produksi memakai PostgreSQL milik penyedia hosting (lihat Bagian 6).

### 1.4 Status kesiapan deployment

| Area                     | Status                            | Dasar                                                                   |
| ------------------------ | --------------------------------- | ----------------------------------------------------------------------- |
| Build produksi           | **Siap**                          | `npm run build` sukses, `.next/BUILD_ID` terbentuk                      |
| Kualitas kode dasar      | **Siap**                          | `npm run typecheck` bersih, 195 tes lolos                               |
| Skema & migrasi database | **Siap**                          | 5 migrasi, `prisma migrate status` = up to date                         |
| Autentikasi & RBAC       | **Siap dengan catatan**           | Session + RBAC ada; lihat Bagian 8 (rate limit in-memory, header IP)    |
| Konfigurasi hosting      | **Belum dikonfigurasi**           | Tidak ada Dockerfile/vercel.json/CI di repo                             |
| Version control          | **Belum dikonfigurasi**           | Folder belum repo Git                                                   |
| Seed produksi            | **Belum dikonfigurasi**           | `seed.ts` selalu membuat akun demo + pesanan demo                       |
| Backup terjadwal         | **Belum dikonfigurasi**           | `db:backup` ada, tetapi belum dijadwalkan & belum diuji untuk DB remote |
| Monitoring / alert       | **Belum dikonfigurasi**           | Hanya log aplikasi & `console.error("[api]", ...)`                      |
| WhatsApp produksi        | **Opsional, belum dikonfigurasi** | Kredensial kosong → semua pesan `SIMULATED`                             |

**Kesimpulan jujur:** aplikasi layak dijalankan dan di-deploy, tetapi **belum bisa disebut
"siap produksi tanpa syarat"**. Yang wajib dibereskan sebelum dipakai bisnis nyata:
(1) ganti/hapus akun demo, (2) pasang backup terjadwal + uji restore, (3) isi `SESSION_SECRET`
acak yang kuat, (4) pastikan `APP_URL` memakai domain HTTPS, (5) pahami keterbatasan rate limit
in-memory dan header IP di belakang proxy.

---

## Bagian 2: Persiapan Sebelum Deployment

**Tujuan:** memastikan semua perangkat lunak dan akun yang dibutuhkan sudah siap, sehingga saat
menjalankan aplikasi Anda tidak berhenti karena hal mendasar (Node.js belum ada, Git belum ada,
database belum jalan, dan seterusnya).

### 2.1 Ringkasan prasyarat

| Perangkat/akun                    | Wajib?                                    | Cara cek                      | Target versi                                                    | Cara pasang (Windows)                                                          |
| --------------------------------- | ----------------------------------------- | ----------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| VS Code                           | Wajib                                     | Buka aplikasi                 | versi terbaru                                                   | <https://code.visualstudio.com/download>                                       |
| Node.js + npm                     | Wajib                                     | `node -v` dan `npm -v`        | Node **20+** (README); mesin ini Node `v24.22.0`, npm `11.19.1` | `winget install OpenJS.NodeJS.LTS`                                             |
| Git                               | Wajib untuk metode utama (Railway/GitHub) | `git --version`               | terbaru                                                         | `winget install Git.Git`                                                       |
| PostgreSQL 17 lokal               | Wajib untuk development                   | `npm run db:status`           | 17.x (mesin ini 17.11)                                          | sudah ada di `C:\pgsql`; jika belum: `winget install PostgreSQL.PostgreSQL.17` |
| Browser modern                    | Wajib                                     | —                             | Chrome/Edge/Firefox terbaru                                     | —                                                                              |
| Akun GitHub                       | Wajib untuk metode utama                  | login di github.com           | —                                                               | daftar gratis                                                                  |
| Akun Railway                      | Wajib untuk metode utama                  | login di railway.app          | —                                                               | daftar (ada trial)                                                             |
| Domain sendiri                    | Opsional                                  | —                             | —                                                               | beli di registrar (lihat Bagian 7)                                             |
| WhatsApp Cloud API                | Opsional                                  | lihat `/whatsapp` di aplikasi | Graph API `v21.0` (hardcoded)                                   | lihat Bagian 9                                                                 |
| Akun Neon (alternatif hosting DB) | Opsional                                  | —                             | —                                                               | daftar gratis (lihat Bagian 5)                                                 |

### 2.2 VS Code dan terminal

- **Tujuan:** menyiapkan editor + terminal yang dipakai untuk semua perintah.
- **Lokasi:** folder proyek `C:\Users\ThinkPad\OneDrive\Documents\ClineProject\BunaLaundry`.
- **Langkah:**
  1. Buka VS Code.
  2. `File → Open Folder…` lalu pilih folder **BunaLaundry** (bukan folder induk `ClineProject`,
     dan bukan `src`).
  3. Buka terminal terintegrasi: menu `Terminal → New Terminal` atau tekan `` Ctrl+` ``.
  4. Pastikan terminal memakai **PowerShell** (terlihat prompt `PS C:\...>`). Jika belum,
     klik panah di kanan atas panel terminal → `Select Default Profile` → `Windows PowerShell`.
- **Verifikasi:** jalankan perintah berikut; harus muncul nama folder proyek.

  ```powershell
  Get-Location
  Test-Path package.json
  ```

  Hasil yang diharapkan: path berakhiran `\BunaLaundry` dan `True`.

- **Jika gagal:** jika `Test-Path package.json` menghasilkan `False`, Anda membuka folder yang
  salah. Tutup folder (`File → Close Folder`) lalu buka ulang folder `BunaLaundry`.
- **Peringatan:** proyek ini berada di dalam **OneDrive**. Sinkronisasi OneDrive kadang mengunci
  file `.next` saat build dan menyebabkan error `EINVAL: readlink ...`. Solusinya (aman): hentikan
  build, hapus folder `.next`, lalu build ulang. Jangan menjalankan dua build bersamaan.

### 2.3 Node.js dan npm

- **Tujuan:** memastikan runtime JavaScript tersedia dan versinya memadai.
- **Prasyarat:** hak administrator (untuk instalasi).
- **Langkah (jika belum terpasang):**

  ```powershell
  winget install OpenJS.NodeJS.LTS
  ```

  Tutup dan buka kembali terminal setelah instalasi agar `PATH` diperbarui.

- **Verifikasi:**

  ```powershell
  node -v
  npm -v
  ```

  Hasil yang diharapkan: `node -v` menampilkan `v20.x`, `v22.x`, atau `v24.x`; `npm -v` menampilkan
  `10.x`/`11.x`. (Di mesin ini: `v24.22.0` dan `11.19.1`.)

- **Jika gagal:** `node : The term 'node' is not recognized` → Node belum terpasang atau `PATH`
  belum diperbarui; restart terminal/Windows lalu ulangi.
- **Catatan versi:** `package.json` **tidak** memuat `engines.node`, jadi npm tidak akan menolak
  versi lain. Jangan memakai Node 18 ke bawah — README mensyaratkan Node 20+.
- **macOS/Linux:** gunakan NodeSource/nvm, lalu verifikasi dengan perintah yang sama.

### 2.4 Git

- **Tujuan:** menyiapkan version control, karena metode deployment utama (Railway dari GitHub)
  membutuhkannya. Saat ini folder **belum** repo Git.
- **Langkah:**

  ```powershell
  winget install Git.Git
  ```

  Tutup lalu buka terminal, kemudian:

  ```powershell
  git --version
  git config --global user.name "Nama Anda"
  git config --global user.email "email@anda.com"
  ```

- **Verifikasi:** `git --version` menampilkan `git version 2.x`.
- **Peringatan:** jangan menjalankan `git init`, `git add`, `git commit`, atau `git push` sebelum
  Anda membaca Bagian 6A dan menyetujuinya. Dokumentasi ini **tidak** melakukan operasi Git apa pun.

### 2.5 PostgreSQL lokal

- **Tujuan:** memastikan database development bisa diakses aplikasi.
- **Kondisi aktual:** proyek ini memakai **cluster portabel** di `C:\pgsql` (bukan Windows
  Service), data di `C:\pgsql\data`, log di `C:\pgsql\logs\server.log`, port **5433**, hanya
  listen di `127.0.0.1`. Cluster ini **sedang berjalan** saat audit dilakukan.
- **Cara cek:**

  ```powershell
  npm run db:status
  ```

  Hasil yang diharapkan: `PostgreSQL berjalan (data: C:\pgsql\data, port: 5433).` diikuti versi
  `PostgreSQL 17.11 ...`.

- **Jika belum berjalan:**

  ```powershell
  npm run db:start
  ```

  > **Quirk yang sudah diketahui:** `npm run db:start` kadang "menggantung" tanpa output karena
  > `pg_ctl -w start` menahan stdout. Jangan diulang-ulang. Cek dengan `npm run db:status` atau
  > `Get-NetTCPConnection -LocalPort 5433 -State Listen`. Kalau sudah listen, lanjut saja.

- **Jika PostgreSQL belum terpasang sama sekali:**

  ```powershell
  winget install PostgreSQL.PostgreSQL.17
  ```

  Instalasi resmi membuat **Windows Service** di port **5432** dengan password untuk user
  `postgres`. Dalam kondisi itu **jangan** memakai `npm run db:start` (skrip itu khusus cluster
  portabel `C:\pgsql`). Sesuaikan `DATABASE_URL` di `.env` ke port 5432, misalnya:

  ```env
  DATABASE_URL="postgresql://postgres:<PASSWORD_ANDA>@127.0.0.1:5432/buna_laundry?schema=public"
  ```

  lalu buat database-nya (lihat 3.6).

- **Verifikasi koneksi ke database:** setelah `.env` benar,

  ```powershell
  npx prisma migrate status
  ```

  Hasil yang diharapkan: menyebut `Datasource "db": PostgreSQL database "buna_laundry"` dan
  `Database schema is up to date!` (untuk database yang sudah dimigrasikan).

- **Jika gagal:** `P1001: Can't reach database server` → cluster/service belum jalan atau port di
  `DATABASE_URL` salah. **Jangan** mengubah skema/menghapus database untuk mengatasinya.
- **Peringatan:** data lokal ada di `C:\pgsql\data`. Jangan pernah menghapus folder itu; bukan
  bagian dari repo dan tidak ikut ter-backup oleh OneDrive.
- **macOS/Linux:** `scripts/pg.ps1` tidak bisa dipakai (PowerShell). Gunakan PostgreSQL dari
  package manager (`brew install postgresql@17` / `apt install postgresql-17`) dan sesuaikan
  `DATABASE_URL`. Skrip `db:start`, `db:stop`, `db:status`, dan `db:backup` **hanya untuk Windows**.

### 2.6 Browser untuk pengujian

- **Tujuan:** memeriksa tampilan, cookie sesi, dan error di console.
- **Langkah:** gunakan Chrome/Edge terbaru, buka DevTools (`F12`) → tab **Console** dan **Network**.
- **Verifikasi:** tidak ada error merah saat halaman dimuat. Jika ada `401`/`500`, catat URL dan
  pesannya untuk Bagian 10.

### 2.7 Akun GitHub (untuk metode utama)

- **Tujuan:** tempat menyimpan kode yang akan ditarik oleh Railway.
- **Langkah:** daftar di <https://github.com/signup>, verifikasi email, lalu buat repository
  **private** baru (mis. `buna-laundry`). Jangan mengaktifkan "Add a README" agar tidak bentrok
  saat push pertama.
- **Peringatan:** jangan pernah menaruh `.env` di repository. `.gitignore` proyek sudah
  mengabaikan `.env`, `.env.local`, `.env*.local`, `node_modules`, `.next`, `backups/`, dan
  `*.dump`. Periksa sekali lagi sebelum push (Bagian 6A).

### 2.8 Akun Railway (hosting aplikasi + database)

- **Tujuan:** tempat aplikasi Next.js dan PostgreSQL produksi berjalan.
- **Langkah:** daftar di <https://railway.com> (disarankan login dengan GitHub agar repository
  mudah dihubungkan). Railway umumnya memberi kredit trial; setelah itu biaya mengikuti paket
  (lihat Bagian 13).
- **Verifikasi:** Anda bisa membuat **Project** baru di dashboard Railway.

### 2.9 Domain (opsional)

- **Tujuan:** alamat permanen seperti `laundry.bisnisanda.id`.
- **Kapan dibutuhkan:** saat aplikasi sudah stabil. Tanpa domain, aplikasi tetap bisa diuji
  memakai domain bawaan Railway (`*.up.railway.app`) dengan HTTPS.
- **Langkah:** lihat Bagian 7. Jangan mengubah DNS sebelum aplikasi berhasil online.

### 2.10 Akses WhatsApp Cloud API (opsional)

- **Tujuan:** mengirim notifikasi WhatsApp sungguhan. Tanpa konfigurasi ini aplikasi tetap
  berjalan penuh, hanya saja pesan dicatat sebagai `SIMULATED`.
- **Prasyarat:** akun Meta for Developers + WhatsApp Business Account + nomor terverifikasi.
- **Langkah:** lihat Bagian 9. Jangan isi kredensial ke `.env` sebelum Anda yakin nomornya benar.

### 2.11 Menyiapkan file environment lokal

- **Tujuan:** memberi aplikasi koneksi database dan kunci sesi.
- **Lokasi:** `.env` di root proyek (sudah ada di mesin ini dan **jangan** dibagikan).
- **Langkah jika `.env` belum ada:**

  ```powershell
  Copy-Item .env.example .env
  ```

  Lalu isi minimal tiga nilai berikut di `.env` (buka dengan VS Code, **jangan** tempel isinya ke
  chat/dokumen):

  ```env
  DATABASE_URL="postgresql://postgres:<PASSWORD_DB_ANDA>@127.0.0.1:5433/buna_laundry?schema=public"
  SESSION_SECRET="<32+ KARAKTER ACAK>"
  APP_URL="http://localhost:3000"
  ```

  Membuat `SESSION_SECRET` acak (jalankan, lalu salin hasilnya ke `.env`):

  ```powershell
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```

- **Verifikasi tanpa mencetak rahasia:**

  ```powershell
  $db = (Get-Content .env | Where-Object { $_ -match '^DATABASE_URL=' })
  $ss = (Get-Content .env | Where-Object { $_ -match '^SESSION_SECRET=' })
  "DATABASE_URL terisi : " + [bool]$db
  "SESSION_SECRET ada  : " + [bool]$ss
  "panjang secret      : " + (($ss -split '=',2)[1].Trim('"').Length)
  ```

  Hasil yang diharapkan: dua baris `True` dan panjang secret **≥ 32**.

- **Jika gagal:** pesan `SESSION_SECRET belum dikonfigurasi (minimal 16 karakter).` berasal dari
  `src/lib/signed-link.ts` — artinya secret kosong/terlalu pendek; isi lalu restart server.
- **Peringatan:**
  - `.env` **tidak** boleh di-commit, diunggah, atau ditempel ke dokumen/chat.
  - `NODE_ENV="development"` di `.env` hanya untuk lokal. **Jangan** menyalin nilai itu ke
    environment hosting (lihat 4.2).
  - `.env.example` **bukan** konfigurasi valid: nilainya placeholder (`CHANGE_ME`, `""`).

### 2.12 Backup data penting sebelum mulai

- **Tujuan:** punya titik pulih sebelum migrasi/perubahan.
- **Langkah (database lokal):**

  ```powershell
  npm run db:backup
  ```

  Hasil: file `backups\buna-YYYYMMDD-HHmmss.dump` + `backups\backup.log`, dan verifikasi
  `pg_restore -l`.

- **Peringatan:** folder `backups/` diabaikan Git, tetapi berada di OneDrive. Untuk data nyata,
  salin dump ke lokasi lain (drive eksternal/NAS). Belum ada backup terjadwal otomatis —
  lihat Bagian 12.

---

## Bagian 3: Menjalankan Aplikasi di Localhost

**Tujuan bagian ini:** dari folder proyek yang baru dibuka → aplikasi berjalan di
`http://localhost:3000` → Anda bisa login dan menguji fitur utama.

> Semua perintah dijalankan di **root proyek** (`...\BunaLaundry`), di terminal PowerShell VS Code.

### 3.1 Membuka folder proyek yang benar

- **Lokasi:** `C:\Users\ThinkPad\OneDrive\Documents\ClineProject\BunaLaundry`
- **Langkah:**
  1. VS Code → `File → Open Folder…` → pilih folder `BunaLaundry`.
  2. `Terminal → New Terminal`.
- **Perintah:**

  ```powershell
  Get-Location
  Get-ChildItem -Name
  ```

- **Hasil yang diharapkan:** daftar berisi `package.json`, `prisma`, `src`, `scripts`,
  `next.config.ts`, `.env`, `.env.example`, `README.md`, `PROGRESS.md`.
- **Jika gagal:** jika `src` atau `prisma` tidak terlihat, folder yang dibuka salah.

### 3.2 Memeriksa file konfigurasi penting

- **Tujuan:** memastikan konfigurasi yang dipakai memang konfigurasi proyek ini.
- **Langkah:** buka file berikut di VS Code dan periksa isinya (jangan diubah kecuali Anda paham):
  1. `package.json` → bagian `scripts` (harus ada `dev`, `build`, `start`, `db:deploy`, `db:seed`).
  2. `next.config.ts` → `reactStrictMode`, `poweredByHeader: false`, `serverActions.bodySizeLimit`.
  3. `prisma/schema.prisma` → `datasource db { provider = "postgresql"; url = env("DATABASE_URL") }`.
  4. `.env.example` → daftar variabel yang didokumentasikan proyek.
  5. `.gitignore` → pastikan `.env` dan `node_modules` diabaikan.
- **Perintah verifikasi cepat (tanpa membuka isi rahasia):**

  ```powershell
  Select-String -Path package.json -Pattern '"(dev|build|start|db:deploy|db:seed)"'
  Test-Path .env
  Test-Path prisma\schema.prisma
  ```

- **Hasil yang diharapkan:** lima baris skrip muncul, lalu `True`, `True`.

### 3.3 Memasang dependency sesuai lockfile

- **Tujuan:** memastikan `node_modules` persis mengikuti `package-lock.json`.
- **Prasyarat:** Node.js & npm terpasang (Bagian 2.3), koneksi internet.
- **Perintah:**

  ```powershell
  npm ci
  ```

  > **Dampak:** `npm ci` **menghapus** folder `node_modules` lalu memasang ulang dari lockfile.
  > Ini tidak menyentuh kode, `.env`, atau database, tetapi butuh waktu dan kuota.
  > Alternatif yang tidak menghapus apa pun: `npm install` (bisa memperbarui lockfile).

  Jika `node_modules` sudah ada dan Anda tidak ingin memasang ulang, cukup cek:

  ```powershell
  npm ls --depth=0
  ```

- **Hasil yang diharapkan:** tidak ada baris `UNMET DEPENDENCY`; muncul daftar paket antara lain
  `next@15.5.28`, `@prisma/client@6.19.3`, `prisma@6.19.3`, `react@19.2.0`, `zod@3.25.76`.
  (Di mesin ini `npm ls --depth=0` sudah dijalankan dan hasilnya sesuai.)
- **Jika gagal:**
  - `npm ERR! code ERESOLVE` → jangan pakai `--force`; hapus `node_modules` + `package-lock.json`
    hanya jika Anda yakin lockfile rusak (dan siap meninjau perubahannya).
  - `EACCES`/`EPERM` → OneDrive/antivirus mengunci file; jeda sinkronisasi lalu ulangi.
  - `ETIMEDOUT` → periksa proxy/koneksi.
- **Verifikasi lanjutan:** `npx prisma -v` menampilkan Prisma CLI `6.19.3`.

### 3.4 Menyiapkan environment lokal

- **Tujuan:** aplikasi bisa membaca `DATABASE_URL`, `SESSION_SECRET`, dan `APP_URL`.
- **Lokasi:** `.env` (root proyek).
- **Langkah:** lihat Bagian 2.11. Untuk lokal, nilai yang dipakai proyek ini adalah:

  ```env
  DATABASE_URL="postgresql://postgres:<PASSWORD_DB_ANDA>@127.0.0.1:5433/buna_laundry?schema=public"
  APP_URL="http://localhost:3000"
  SESSION_SECRET="<32+ KARAKTER ACAK>"
  ```

- **Hasil yang diharapkan:** `Test-Path .env` → `True`; panjang `SESSION_SECRET` ≥ 32.
- **Peringatan:** jangan mengubah `DATABASE_URL` ke database produksi saat bekerja di lokal.
  Salah arah = aplikasi lokal Anda menulis ke data bisnis nyata.

### 3.5 Menyiapkan database lokal

- **Perintah:**

  ```powershell
  npm run db:start
  npm run db:status
  ```

- **Hasil yang diharapkan:** `PostgreSQL berjalan (data: C:\pgsql\data, port: 5433).`
- **Jika gagal:** lihat 2.5 dan Bagian 10 baris "Koneksi database ditolak".
- **Peringatan:** `npm run db:stop` hanya mematikan server; data tetap di `C:\pgsql\data`.
  Jangan pernah menghapus folder data untuk "membersihkan" masalah.

### 3.6 Membuat database dan user database (hanya bila belum ada)

- **Tujuan:** menyediakan database `buna_laundry` pada cluster lokal.
- **Kondisi aktual:** database `buna_laundry` **sudah ada** dan sudah dimigrasikan
  (`npx prisma migrate status` → up to date). Langkah ini hanya untuk instalasi baru.
- **Langkah (Windows, cluster portabel):**

  ```powershell
  # cek daftar database
  & "C:\pgsql\bin\psql.exe" -h 127.0.0.1 -p 5433 -U postgres -l

  # buat database baru (akan diminta password user postgres)
  & "C:\pgsql\bin\createdb.exe" -h 127.0.0.1 -p 5433 -U postgres buna_laundry
  ```

- **Hasil yang diharapkan:** `buna_laundry` muncul di daftar database.
- **Jika gagal:** `database "buna_laundry" already exists` → aman, lanjut ke 3.7.
  `password authentication failed` → periksa password di `DATABASE_URL`.
- **Peringatan:** jangan membuat user/database baru dengan menimpa yang sudah ada, dan jangan
  menjalankan `DROP DATABASE`. Untuk produksi, database dibuat di penyedia hosting (Bagian 6B).

### 3.7 Menjalankan migrasi database

- **Tujuan:** membuat semua tabel sesuai `prisma/schema.prisma`.
- **Lokasi:** root proyek (Prisma otomatis membaca `.env`).
- **Perintah yang benar untuk proyek ini:**

  ```powershell
  npm run db:deploy
  ```

  `db:deploy` = `prisma migrate deploy` → **menerapkan migrasi yang sudah ada** tanpa membuat
  migrasi baru dan tanpa menghapus data. Perintah ini sama untuk lokal dan produksi.

- **Hasil yang diharapkan:** `5 migrations found` dan pesan bahwa migrasi diterapkan /
  `No pending migrations to apply.`
- **Verifikasi:**

  ```powershell
  npx prisma migrate status
  ```

  Harus berakhir dengan `Database schema is up to date!`.

- **Bedakan empat perintah yang mirip (jangan tertukar):**

  | Perintah             | Skrip                          | Fungsi                                                                  | Aman untuk data?                                                          |
  | -------------------- | ------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------- |
  | `npm run db:deploy`  | `prisma migrate deploy`        | Terapkan migrasi yang sudah ada                                         | **Ya** (tidak menghapus data)                                             |
  | `npm run db:migrate` | `prisma migrate dev`           | **Membuat** migrasi baru dari perubahan `schema.prisma` + menerapkannya | Bisa meminta reset bila riwayat migrasi tidak konsisten — **hati-hati**   |
  | `npm run db:reset`   | `prisma migrate reset --force` | **MENGHAPUS seluruh database** lalu migrasi + seed ulang                | **TIDAK** — jangan dipakai kecuali Anda memang ingin menghapus semua data |
  | `npm run db:push`    | `prisma db push`               | Menyamakan skema tanpa file migrasi                                     | **Tidak untuk produksi** (tidak ada riwayat migrasi)                      |

- **Jika gagal:**
  - `P1001` → database belum jalan (Bagian 2.5).
  - `P3009` / `migrate found failed migrations` → **jangan** langsung `db:reset`. Baca pesannya,
    cek `prisma/migrations/`, dan selesaikan migrasi yang gagal setelah backup.
  - `P3018` (gagal menerapkan migrasi) → biasanya karena database bukan kosong atau ada objek
    dengan nama sama; periksa pesan detail sebelum mengambil tindakan.
- **Peringatan:** perintah ini idempoten (migrasi yang sudah tercatat tidak dijalankan lagi),
  tetapi **pastikan `DATABASE_URL` menunjuk database yang benar** — terutama saat Anda juga
  memegang URL produksi.

### 3.8 Menjalankan seed (hanya bila memang diperlukan)

- **Tujuan:** mengisi data awal: pengaturan bisnis, kategori item, layanan, treatment, 2 partner,
  beberapa pelanggan, 5 akun demo, dan 3 pesanan demo.
- **Perintah:**

  ```powershell
  npm run db:seed
  ```

- **Sifat skrip (dibaca dari `prisma/seed.ts`):**
  - master data memakai `upsert` (email/kode/nama) → **tidak** menduplikasi baris;
  - `update` user **tidak** menimpa `passwordHash`, jadi password yang sudah diubah tidak kembali;
  - **pesanan demo hanya dibuat bila tabel `Order` kosong**.
- **Hasil yang diharapkan:** output berisi ringkasan jumlah layanan/partner/pelanggan/pesanan demo
  dan daftar akun demo, ditutup peringatan "Ganti password demo sebelum dipakai di produksi".
- **Peringatan penting:**
  - Seed membuat akun dengan password demo yang **sama untuk semua role** (`Buna12345!`).
    **Jangan** menjalankan seed di database produksi yang akan dipakai bisnis nyata.
  - Jika tabel `Order` masih kosong di produksi, seed akan membuat **3 pesanan demo**.
  - Saat ini **belum ada** seed khusus produksi → status: **BELUM DIKONFIGURASI**.
    Membuatnya memerlukan perubahan kode (di luar cakupan dokumen ini, butuh persetujuan Anda).
- **Jika gagal:** `P1001` → database belum siap; `Unique constraint failed` → jalankan ulang
  (upsert seharusnya mencegahnya, tetapi data manual bisa memicu).

### 3.9 Menjalankan aplikasi dalam mode development

- **Perintah:**

  ```powershell
  npm run dev
  ```

- **Hasil yang diharapkan:**

  ```
  ▲ Next.js 15.5.28
  - Local:        http://localhost:3000
  ✓ Ready in ...ms
  ```

  Proses ini **berjalan terus** (tidak kembali ke prompt). Biarkan terminal itu terbuka.

- **Jika gagal:**
  - `Port 3000 is in use` → lihat 3.10.
  - `@prisma/client did not initialize yet` → jalankan `npm run db:generate` lalu ulangi.
  - Halaman error berisi `P1001` → database belum jalan.
- **Peringatan:** jangan menjalankan `npm run dev` dan `npm run start` bersamaan di port yang sama.

### 3.10 Menemukan URL dan port lokal

- **URL default:** <http://localhost:3000> (skrip `dev`/`start` tidak memaksa port).
- **Jika port 3000 dipakai proses lain:** `next dev` otomatis pindah ke **3001** dan menampilkan
  `- Local: http://localhost:3001`. Baca baris `Local:` di terminal — itulah URL yang benar.
- **Cek siapa yang memakai port 3000:**

  ```powershell
  Get-NetTCPConnection -LocalPort 3000 -State Listen | Select-Object OwningProcess
  Get-Process -Id <OwningProcess>
  ```

- **Menjalankan di port lain (opsional):**

  ```powershell
  npm run dev -- -p 3010
  ```

  Jika port diubah, sesuaikan juga `APP_URL` di `.env` agar tautan invoice publik benar.

### 3.11 Membuka aplikasi di browser dan login

- **Langkah:**
  1. Buka <http://localhost:3000> → otomatis dialihkan ke `/login` (belum punya sesi).
  2. Login memakai akun demo (password semua akun demo: `Buna12345!`):

     | Role     | Email                     |
     | -------- | ------------------------- |
     | Owner    | `owner@bunalaundry.id`    |
     | Admin    | `admin@bunalaundry.id`    |
     | Kasir    | `kasir@bunalaundry.id`    |
     | Operator | `operator@bunalaundry.id` |
     | Partner  | `partner@mitrasenja.id`   |

  3. Setelah login, Anda diarahkan ke `/dashboard` (staf) atau `/portal` (partner).

- **Catatan penting:** daftar akun demo di halaman login **hanya tampil saat `NODE_ENV` bukan
  `production`** (`src/app/login/page.tsx`). Di server produksi daftar ini otomatis kosong.
- **Verifikasi:** buka DevTools → `Application → Cookies` → ada cookie `buna_session` dengan tanda
  `HttpOnly`. Di `http://localhost` (mode dev) cookie **tidak** ber-flag `Secure`.
- **Jika gagal:**
  - `Email atau password salah` → pastikan seed sudah dijalankan.
  - `429` + pesan batas percobaan → throttle login aktif: 5 kegagalan per (email + IP) mengunci
    15 menit. Tunggu, atau (hanya di database lokal) hapus baris `LoginAttempt` terkait lewat
    `npm run db:studio`.
  - Login "berhasil" tetapi kembali ke `/login` → biasanya cookie tidak tersimpan
    (mode produksi di `http://localhost`), lihat 3.13.

### 3.12 Menguji fitur utama di localhost

**Tujuan:** memastikan fitur yang benar-benar diimplementasikan berjalan, bukan hanya halaman
login. Lakukan di **database lokal** dengan data uji yang aman.

| Halaman                     | Yang diuji                                                               | Hasil yang diharapkan                                                                        |
| --------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `/login`                    | login 5 role, logout                                                     | Diarahkan ke `/dashboard` (staf) / `/portal` (partner); logout menghapus cookie              |
| `/dashboard`                | KPI & ringkasan                                                          | Angka tampil, tidak ada error di console                                                     |
| `/orders` → `/orders/new`   | buat pesanan retail (pilih layanan, qty, diskon)                         | Pesanan tersimpan, nomor `BL-ORD-...`, total dihitung server                                 |
| `/orders/[id]`              | ubah status (mis. `WASHING` → `READY`), batalkan, hapus permanen (Owner) | Status hanya berpindah sesuai aturan; hapus hanya untuk `CANCELLED` tanpa pembayaran/invoice |
| `/customers`                | tambah/ubah pelanggan                                                    | Data tersimpan & muncul di pencarian                                                         |
| `/services`                 | layanan & treatment, harga per kg/pcs                                    | Perubahan harga berlaku untuk pesanan baru                                                   |
| `/payments`                 | catat pembayaran, refund                                                 | Status bayar pesanan berubah; kuitansi muncul                                                |
| `/invoices`                 | terbitkan invoice, cetak, **Unduh PDF**, salin tautan publik             | PDF terunduh (`application/pdf`), tautan `/i/<token>` terbuka **tanpa login**                |
| `/partners`                 | data partner (PIC, termin, limit kredit)                                 | Tersimpan; dipakai di pesanan partner                                                        |
| `/partner-ops`              | intake → dispatch → rekonsiliasi                                         | Sisa item berkurang sesuai dispatch; over-dispatch ditolak (409)                             |
| `/partner-invoices`         | terbitkan invoice rekap, catat pembayaran, VOID, PDF                     | Total benar; VOID hanya untuk invoice tanpa pembayaran                                       |
| `/expenses`                 | tambah pengeluaran + rekap                                               | Muncul di rekap kategori/bulan                                                               |
| `/targets`                  | target harian/bulanan/tahunan                                            | Realisasi terhitung dari pembayaran                                                          |
| `/reports`                  | KPI + **Ekspor Excel**                                                   | File `.xlsx` terunduh; muncul entri `REPORT_EXPORT` di `/audit`                              |
| `/whatsapp`                 | status provider, uji kirim, riwayat                                      | Tanpa kredensial → status `SIMULATED`, bukan `SENT`                                          |
| `/users`                    | tambah staf, reset password, nonaktifkan                                 | Password lama tidak berlaku; user nonaktif tidak bisa login                                  |
| `/settings`                 | identitas bisnis, prefix dokumen, pajak, template WhatsApp               | Perubahan langsung dipakai halaman lain                                                      |
| `/audit`                    | jejak aktivitas                                                          | Setiap aksi penting tercatat                                                                 |
| `/portal/*` (login partner) | ringkasan, pesanan, invoice + PDF, laporan, profil                       | Hanya data partner sendiri; tidak bisa membuka data partner lain                             |

**Uji hak akses (RBAC) yang cepat:**

1. Login sebagai **Kasir** → `/users` dan `/settings` seharusnya tidak bisa diakses (diarahkan ke
   `/dashboard?denied=...`), menu terkait tidak tampil.
2. Login sebagai **Operator** → `/partner-ops` boleh, `/partner-invoices` ditolak.
3. Login sebagai **Partner** → membuka `/dashboard` dialihkan ke `/portal`.
4. Tanpa login, buka `/api/orders` lewat browser → harus `401`.

**Peringatan:** jangan menguji fitur "hapus permanen" atau VOID pada data yang Anda butuhkan.
Gunakan pesanan uji kecil, dan **jangan** memakai `npm run db:reset` untuk "mengulang" pengujian.

### 3.13 Menguji mode produksi di komputer sendiri (opsional, ada jebakan)

- **Perintah:**

  ```powershell
  npm run build
  npm run start
  ```

- **Hasil yang diharapkan:** `✓ Compiled successfully`, lalu server berjalan di
  <http://localhost:3000>.
- **Jebakan yang sudah terdokumentasi di `PROGRESS.md`:** pada mode produksi, cookie sesi diberi
  flag **`Secure`** (`src/lib/auth.ts`). Browser **tidak** mengirim cookie `Secure` lewat
  `http://localhost`, sehingga login tampak berhasil tetapi Anda langsung kembali ke `/login`.
  Ini **bukan bug** dan **jangan** "diperbaiki" dengan mengubah kode. Untuk menguji mode produksi
  secara lokal, gunakan tunnel HTTPS (mis. Cloudflare Tunnel/ngrok) atau langsung uji di hosting.
- **Peringatan:** `npm run build` menulis folder `.next`. Jika muncul `EINVAL: readlink ...`,
  hentikan proses, hapus folder `.next`, lalu build ulang (efek OneDrive).

### 3.14 Checklist keberhasilan localhost

Centang satu per satu. Jangan lanjut ke Bagian 6 sebelum semuanya tercentang.

- [ ] VS Code membuka folder `BunaLaundry` dan terminal berada di root proyek.
- [ ] `node -v` menampilkan Node 20+ dan `npm -v` berjalan.
- [ ] `npm ci` (atau `npm ls --depth=0`) selesai tanpa `UNMET DEPENDENCY`.
- [ ] `.env` ada, `DATABASE_URL` terisi, `SESSION_SECRET` ≥ 32 karakter, `APP_URL` = `http://localhost:3000`.
- [ ] `npm run db:status` → `PostgreSQL berjalan ... port: 5433`.
- [ ] `npx prisma migrate status` → `Database schema is up to date!`
- [ ] `npm run db:seed` dijalankan (bila database baru) dan akun demo bisa dipakai.
- [ ] `npm run dev` → `Ready` dan <http://localhost:3000> terbuka.
- [ ] Login Owner berhasil dan cookie `buna_session` ada.
- [ ] Minimal satu pesanan berhasil dibuat dan totalnya benar.
- [ ] Minimal satu pembayaran tercatat dan status bayar berubah.
- [ ] Invoice bisa diterbitkan, PDF terunduh, tautan publik `/i/<token>` terbuka tanpa login.
- [ ] `/reports` bisa diekspor ke `.xlsx`.
- [ ] `/whatsapp` menampilkan status simulasi (bukan `SENT` palsu).
- [ ] Login Partner diarahkan ke `/portal` dan hanya melihat data sendiri.
- [ ] Tidak ada error merah di console browser saat membuka halaman utama.
- [ ] `npm run typecheck` bersih dan `npm test` → `195 passed`.

---

## Bagian 4: Penjelasan Environment Variables

**Tujuan:** memastikan Anda hanya mengisi variabel yang benar-benar dibaca aplikasi, dengan nilai
yang benar, di tempat yang benar.

### 4.1 Tabel variabel yang benar-benar dibaca kode

Hasil pemindaian seluruh `src/**/*.ts` dan `src/**/*.tsx` untuk `process.env.*`:

| Nama variabel              | Wajib/opsional                     | Digunakan untuk                                                                                                         | Contoh format aman                                                | Lokasi konfigurasi                                                  |
| -------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| `DATABASE_URL`             | **Wajib**                          | Koneksi Prisma ke PostgreSQL (`prisma/schema.prisma` → `env("DATABASE_URL")`)                                           | `postgresql://USER:PASSWORD@HOST:PORT/buna_laundry?schema=public` | `.env` (lokal), Variables (Railway), Environment Variables (Vercel) |
| `SESSION_SECRET`           | **Wajib**                          | Menandatangani tautan invoice publik (`/i/<token>`) dengan HMAC-SHA256                                                  | string acak 32+ karakter (disarankan 96 hex)                      | sama seperti di atas                                                |
| `APP_URL`                  | **Wajib untuk tautan invoice**     | Basis URL tautan invoice publik yang dikirim ke pelanggan/partner                                                       | `https://laundry.domainanda.id` (tanpa `/` di akhir)              | `.env` / Variables hosting                                          |
| `WHATSAPP_PHONE_NUMBER_ID` | Opsional                           | ID nomor WhatsApp Cloud API                                                                                             | angka panjang dari Meta                                           | `.env` / Variables hosting                                          |
| `WHATSAPP_ACCESS_TOKEN`    | Opsional                           | Token akses WhatsApp Cloud API                                                                                          | token rahasia dari Meta                                           | `.env` / Variables hosting                                          |
| `WHATSAPP_SIMULATE`        | Opsional                           | Memaksa mode simulasi; nilai **selain** `false` berarti simulasi                                                        | `false` atau `true`                                               | `.env` / Variables hosting                                          |
| `WHATSAPP_SENDER`          | Opsional                           | Nomor pengirim yang ditampilkan/dicatat                                                                                 | `6281234567890`                                                   | `.env` / Variables hosting                                          |
| `NODE_ENV`                 | **Jangan diisi manual di hosting** | Menentukan mode (`development`/`production`): flag `Secure` pada cookie, daftar akun demo di `/login`, level log Prisma | tidak perlu ditulis; diatur otomatis oleh Next.js                 | `.env` lokal saja                                                   |

Bukti pemindaian (file → variabel):

```
src\app\login\page.tsx      : process.env.NODE_ENV
src\lib\auth.ts             : process.env.NODE_ENV
src\lib\db.ts               : process.env.NODE_ENV
src\lib\signed-link.ts      : process.env.APP_URL, process.env.SESSION_SECRET
src\lib\whatsapp.ts         : process.env.WHATSAPP_ACCESS_TOKEN,
                              process.env.WHATSAPP_PHONE_NUMBER_ID,
                              process.env.WHATSAPP_SENDER,
                              process.env.WHATSAPP_SIMULATE
```

### 4.2 Detail setiap variabel

#### `DATABASE_URL`

- **Fungsi:** satu-satunya sumber kredensial database untuk Prisma (runtime **dan** CLI migrasi).
- **Dibutuhkan di:** development **dan** production.
- **Format:** `postgresql://USER:PASSWORD@HOST:PORT/NAMA_DB?schema=public`.
  Jika password mengandung karakter khusus (`@`, `:`, `/`, `#`), **URL-encode** (mis. `@` → `%40`).
- **Cara mendapatkannya (production):** dari dashboard penyedia database (Railway: service
  PostgreSQL → tab **Variables**; Neon: tombol **Connect**). Jangan menebak host/port.
- **Lokal vs production:**

  | Aspek   | Lokal                       | Production                                              |
  | ------- | --------------------------- | ------------------------------------------------------- |
  | Host    | `127.0.0.1`                 | host milik penyedia (mis. `xxx.proxy.rlwy.net`)         |
  | Port    | `5433` (cluster `C:\pgsql`) | biasanya `5432` atau port yang diberikan penyedia       |
  | Nama DB | `buna_laundry`              | sesuai yang dibuat penyedia                             |
  | TLS     | tidak dipakai               | **wajib** (`sslmode=require` atau TLS default penyedia) |

- **Perubahan butuh restart/redeploy?** **Ya.** Variabel dibaca saat proses mulai.
- **Verifikasi tanpa mencetak kredensial:**

  ```powershell
  $url = ((Get-Content .env | Where-Object { $_ -match '^DATABASE_URL=' }) -replace '^DATABASE_URL=','').Trim('"')
  "host: " + ([uri]$url).Host
  "database: " + ([uri]$url).AbsolutePath.Trim('/')
  ```

  Atau cukup jalankan `npx prisma migrate status` dan pastikan nama database/host yang tercetak
  memang yang Anda tuju.

- **Peringatan:** jangan pernah menaruh `DATABASE_URL` produksi di file yang di-commit. Jangan
  memakai database produksi untuk `npm run dev` di laptop.

#### `SESSION_SECRET`

- **Fungsi:** kunci HMAC untuk tautan invoice publik. Kode menolak nilai kosong atau < 16 karakter
  (`src/lib/signed-link.ts`); `.env.example` menyarankan 32+ karakter.
- **Dibutuhkan di:** development **dan** production (jika kosong, tautan invoice gagal dibuat).
- **Format:** string acak panjang. Membuatnya:

  ```powershell
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```

- **Efek penggantian:** semua tautan invoice lama (`/i/<token>`) menjadi **tidak valid**.
  Ganti hanya bila Anda siap membagikan ulang tautan.
- **Perubahan butuh restart/redeploy?** **Ya.**
- **Verifikasi:** buka `/invoices`, terbitkan/lihat invoice, salin tautan publik lalu buka di
  jendela incognito — harus tampil tanpa login. Jika muncul error secret, berarti belum diisi.

#### `APP_URL`

- **Fungsi:** basis URL pada `publicInvoiceUrl()` — dipakai untuk tautan invoice di template
  WhatsApp. Kode memakai fallback `http://localhost:3000` bila kosong.
- **Dibutuhkan di:** production (wajib agar tautan benar). Di lokal cukup `http://localhost:3000`.
- **Format:** URL lengkap **tanpa** garis miring di akhir, contoh `https://laundry.domainanda.id`.
- **Perubahan butuh restart/redeploy?** **Ya.**
- **Verifikasi:** setelah online, buka `/invoices` → salin tautan publik → pastikan URL diawali
  domain produksi (bukan `localhost`).
- **Peringatan:** kalau `APP_URL` masih `http://localhost:3000` di produksi, pelanggan akan
  menerima tautan yang tidak bisa dibuka.

#### `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_SIMULATE`, `WHATSAPP_SENDER`

- **Fungsi:** kredensial & pengaturan pengiriman WhatsApp Cloud API (opsional).
- **Dibutuhkan di:** hanya bila Anda ingin pesan benar-benar terkirim.
- **Syarat agar benar-benar mengirim (ketiganya harus terpenuhi):**
  1. `WHATSAPP_PHONE_NUMBER_ID` **dan** `WHATSAPP_ACCESS_TOKEN` terisi;
  2. `WHATSAPP_SIMULATE` = `false` (default/kosong berarti simulasi);
  3. di halaman `/settings`, opsi **simulasi WhatsApp** dimatikan (`whatsapp.simulate = false`)
     dan notifikasi WhatsApp diaktifkan (`whatsapp.enabled = true`).
- **Perubahan butuh restart/redeploy?** Ya untuk variabel environment; pengaturan di `/settings`
  berlaku langsung (disimpan di database).
- **Verifikasi:** buka `/whatsapp` → status provider harus "terkonfigurasi" dan **tidak** simulasi.
  Kirim uji ke nomor Anda sendiri. Jika muncul `SIMULATED`, salah satu dari tiga syarat di atas
  belum terpenuhi. Jika `FAILED`, baca pesan error di riwayat notifikasi.

### 4.3 Variabel di `.env.example` yang TIDAK dibaca kode

`.env.example` memuat beberapa variabel yang **tidak ditemukan** pada pemindaian `src/`:

| Variabel                     | Status sebenarnya | Penjelasan                                                                                        |
| ---------------------------- | ----------------- | ------------------------------------------------------------------------------------------------- |
| `WHATSAPP_API_VERSION`       | **Tidak dipakai** | Versi API di-_hardcode_ `v21.0` di `src/lib/whatsapp.ts`; mengubah variabel ini tidak berpengaruh |
| `WHATSAPP_TEMPLATE_LANGUAGE` | **Tidak dipakai** | Pesan dikirim sebagai `type: "text"`, bukan template ber-bahasa                                   |
| `WHATSAPP_BUSINESS_NUMBER`   | **Tidak dipakai** | Nomor yang dipakai untuk pencatatan adalah `WHATSAPP_SENDER`                                      |
| `DEFAULT_TIMEZONE`           | **Tidak dipakai** | Timezone diambil dari tabel `Setting` (`business.timezone`, default `Asia/Jakarta`)               |
| `DEFAULT_CURRENCY`           | **Tidak dipakai** | Mata uang diambil dari `Setting` (`business.currency`, default `IDR`)                             |

Anda boleh **membiarkannya kosong**. Jangan mengira nilai di sana mengubah perilaku aplikasi.

### 4.4 Development vs production: apa yang berbeda

| Hal                          | Development (lokal)                      | Production (hosting)                                                             |
| ---------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------- |
| `NODE_ENV`                   | `development` (otomatis oleh `next dev`) | `production` (otomatis oleh `next build`/`next start`) — **jangan diset manual** |
| `APP_URL`                    | `http://localhost:3000`                  | `https://<domain-anda>`                                                          |
| `DATABASE_URL`               | cluster lokal port 5433                  | database penyedia, TLS aktif                                                     |
| Cookie sesi                  | tanpa flag `Secure`                      | **dengan** flag `Secure` (butuh HTTPS)                                           |
| Daftar akun demo di `/login` | tampil                                   | **tidak tampil**                                                                 |
| WhatsApp                     | biasanya simulasi                        | sesuai keputusan Anda                                                            |

**Perubahan environment variables selalu butuh restart proses** (lokal: hentikan `npm run dev`
lalu jalankan lagi; Railway/Vercel: redeploy). Mengubah nilai di dashboard **tidak** otomatis
mengubah proses yang sedang berjalan.

### 4.5 Cara aman memverifikasi konfigurasi

Jangan pernah `echo $env:SESSION_SECRET` atau menampilkan `DATABASE_URL` utuh di terminal, apalagi
di screenshot. Gunakan pola berikut:

```powershell
# 1) Cek keberadaan & panjang, tanpa mencetak nilai
$ss = (Get-Content .env | Where-Object { $_ -match '^SESSION_SECRET=' })
"secret ada: " + [bool]$ss + " | panjang: " + (($ss -split '=',2)[1].Trim('"').Length)

# 2) Cek host & nama database saja (tanpa user/password)
$url = ((Get-Content .env | Where-Object { $_ -match '^DATABASE_URL=' }) -replace '^DATABASE_URL=','').Trim('"')
"host: " + ([uri]$url).Host + " | db: " + ([uri]$url).AbsolutePath.Trim('/')

# 3) Cek perilaku, bukan nilai
npx prisma migrate status
```

### 4.6 Aturan penyimpanan secret

- `.env` **tidak boleh** di-commit (sudah diabaikan `.gitignore`), tidak boleh diunggah ke GitHub,
  tidak boleh ditempel di dokumen/chat/screenshot.
- Di hosting, simpan sebagai **Environment/Secret Variables** pada dashboard penyedia.
- Simpan salinan cadangan secret di password manager (bukan di folder OneDrive proyek).
- Jika secret pernah bocor (mis. ter-commit): **segera ganti** `SESSION_SECRET`, ganti password
  database, dan rotasi token WhatsApp.

---

## Bagian 5: Menentukan Metode Hosting yang Cocok

### 5.1 Apa yang sebenarnya harus di-host

Berdasarkan arsitektur yang ditemukan, aplikasi ini **bukan** situs statis:

| Kebutuhan                          | Fakta dari proyek                                              | Konsekuensi hosting                               |
| ---------------------------------- | -------------------------------------------------------------- | ------------------------------------------------- |
| Server Node.js yang berjalan terus | `next start` (App Router + Server Components + Route Handlers) | Butuh runtime Node, **bukan** hosting file statis |
| Database PostgreSQL yang persisten | Prisma + 5 migrasi, semua data bisnis ada di DB                | Butuh PostgreSQL terkelola/instance sendiri       |
| Sesi login                         | Cookie `httpOnly` + tabel `Session`                            | Butuh HTTPS dan proses server yang sama dengan DB |
| Upload file                        | **Tidak ada**                                                  | Tidak perlu object storage                        |
| Cron/worker                        | **Tidak ada**                                                  | Tidak perlu worker terpisah                       |
| WhatsApp                           | Panggilan HTTP keluar dari server                              | Butuh akses internet keluar (biasanya tersedia)   |

> **Peringatan:** jangan memakai hosting statis (GitHub Pages, Netlify Drop statis, atau sekadar
> mengunggah folder proyek ke cPanel) — aplikasi akan gagal karena tidak ada server Node, tidak ada
> database, dan tidak ada sesi login. Mengunggah folder proyek apa adanya **tidak** membuat aplikasi
> online.

### 5.2 Rekomendasi utama: Railway (aplikasi + PostgreSQL dalam satu project)

**Mengapa cocok untuk Buna Laundry:**

1. Menjalankan **server Node.js jangka panjang** — persis seperti `npm run start` di lokal, sehingga
   cookie sesi, Server Actions, dan rate limit in-memory bekerja seperti saat diuji.
2. PostgreSQL bisa dibuat **dalam project yang sama** dan `DATABASE_URL` dibagikan sebagai
   _reference variable_ — tidak perlu menyalin kredensial manual.
3. Ada **Pre-deploy Command** untuk menjalankan `npx prisma migrate deploy` sebelum versi baru
   melayani trafik (cocok dengan alur migrasi proyek ini).
4. Domain bawaan `*.up.railway.app` sudah HTTPS; domain sendiri bisa ditambahkan.
5. Satu dashboard untuk aplikasi + database + log — paling sedikit langkah untuk pemula.

**Prasyarat:** akun GitHub, akun Railway, repo berisi kode (Bagian 6A).

**Yang perlu di-host terpisah:** tidak ada (aplikasi + database di Railway). Domain opsional.

**Keterbatasan yang perlu diketahui:**

- Railway **bukan** layanan gratis permanen; ada kredit trial lalu biaya sesuai pemakaian/paket.
- Data tetap perlu backup — aktifkan fitur backup penyedia atau jalankan `pg_dump` berkala
  (Bagian 12).
- Build berjalan di server Railway, bukan di laptop: pastikan perintah build proyek
  (`npm run build`) benar-benar dipakai.
- Versi Node mengikuti default builder. Jika hasil build memakai Node yang tidak sesuai, periksa
  log build (baris `Using Node.js ...`) — lihat 6C.

### 5.3 Alternatif: Vercel (aplikasi) + Neon (PostgreSQL)

**Mengapa masuk akal:** Next.js adalah framework Vercel, deteksi otomatis hampir tanpa konfigurasi;
Neon menyediakan PostgreSQL serverless dengan pooled connection.

**Yang berbeda dan harus diperhatikan:**

1. **Model serverless.** Setiap invocation bisa memakai instance berbeda → `rateLimit()` in-memory
   di `src/lib/api.ts` **tidak** konsisten antar-instance. Throttle login **tetap** benar karena
   disimpan di tabel `LoginAttempt`, tetapi proteksi kasar per-IP melemah.
2. **Koneksi database harus pooled.** Prisma 6 + PgBouncer umumnya butuh parameter tambahan pada
   connection string (mis. `pgbouncer=true`, `connection_limit=1`) — konfirmasi ke dokumentasi
   Prisma versi 6 dan Neon saat Anda mengerjakannya.
3. **Migrasi butuh koneksi langsung (direct/unpooled).** `prisma/schema.prisma` proyek ini **tidak**
   punya `directUrl`, sehingga menjalankan `prisma migrate deploy` lewat URL pooled berisiko gagal.
   Dua pilihan:
   - jalankan migrasi **dari laptop** dengan `DATABASE_URL` sementara diarahkan ke URL _direct_
     (jangan diubah permanen di `.env`), atau
   - menambahkan `directUrl = env("DATABASE_URL_UNPOOLED")` ke `schema.prisma` → **perubahan kode**,
     butuh persetujuan Anda dan di luar cakupan dokumen ini.
4. **Paket Hobby Vercel ditujukan untuk penggunaan non-komersial.** Aplikasi laundry bisnis nyata
   termasuk komersial — periksa ketentuan paket sebelum memilih. (Kebijakan dapat berubah; cek
   halaman resmi.)

**Prasyarat:** akun Vercel, akun Neon, repo GitHub.

**Yang perlu di-host terpisah:** database (Neon) — dua dashboard, dua tagihan.

### 5.4 Perbandingan singkat

| Aspek                    | Railway (utama)                                | Vercel + Neon (alternatif)                        |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------- |
| Jenis runtime            | Node server berjalan terus                     | Serverless function                               |
| Perintah start           | `npm run start`                                | tidak dipakai (platform menangani)                |
| Database                 | PostgreSQL di project yang sama                | Neon (project terpisah)                           |
| `DATABASE_URL`           | reference variable otomatis                    | salin manual dari Neon                            |
| Migrasi                  | Pre-deploy command `npx prisma migrate deploy` | manual dari laptop / butuh `directUrl`            |
| Rate limit in-memory     | berfungsi pada satu instance                   | melemah (banyak instance)                         |
| HTTPS bawaan             | ya                                             | ya                                                |
| Biaya                    | trial lalu berbayar                            | ada paket gratis terbatas (Hobby = non-komersial) |
| Tingkat kesulitan pemula | rendah–sedang                                  | sedang                                            |

### 5.5 Opsi lain (disebutkan, tidak direkomendasikan untuk pemula)

- **VPS (DigitalOcean/Linode/Contabo) + Nginx + PM2 + PostgreSQL sendiri.** Paling fleksibel dan
  sering paling murah, tetapi Anda harus mengurus OS update, firewall, TLS (Let's Encrypt), proses
  supervisor, dan backup sendiri. Bukan langkah pertama yang aman.
- **Render/Fly/Heroku dengan Docker.** Proyek ini **tidak** punya `Dockerfile`; Anda harus menulisnya
  sendiri (perubahan file di luar cakupan dokumen ini).

### 5.6 Yang wajib Anda periksa sebelum memilih

1. **Region** terdekat (Singapore/Jakarta bila tersedia) → latensi ke pengguna Indonesia.
2. **Kebijakan backup** database (otomatis? berbayar? berapa hari retensi?).
3. **Batas pemakaian** (jam build, egress/transfer, storage) dan apa yang terjadi bila terlampaui.
4. **Dukungan versi Node** yang dipakai builder.
5. **Cara rollback** ke deployment sebelumnya.
6. **Ketentuan komersial** paket gratis.
7. **Harga terbaru** — lihat tautan resmi di Bagian 13 (harga/kuota dapat berubah).

---

## Bagian 6: Tutorial Deployment Production Step by Step

**Metode utama:** Railway (aplikasi Next.js + PostgreSQL) dengan kode dari GitHub.
Alternatif Vercel + Neon dijelaskan terpisah di 6F — **jangan mencampur** langkah keduanya.

Ringkasan urutan:

```
A. Persiapan kode (lokal)  →  B. Database production  →  C. Konfigurasi hosting
        →  D. Deploy  →  E. Pengujian setelah online  →  (F. alternatif Vercel)
```

---

### 6A. Persiapan kode

#### A.1 Periksa kondisi Git dan perubahan lokal

- **Tujuan:** mengetahui apakah kode sudah terlacak dan apa yang belum tersimpan.
- **Lokasi:** root proyek, terminal PowerShell.
- **Perintah:**

  ```powershell
  git status
  ```

- **Hasil aktual saat audit:** `fatal: not a git repository (or any of the parent directories): .git`
  → folder ini **belum** repo Git. Artinya belum ada riwayat/commit, dan Railway belum bisa menarik
  kode sampai Anda membuat repo + push.
- **Jika nanti sudah menjadi repo:** `git status` menampilkan daftar file yang berubah. Baca
  daftarnya sebelum melanjutkan.

#### A.2 Pastikan file yang diperlukan sudah tersimpan

- **Langkah:** di VS Code, simpan semua file (`Ctrl+K` lalu `S` = Save All). Periksa tab yang masih
  bertanda titik (belum tersimpan).
- **Verifikasi:** tidak ada tab dengan titik di judul file.

#### A.3 Pastikan file rahasia tidak ikut ter-commit

- **Tujuan:** mencegah `.env` (berisi `DATABASE_URL`, `SESSION_SECRET`, token WhatsApp) masuk repo.
- **Perintah (setelah `git init`):**

  ```powershell
  git check-ignore -v .env
  git check-ignore -v node_modules
  git check-ignore -v backups
  ```

- **Hasil yang diharapkan:** masing-masing mencetak baris yang menyebut pola dari `.gitignore`
  (mis. `.gitignore:6:.env`). Jika **tidak** ada output, file tersebut **tidak** diabaikan — hentikan
  proses dan perbaiki `.gitignore` lebih dulu.
- **Isi `.gitignore` proyek ini (aktual):**

  ```
  node_modules
  .next
  out
  build
  dist
  .env
  .env.local
  .env*.local
  *.log
  npm-debug.log*
  prisma/*.db
  prisma/*.db-journal
  *.dump
  backups/
  .DS_Store
  coverage
  next-env.d.ts
  *.tsbuildinfo
  /public/uploads/*
  ```

  Catatan: `.env.production` **tidak** tercantum, tetapi `.env*.local` tercantum. Karena itu, untuk
  file sementara berisi kredensial produksi gunakan nama **`.env.production.local`** (aman,
  diabaikan) — jangan `.env.production`.

- **Peringatan:** jika `.env` pernah ter-commit, menghapus filenya saja **tidak** menghapus riwayat.
  Ganti semua kredensial yang pernah bocor.

#### A.4 Periksa script build

- **Lokasi:** `package.json` → `scripts`.
- **Isi aktual yang relevan:**

  | Skrip       | Perintah                        | Dipakai untuk                                      |
  | ----------- | ------------------------------- | -------------------------------------------------- |
  | `dev`       | `next dev`                      | lokal                                              |
  | `build`     | `prisma generate && next build` | **build produksi** (Prisma Client digenerate dulu) |
  | `start`     | `next start`                    | menjalankan hasil build                            |
  | `typecheck` | `tsc --noEmit`                  | pemeriksaan tipe                                   |
  | `test`      | `vitest run`                    | unit test                                          |
  | `db:deploy` | `prisma migrate deploy`         | migrasi produksi                                   |

- **Penting:** karena `build` sudah menjalankan `prisma generate`, **jangan** mengganti build command
  hosting menjadi `next build` saja — Prisma Client bisa tidak tergenerate.

#### A.5 Jalankan pemeriksaan lokal sebelum deploy

- **Tujuan:** menangkap error sebelum sampai ke server.
- **Perintah (berurutan):**

  ```powershell
  npm run typecheck
  npm test
  npm run build
  ```

- **Hasil yang diharapkan (aktual saat audit):**
  - `typecheck` → selesai tanpa output error;
  - `test` → `Test Files 12 passed (12)`, `Tests 195 passed (195)`;
  - `build` → sukses, muncul tabel rute (`/dashboard`, `/orders`, `/api/...`), dan file
    `.next/BUILD_ID` terbentuk.

  Verifikasi cepat build:

  ```powershell
  Get-Content .next\BUILD_ID
  ```

- **Catatan `npm run lint`:** skrip ini ada, tetapi **belum ada konfigurasi ESLint** di repo.
  `next lint` akan menanyakan konfigurasi dan **menggantung** di terminal non-interaktif. Jangan
  dipakai sebagai gate deployment; gunakan `typecheck` + `test` + `build`.

#### A.6 Menangani error sebelum deployment

| Gejala saat build lokal                                            | Penyebab umum                             | Tindakan aman                                                           |
| ------------------------------------------------------------------ | ----------------------------------------- | ----------------------------------------------------------------------- |
| `EINVAL: readlink ...\.next\server\functions-config-manifest.json` | folder di OneDrive, file `.next` terkunci | hentikan build, hapus folder `.next`, build ulang, jangan build paralel |
| `Type error: ...`                                                  | perubahan kode                            | perbaiki kode, ulangi `npm run typecheck`                               |
| `@prisma/client did not initialize yet`                            | `prisma generate` belum jalan             | `npm run db:generate` lalu build ulang                                  |
| `Environment variable not found: DATABASE_URL`                     | `.env` tidak ada / salah nama             | perbaiki `.env` (Bagian 4)                                              |
| `Port 3000 is in use`                                              | ada `next dev` lain                       | hentikan proses lama                                                    |

- **Peringatan:** jangan menghapus `node_modules`, `prisma/migrations`, atau database hanya untuk
  "membuat build lewat".

#### A.7 Memastikan tidak ada konfigurasi localhost yang tertinggal

- **Yang diperiksa:**
  1.  `APP_URL` di hosting **harus** domain produksi (bukan `http://localhost:3000`).
  2.  `.env` **tidak** ikut terkirim ke hosting (variabel diisi di dashboard).
  3.  `DATABASE_URL` di hosting menunjuk database produksi, bukan `127.0.0.1:5433`.
  4.  Tidak ada host lokal di file yang di-commit. Cek cepat:

           ```powershell
           Get-ChildItem -Recurse -File -Include *.ts,*.tsx,*.json -Path src,prisma,scripts |
             Select-String -Pattern 'localhost:3000|127\.0\.0\.1:5433' |
             Select-Object Path, LineNumber, Line
           ```

           Hasil wajar: hanya muncul sebagai _fallback_ di `src/lib/signed-link.ts` (`process.env.APP_URL

      ?? "http://localhost:3000"`). Jika muncul di konfigurasi runtime lain, periksa dan perbaiki.

#### A.8 Membuat repo Git dan mengirim ke GitHub (BUTUH PERSETUJUAN ANDA)

- **Tujuan:** menyediakan sumber kode untuk Railway.
- **Peringatan:** dokumentasi ini **tidak** menjalankan perintah di bawah. Jalankan sendiri setelah
  Anda yakin tidak ada file rahasia yang ikut.
- **Langkah:**

  ```powershell
  git init
  git add -A
  git status                # PERIKSA: .env TIDAK boleh muncul di daftar
  git commit -m "Buna Laundry: siap deploy"
  git branch -M main
  git remote add origin https://github.com/<username>/<repo>.git
  git push -u origin main
  ```

- **Verifikasi:** buka repo di GitHub → file `.env` **tidak ada**; `package.json`,
  `prisma/migrations/`, dan `src/` ada.
- **Jika gagal:**
  - `remote: Support for password authentication was removed` → gunakan Personal Access Token
    atau GitHub CLI (`gh auth login`).
  - `! [rejected] main -> main (fetch first)` → repo GitHub sudah berisi file; jangan `--force`.
    Buat repo baru tanpa README, atau tarik dulu perubahannya.
- **Jika Anda memilih TIDAK memakai Git:** lihat 6G (deploy langsung dari folder lokal).

---

### 6B. Menyiapkan database production

#### B.1 Membuat PostgreSQL di Railway

- **Tujuan:** mendapatkan database PostgreSQL yang bisa diakses aplikasi.
- **Lokasi:** dashboard Railway → project Anda.
- **Langkah:**
  1. Klik **+ New** pada canvas project.
  2. Pilih **Database → PostgreSQL**.
  3. Tunggu sampai service database aktif.
- **Hasil yang diharapkan:** muncul service baru (mis. bernama `Postgres`) di samping service
  aplikasi Anda.
- **Jika gagal:** pastikan project sudah dibuat dan Anda punya izin (owner) di workspace.

#### B.2 Mengambil informasi koneksi

- **Lokasi:** klik service **Postgres** → tab **Variables**.
- **Variabel yang disediakan (sesuai dokumentasi Railway):** `DATABASE_URL`, `PGHOST`, `PGPORT`,
  `PGUSER`, `PGPASSWORD`, `PGDATABASE`. Tersedia juga `DATABASE_PUBLIC_URL` bila Anda mengaktifkan
  **Public Networking** (TCP Proxy) di service database.
- **Jangan menyalin nilai-nilainya ke dokumen, chat, atau screenshot.**
- **Catatan penting:**

  | Jenis URL                         | Dipakai oleh                                 | Keterangan                                             |
  | --------------------------------- | -------------------------------------------- | ------------------------------------------------------ |
  | `DATABASE_URL` (internal/private) | **aplikasi & pre-deploy command di Railway** | hanya bisa diakses dari dalam project                  |
  | `DATABASE_PUBLIC_URL` (TCP Proxy) | migrasi/backup **dari laptop**               | perlu mengaktifkan Public Networking; ada biaya egress |

#### B.3 Perbedaan database lokal dan production

| Aspek      | Lokal (`C:\pgsql`)                          | Production (Railway)                                |
| ---------- | ------------------------------------------- | --------------------------------------------------- |
| Cara hidup | manual `npm run db:start` setelah reboot    | selalu hidup, dikelola platform                     |
| Port       | 5433                                        | sesuai penyedia                                     |
| TLS        | tidak                                       | **ya**                                              |
| Backup     | `npm run db:backup` (manual/Task Scheduler) | fitur backup platform atau `pg_dump` manual         |
| Data       | data uji/demo                               | **data bisnis nyata — jangan di-reset**             |
| Akses      | hanya `127.0.0.1`                           | dari internet (public proxy) atau jaringan internal |

#### B.4 Menghubungkan service aplikasi ke database

- **Langkah (di service aplikasi, bukan service database):**
  1. Buka service aplikasi → tab **Variables**.
  2. Klik **Add Reference Variable** (atau **New Variable → Add Reference**).
  3. Pilih service **Postgres** → variabel **`DATABASE_URL`**.
  4. Simpan. Railway akan menulis nilai seperti `${{Postgres.DATABASE_URL}}` — jangan mengetik
     ulang kredensialnya secara manual.
- **Hasil yang diharapkan:** variabel `DATABASE_URL` muncul di service aplikasi dengan tanda
  referensi.
- **Verifikasi:** setelah deploy, log aplikasi tidak menampilkan `P1001`/`Can't reach database`.

#### B.5 Menjalankan migrasi production

**Pilihan 1 (disarankan, otomatis): Pre-deploy Command**

- **Lokasi:** service aplikasi → **Settings → Deploy → Pre-deploy Command**.
- **Isi perintah:**

  ```
  npx prisma migrate deploy
  ```

- **Cara kerja (sesuai dokumentasi Railway):** perintah dijalankan di container terpisah **sebelum**
  versi baru menerima trafik, dengan environment variables service (termasuk `DATABASE_URL`).
- **Hasil yang diharapkan:** di log deploy muncul `5 migrations found` lalu
  `All migrations have been successfully applied.` (atau `No pending migrations to apply.`).
- **Peringatan:** pre-deploy command **tidak** punya akses ke volume. Untuk proyek ini tidak
  masalah karena migrasi hanya butuh database.

**Pilihan 2 (manual dari laptop)**

- **Kapan dipakai:** Anda ingin mengontrol kapan migrasi jalan, atau pre-deploy belum diatur.
- **Prasyarat:** Public Networking (TCP Proxy) aktif di service Postgres, dan Anda punya
  `DATABASE_PUBLIC_URL`.
- **Langkah:**
  1. Buat file **`.env.production.local`** di root proyek (diabaikan Git) berisi **satu baris**:

     ```env
     DATABASE_URL="<DATABASE_PUBLIC_URL dari Railway>"
     ```

  2. Muat ke sesi PowerShell **tanpa mencetak nilainya**, lalu jalankan migrasi:

     ```powershell
     $env:DATABASE_URL = ((Get-Content .env.production.local | Where-Object { $_ -match '^DATABASE_URL=' }) -replace '^DATABASE_URL=','').Trim('"')
     npx prisma migrate status      # PERIKSA: host & nama DB harus host produksi
     npx prisma migrate deploy
     ```

  3. Tutup terminal setelah selesai agar variabel tidak tertinggal di sesi lain.

- **Hasil yang diharapkan:** `Database schema is up to date!` dan/atau
  `All migrations have been successfully applied.`
- **Verifikasi bahwa Anda benar-benar menyentuh database produksi:**

  ```powershell
  $env:DATABASE_URL = ((Get-Content .env.production.local | Where-Object { $_ -match '^DATABASE_URL=' }) -replace '^DATABASE_URL=','').Trim('"')
  npx prisma migrate status
  ```

  Baris `Datasource "db": PostgreSQL database ...` harus menampilkan host penyedia, **bukan**
  `127.0.0.1:5433`.

- **Peringatan (sangat penting):**
  - **Jangan** menjalankan `npm run db:reset` atau `prisma migrate reset` terhadap database
    production. Perintah itu **menghapus seluruh data**.
  - Jangan menjalankan `db:deploy` dua kali secara bersamaan dari dua tempat.
  - Jangan menyimpan `DATABASE_PUBLIC_URL` di `.env` (file itu dipakai `npm run dev`); pakai
    `.env.production.local` yang terpisah.
  - Jika migrasi gagal (`P3018`), **jangan** mengulang berulang. Baca log, backup dulu, lalu
    selesaikan penyebabnya.

#### B.6 Memastikan tabel dan struktur database tersedia

- **Langkah:**

  ```powershell
  npx prisma migrate status
  ```

- **Verifikasi alternatif (melihat data):**

  ```powershell
  $env:DATABASE_URL = ((Get-Content .env.production.local | Where-Object { $_ -match '^DATABASE_URL=' }) -replace '^DATABASE_URL=','').Trim('"')
  npx prisma studio
  ```

  Buka `http://localhost:5555`, periksa tabel utama: `User`, `Session`, `Order`, `Payment`,
  `Invoice`, `Partner`, `Setting`, `Counter`, `LoginAttempt`, `NotificationLog`, `AuditLog`.

- **Peringatan:** Prisma Studio bisa **mengubah/menghapus** data dengan sekali klik. Saat terhubung
  ke produksi, gunakan hanya untuk **melihat**. Tutup setelah selesai.

#### B.7 Seed di production: keputusan yang harus Anda ambil

| Pilihan                                  | Akibat                                                                                                           | Rekomendasi                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Jalankan `npm run db:seed` di production | 5 akun demo dengan password `Buna12345!` + 2 partner + pelanggan demo + **3 pesanan demo** (jika `Order` kosong) | **Hindari** untuk data bisnis nyata           |
| Tidak menjalankan seed                   | katalog layanan kosong → isi sendiri lewat `/services` dan `/settings`                                           | Aman, tetapi butuh kerja manual               |
| Membuat seed produksi terpisah           | butuh perubahan kode                                                                                             | **Butuh persetujuan Anda** — belum dikerjakan |

- **Jika tetap menjalankan seed di production (mis. untuk demo), segera setelahnya:**
  1. Login sebagai Owner → `/users` → ubah password **semua** akun demo atau nonaktifkan yang tidak
     dipakai.
  2. Batalkan/hapus pesanan demo yang tidak diinginkan (hapus permanen hanya untuk `CANCELLED`
     tanpa pembayaran/invoice).
  3. Ganti `SESSION_SECRET` bila Anda merasa ada yang mengetahuinya.
- **Peringatan:** pesanan demo yang sudah punya pembayaran **tidak bisa** dihapus permanen
  (guard bisnis). Rencanakan sebelum menjalankan seed di production.

#### B.8 Backup sebelum dan sesudah migrasi

- **Sebelum migrasi skema baru di production:** buat backup (lihat Bagian 12). Minimal: aktifkan
  backup otomatis platform, atau jalankan `pg_dump` ke file lokal.
- **Catatan penting untuk `npm run db:backup` terhadap database remote:** `scripts/backup.ps1`
  membaca `DATABASE_URL` dari `.env`, lalu memanggil `pg_dump` dengan `--host/--port/--username`
  terpisah. Artinya parameter seperti `sslmode` pada URL **tidak** ikut. Untuk database yang
  mewajibkan TLS, set dulu:

  ```powershell
  $env:PGSSLMODE = "require"
  ```

  lalu jalankan backup. Jika masih gagal, gunakan backup bawaan penyedia (lebih aman untuk pemula).

---

### 6C. Konfigurasi hosting (Railway)

> Nama menu di bawah mengikuti dokumentasi resmi Railway saat dokumen ini dibuat. Antarmuka dapat
> berubah; jika tidak menemukan nama yang sama, cari istilah serupa (`Deploy`, `Build`, `Variables`,
> `Networking`, `Settings`).

#### C.1 Membuat project dan menghubungkan repository

- **Langkah:**
  1. Buka <https://railway.com/dashboard> → **New Project**.
  2. Pilih **Deploy from GitHub repo**.
  3. Izinkan Railway mengakses GitHub (instal GitHub App) bila diminta. Beri akses **hanya** ke repo
     `buna-laundry` (prinsip least privilege).
  4. Pilih repo → **Deploy Now**.
- **Hasil yang diharapkan:** muncul service aplikasi dan build pertama mulai berjalan.
- **Jika gagal:** repo tidak muncul → GitHub App belum diberi akses ke repo tersebut.

#### C.2 Memilih branch dan root directory

- **Lokasi:** service aplikasi → **Settings**.
- **Langkah:**
  1. **Source → Branch:** pilih `main` (branch yang Anda push di 6A.8).
  2. **Source → Root Directory:** biarkan kosong / `/` karena `package.json` ada di root repo.
- **Verifikasi:** setelah redeploy, log build menampilkan `npm install`/`npm ci` dan `next build`
  (bukan error "package.json not found").

#### C.3 Mengatur build command

- **Lokasi:** service aplikasi → **Settings → Build** (istilah lain: _Build Command_).
- **Isi:**

  ```
  npm run build
  ```

- **Alasan:** skrip `build` proyek = `prisma generate && next build`. Tanpa `prisma generate`,
  Prisma Client tidak tersedia saat runtime.
- **Install command:** biarkan default (Railway menjalankan instalasi dependency otomatis). Jika
  ingin memaksa lockfile, isi `npm ci`.
- **Hasil yang diharapkan di log:** `✔ Generated Prisma Client (v6.19.3)` lalu
  `✓ Compiled successfully`.
- **Peringatan:** jangan memakai `npx next build` atau `next build` saja.

#### C.4 Mengatur start command

- **Lokasi:** **Settings → Deploy → Start Command** (istilah lain: _Custom Start Command_).
- **Isi:**

  ```
  npm run start
  ```

- **Cara kerja port:** Railway menyediakan variabel `PORT`; `next start` membaca `PORT` dan
  mendengarkan di `0.0.0.0`. **Jangan** menulis port tetap seperti `-p 3000`.
- **Hasil yang diharapkan di log runtime:** `▲ Next.js 15.5.28` dan `- Local: http://localhost:XXXX`
  diikuti pesan bahwa server siap.
- **Jika gagal:** `No start command could be found` → isi start command seperti di atas.

#### C.5 Runtime dan versi Node

- **Fakta proyek:** `package.json` **tidak** punya `engines.node` dan tidak ada `.nvmrc`, sehingga
  versi Node ditentukan oleh builder platform.
- **Langkah:** buka log build dan cari baris yang menyebut versi Node (mis. `Using Node.js 22`).
- **Yang perlu dipastikan:** versi tersebut **≥ 20** (README) dan kompatibel dengan Next.js 15 /
  Prisma 6.
- **Jika versi tidak sesuai:** cara paling rapi adalah menambahkan `"engines": { "node": ">=20 <25" }`
  di `package.json` atau file `.nvmrc` — **itu perubahan file proyek**, jadi **minta persetujuan**
  lebih dulu. Status saat ini: **PERLU DIKONFIRMASI** (tergantung builder yang dipakai).
- **Verifikasi:** setelah online, cek `/login` bisa dibuka tanpa error `Unsupported engine`.

#### C.6 Menambahkan environment variables

- **Lokasi:** service aplikasi → **Variables** → **New Variable** (atau **Raw Editor** untuk
  menempel beberapa sekaligus).
- **Isi minimal (production):**

  | Nama             | Nilai                                                                  |
  | ---------------- | ---------------------------------------------------------------------- |
  | `DATABASE_URL`   | _reference variable_ ke `Postgres.DATABASE_URL` (B.4)                  |
  | `SESSION_SECRET` | string acak 32+ karakter (**beda** dari nilai lokal)                   |
  | `APP_URL`        | `https://<domain-anda>` — isi setelah domain jadi (C.8), lalu redeploy |

- **Opsional (WhatsApp):** `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`,
  `WHATSAPP_SIMULATE=false`, `WHATSAPP_SENDER`.
- **Jangan** menambahkan `NODE_ENV=development`. Biarkan platform/Next.js menentukan `production`.
- **Perubahan variabel butuh redeploy** agar berlaku.
- **Verifikasi tanpa membocorkan nilai:** buka tab Variables dan pastikan **nama** variabel lengkap;
  jangan gunakan tombol "reveal" saat ada orang lain melihat layar.

#### C.7 Membuat domain bawaan dan memastikan HTTPS

- **Lokasi:** service aplikasi → **Settings → Networking**.
- **Langkah:**
  1. Klik **Generate Domain** (atau **Public Networking → Generate Domain**).
  2. Railway menampilkan domain seperti `buna-laundry-production.up.railway.app`.
  3. Buka domain tersebut di browser.
- **Hasil yang diharapkan:** halaman `/login` terbuka dengan **https** dan ikon gembok.
- **Verifikasi:** `https://<domain>/login` → `200`; `http://<domain>/login` → dialihkan ke `https`.
- **Jika gagal:** "Application failed to respond" → aplikasi belum listen di `PORT` yang diberikan
  (periksa C.4) atau deployment gagal (periksa C.9).
- **Peringatan:** domain bawaan sudah HTTPS. Jangan mematikan/mengganti skema menjadi `http` untuk
  "mudah diuji" — cookie sesi production butuh HTTPS.

#### C.8 (Opsional) Healthcheck dan restart policy

- **Lokasi:** **Settings → Deploy**.
- **Healthcheck Path:** dapat diisi `/login` (halaman publik yang mengembalikan `200`).
  Jangan memakai `/dashboard` karena akan mengembalikan redirect ke `/login`.
- **Restart Policy:** biarkan default (`On Failure`) agar container dijalankan ulang bila crash.
- **Catatan:** healthcheck yang salah path bisa membuat deploy terus dianggap gagal. Jika ragu,
  kosongkan dulu.

#### C.9 Membaca log build dan runtime

- **Lokasi:** service aplikasi → tab **Deployments** → pilih deployment → **View Logs**
  (ada juga **Build Logs**).
- **Yang dicari saat build:**
  - `npm run build` dijalankan;
  - `Generated Prisma Client`;
  - `Compiled successfully`;
  - tidak ada `Type error` / `Module not found`.
- **Yang dicari saat runtime:**
  - `Ready` / server listening;
  - tidak ada `P1001`, `P2021` (tabel tidak ada), atau `Error: Invalid environment variables`;
  - tidak ada `SESSION_SECRET belum dikonfigurasi`.
- **Peringatan:** log bisa memuat data pelanggan (mis. pesan error yang menyertakan nomor). Jangan
  menyalin log mentah ke tempat publik.

---

### 6D. Proses deploy

#### D.1 Memulai deployment

- **Cara 1 (otomatis):** `git push` ke branch `main` → Railway otomatis build & deploy.
- **Cara 2 (manual):** **Deployments → Deploy** / **Redeploy** pada deployment terakhir.
- **Cara 3 (setelah mengubah variabel):** simpan variabel → klik **Redeploy** (perubahan variabel
  saja tidak selalu otomatis me-restart container lama).

#### D.2 Memastikan build berhasil

- **Urutan yang harus terlihat di log:**
  1. instalasi dependency,
  2. `prisma generate`,
  3. `next build` → `Compiled successfully`,
  4. **pre-deploy command** (`npx prisma migrate deploy`) bila diaktifkan,
  5. container start → server siap.
- **Hasil yang diharapkan:** status deployment **Active/Success**, bukan **Failed/Crashed**.

#### D.3 Membaca log jika gagal

| Jenis error                    | Ciri di log                                                                                    | Arti                                          | Tindakan                                                                                                            |
| ------------------------------ | ---------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Error build**                | proses berhenti sebelum container start; `Type error`, `Module not found`, `Failed to compile` | kode/dependency bermasalah                    | perbaiki di lokal, ulangi `npm run typecheck`/`build`, push lagi                                                    |
| **Error build (Prisma)**       | `Environment variable not found: DATABASE_URL` saat `prisma generate`                          | variabel belum ada saat build                 | tambahkan `DATABASE_URL` di Variables; `prisma generate` biasanya tidak butuh koneksi, tetapi konfigurasi harus ada |
| **Error pre-deploy**           | `P1001`, `P3018`, `migrate found failed migrations`                                            | migrasi gagal                                 | baca pesan, backup, perbaiki; jangan reset                                                                          |
| **Error runtime (DB)**         | container hidup lalu crash; `Can't reach database server`                                      | `DATABASE_URL` salah / DB belum siap          | cek reference variable & status DB                                                                                  |
| **Error runtime (env)**        | `SESSION_SECRET belum dikonfigurasi`                                                           | variabel belum diisi                          | isi lalu redeploy                                                                                                   |
| **Error konfigurasi platform** | `No start command could be found`, `Application failed to respond`                             | start command/port salah                      | isi `npm run start`; jangan hardcode port                                                                           |
| **Error 500 di browser**       | log: `[api] PrismaClientKnownRequestError ...`                                                 | query/relasi gagal (mis. migrasi belum jalan) | jalankan migrasi, cek `P2021` (tabel tidak ada)                                                                     |

#### D.4 Redeploy setelah perubahan konfigurasi

- **Setelah mengubah environment variable:** simpan → **Redeploy**.
- **Setelah mengubah build/start command:** simpan → **Redeploy**.
- **Setelah mengubah domain:** tidak perlu redeploy, tetapi **wajib** memperbarui `APP_URL` lalu
  redeploy agar tautan invoice memakai domain baru.
- **Verifikasi:** deployment baru berstatus Active dan **timestamp/commit hash**-nya adalah yang
  terbaru.

#### D.5 Memastikan deployment aktif berasal dari versi kode yang benar

- **Lokasi:** **Deployments** → lihat commit message/hash pada deployment teratas.
- **Cocokkan** dengan commit terakhir Anda:

  ```powershell
  git log -1 --oneline
  ```

- **Jika tidak cocok:** picu redeploy dari branch yang benar (C.2), atau push commit yang tertinggal.
- **Peringatan:** jika Anda mengubah kode **hanya** di VS Code tanpa commit+push, server **tidak**
  akan berubah. Perubahan lokal tidak otomatis sampai ke hosting.

---

### 6E. Pengujian setelah online

**Tujuan:** membuktikan aplikasi production benar-benar berfungsi, bukan hanya "bisa dibuka".

> **Catatan akurat tentang "homepage":** proyek ini **tidak punya landing page publik**. Rute `/`
> (`src/app/page.tsx`) langsung mengalihkan: pengunjung tanpa sesi → `/login`, staf → `/dashboard`,
> partner → `/portal`. Jadi "homepage berhasil" berarti **redirect ke `/login` berjalan**, bukan
> menampilkan halaman marketing.

#### E.1 Checklist pengujian production

- [ ] **Akses dasar:** `https://<domain>/` mengalihkan ke `/login` (bukan error 500/timeout).
- [ ] **HTTPS:** ikon gembok muncul; `http://` dialihkan ke `https://`.
- [ ] **Halaman login:** form tampil, **tidak** menampilkan daftar akun demo (karena production).
- [ ] **Login Owner:** berhasil, cookie `buna_session` ada dengan flag `HttpOnly` + `Secure`.
- [ ] **Dashboard:** `/dashboard` terbuka, angka KPI tampil (artinya koneksi DB berhasil).
- [ ] **Logout:** kembali ke `/login`, cookie terhapus, `/dashboard` tidak bisa diakses lagi.
- [ ] **Hak akses:** login Kasir → `/users` ditolak; login Partner → `/dashboard` dialihkan ke
      `/portal`; tanpa login → `/api/orders` mengembalikan `401`.
- [ ] **Baca & tulis database:** buat **pelanggan uji** dan **pesanan uji** bernilai kecil.
- [ ] **Perhitungan:** total pesanan dihitung server dan sesuai (bukan hasil edit browser).
- [ ] **Pembayaran:** catat pembayaran uji → status bayar berubah, kuitansi muncul di `/payments`.
- [ ] **Status cucian:** ubah status pesanan uji (mis. `WASHING` → `READY`) → berhasil, tercatat di
      `/audit`.
- [ ] **Invoice:** terbitkan invoice pesanan uji → **Unduh PDF** berhasil (`application/pdf`),
      tautan publik `/i/<token>` terbuka di jendela incognito **tanpa login**.
- [ ] **Laporan:** `/reports` terbuka dan **Ekspor Excel** menghasilkan file `.xlsx`.
- [ ] **Modul partner:** `/partners` menampilkan data; `/partner-ops` dan `/partner-invoices` hanya
      bisa diakses role yang berhak; PDF invoice partner bisa diunduh.
- [ ] **Portal partner:** login akun partner → `/portal` hanya menampilkan data partner tersebut.
- [ ] **WhatsApp:** `/whatsapp` menampilkan status yang **jujur** — `SIMULATED` bila belum
      dikonfigurasi, `SENT` hanya bila benar-benar terkirim.
- [ ] **Tidak ada kebocoran rahasia:** DevTools → Network/Sources; tidak ada `SESSION_SECRET`,
      `DATABASE_URL`, atau token WhatsApp di response/JS bundle.
- [ ] **Tidak ada error kritis:** console browser bersih; log server tidak menampilkan
      `PrismaClientKnownRequestError` berulang atau `[api] Error`.
- [ ] **Performa dasar:** halaman utama terbuka < 5 detik pada koneksi normal.

#### E.2 Aturan membuat data uji yang aman

1. Gunakan nama yang jelas, mis. pelanggan **"TES DEPLOY — HAPUS"**.
2. Gunakan nominal kecil dan **jangan** mengirim notifikasi WhatsApp ke pelanggan nyata.
3. **Jangan** memakai fitur `VOID` atau "Hapus permanen" pada dokumen nyata.
4. Setelah selesai, bersihkan data uji lewat UI (batalkan pesanan uji, lalu hapus permanen bila
   Owner dan pesanan belum dibayar). Jika pesanan uji sudah dibayar, **jangan** menghapus paksa
   lewat Prisma Studio — gunakan alur refund yang ada atau biarkan sebagai catatan.
5. **Jangan** menjalankan `npm run db:reset`, `db:push`, atau `db:seed` pada database production
   untuk "membersihkan" data uji.

#### E.3 Jika ada yang gagal

- Jangan panik dan **jangan** mengubah database. Kumpulkan bukti: URL, status HTTP, pesan di layar,
  baris log server, waktu kejadian.
- Cocokkan dengan Bagian 10 (troubleshooting) sebelum mengambil tindakan.
- Jika menyangkut data (mis. pesanan tidak tersimpan), hentikan pengujian dan backup dulu.

---

### 6F. Alternatif: Vercel + Neon (langkah ringkas, terpisah)

> Jalankan **hanya** jika Anda memilih alternatif ini. Jangan mencampur dengan langkah Railway.

1. **Database (Neon):** buat project di <https://neon.com> → salin **Pooled connection** (host
   mengandung `-pooler`) dan **Direct connection**.
2. **Migrasi:** jalankan dari laptop memakai **direct** URL (pola `.env.production.local` di B5),
   karena `schema.prisma` belum punya `directUrl`:

   ```powershell
   $env:DATABASE_URL = "<DIRECT_CONNECTION_STRING>"
   npx prisma migrate status
   npx prisma migrate deploy
   ```

3. **Import repo ke Vercel:** <https://vercel.com/new> → pilih repo → **Framework Preset: Next.js**
   (terdeteksi otomatis) → **Root Directory:** `./`.
4. **Build Command:** `npm run build` (tetap memakai skrip proyek, bukan `next build` saja).
   **Install Command:** default (`npm install`) atau `npm ci`.
5. **Environment Variables** (Project → Settings → Environment Variables, untuk _Production_ dan
   _Preview_): `DATABASE_URL` (pakai **pooled**), `SESSION_SECRET`, `APP_URL`.
6. **Deploy** → periksa **Build Logs** dan **Runtime/Function Logs**.
7. **Domain:** Settings → Domains → tambahkan domain; HTTPS otomatis.
8. **Keterbatasan yang harus diterima:** `rateLimit()` in-memory tidak konsisten antar-instance;
   koneksi DB wajib pooled (tambahkan parameter sesuai dokumentasi Prisma 6 + Neon); migrasi harus
   memakai koneksi direct; periksa ketentuan paket Hobby (non-komersial).

---

### 6G. Alternatif tanpa Git: deploy langsung dengan Railway CLI

> Berguna bila Anda belum ingin memakai GitHub. Tetap **butuh akun Railway**.

1. Pasang CLI (Windows, via npm):

   ```powershell
   npm install -g @railway/cli
   railway --version
   ```

2. Login dan buat/link project:

   ```powershell
   railway login
   railway init
   ```

3. Tambahkan PostgreSQL dari dashboard (B.1), lalu hubungkan variabel (B.4).
4. Deploy dari folder lokal:

   ```powershell
   railway up
   ```

5. Jalankan migrasi sekali terhadap environment service:

   ```powershell
   railway run npx prisma migrate deploy
   ```

6. Buat domain: **Settings → Networking → Generate Domain** (C.7).

**Peringatan:** `railway up` mengunggah isi folder proyek. Pastikan `.gitignore`/`.railwayignore`
mengecualikan `.env`, `node_modules`, `.next`, dan `backups/`. Periksa daftar file yang terunggah di
log CLI. Jika ragu, gunakan metode Git (6A.8) yang lebih mudah diaudit.

---

## Bagian 7: Domain dan HTTPS

**Tujuan:** membuat aplikasi dapat diakses lewat alamat milik Anda sendiri, dengan HTTPS.

> Bagian ini **opsional**. Tanpa domain, aplikasi tetap berjalan di domain bawaan Railway
> (`*.up.railway.app`) dengan HTTPS. Jangan mengerjakan bagian ini sebelum aplikasi berhasil online
> (Bagian 6E lolos).

### 7.1 Tiga hal yang berbeda

| Istilah      | Arti                                    | Contoh                     |
| ------------ | --------------------------------------- | -------------------------- |
| **Domain**   | Nama alamat yang Anda sewa di registrar | `bunalaundry.id`           |
| **Hosting**  | Tempat aplikasi (kode) berjalan         | service Railway            |
| **Database** | Tempat data disimpan                    | service PostgreSQL Railway |

Domain **hanya** mengarahkan pengunjung ke hosting. Membeli domain **tidak** memindahkan data, dan
mengganti hosting **tidak** otomatis mengubah domain.

### 7.2 Mendapatkan domain

- **Langkah:**
  1. Pilih registrar (mis. Cloudflare Registrar, Namecheap, Niagahoster, Rumahweb, atau registrar
     lain yang Anda percaya).
  2. Cari nama domain, lakukan pembelian, dan selesaikan verifikasi email/identitas.
  3. Aktifkan **perpanjangan otomatis** dan **WHOIS privacy** bila tersedia.
- **Verifikasi:** domain muncul di dashboard registrar dengan status aktif.
- **Peringatan:** harga dan kebijakan registrar berbeda-beda dan dapat berubah. Tidak ada angka
  harga yang dipastikan di dokumen ini — periksa halaman resmi registrar.

### 7.3 Menambahkan domain ke Railway

- **Lokasi:** service aplikasi → **Settings → Networking → Custom Domain** (istilah lain:
  _+ Custom Domain_).
- **Langkah:**
  1. Klik **Custom Domain**.
  2. Masukkan domain, mis. `laundry.bunalaundry.id` (subdomain disarankan) atau `bunalaundry.id`.
  3. Railway menampilkan **nilai DNS yang harus dibuat** (target CNAME atau record verifikasi TXT).
     **Salin nilai dari dashboard**, jangan menebak.
- **Hasil yang diharapkan:** domain muncul dengan status _Pending_ sampai DNS terverifikasi.
- **Jika gagal:** jika domain sudah dipakai layanan lain, hapus dulu di sana.

### 7.4 Mengatur DNS sesuai instruksi platform

- **Lokasi:** dashboard registrar/DNS provider (mis. Cloudflare → DNS → Records).
- **Arti jenis record:**

  | Record    | Fungsi                                                  | Kapan dipakai                          |
  | --------- | ------------------------------------------------------- | -------------------------------------- |
  | **A**     | Menghubungkan nama ke alamat IPv4                       | bila platform memberi alamat IP        |
  | **AAAA**  | Menghubungkan nama ke alamat IPv6                       | bila platform memberi alamat IPv6      |
  | **CNAME** | Menghubungkan nama ke nama lain (alias)                 | paling umum untuk `www` atau subdomain |
  | **TXT**   | Teks bebas, dipakai untuk verifikasi kepemilikan domain | bila dashboard meminta verifikasi      |

- **Langkah:**
  1. Di dashboard Railway, catat **persis** tipe record, nama/host, dan nilai/target.
  2. Di DNS provider, buat record dengan tipe dan nilai tersebut.
  3. Untuk apex domain (`bunalaundry.id` tanpa subdomain), gunakan record yang diminta Railway
     (bisa A/AAAA atau CNAME flattening/ALIAS, tergantung provider). Ikuti instruksi dashboard.
  4. **Jangan** mengubah record lain yang sudah ada (mis. MX untuk email) — itu bisa mematikan email
     Anda.
- **Hasil yang diharapkan:** record tersimpan dan statusnya _propagating_.
- **Peringatan:** propagasi DNS bisa memakan waktu (menit hingga beberapa jam). Jangan membuat
  record ganda dengan nama sama.

### 7.5 Menghindari perubahan DNS yang tidak perlu

1. Ubah **hanya** record yang diminta Railway.
2. Jangan menghapus record `MX`, `TXT` verifikasi lain, atau record email.
3. Jangan mengganti nameserver kecuali Anda paham konsekuensinya.
4. Catat nilai lama sebelum mengubah (mis. screenshot kolom record, tanpa data sensitif).
5. Jika memakai Cloudflare, perhatikan mode proxy (awan oranye) — jika verifikasi gagal, coba mode
   DNS-only (awan abu-abu) lalu ulangi.

### 7.6 Memverifikasi domain mengarah ke hosting yang benar

- **Perintah (Windows):**

  ```powershell
  nslookup laundry.bunalaundry.id
  Resolve-DnsName laundry.bunalaundry.id
  ```

- **Hasil yang diharapkan:** hasil resolve menunjuk ke target yang diberikan Railway (bukan IP
  parkir registrar, bukan `127.0.0.1`).
- **Verifikasi dari browser:** buka `https://laundry.bunalaundry.id` → harus menampilkan aplikasi
  yang sama dengan domain `*.up.railway.app`.
- **Jika berbeda:** periksa status domain di Railway (masih _Pending_?) dan pastikan record sudah
  tersimpan.

### 7.7 Memastikan HTTPS aktif

- **Cara kerja:** Railway menyediakan sertifikat TLS otomatis untuk domain yang sudah terverifikasi.
- **Verifikasi:**
  1. Buka `https://<domain>/login` → ikon gembok.
  2. Klik ikon gembok → _Connection is secure_ → sertifikat diterbitkan untuk domain Anda.
  3. Coba `http://<domain>/login` → harus dialihkan ke `https://`.
- **Jika sertifikat belum aktif:**
  - tunggu beberapa menit–jam setelah DNS terverifikasi;
  - pastikan tidak ada record yang bertentangan;
  - di dashboard Railway, cek status domain (mungkin perlu klik **Refresh**/ulangi verifikasi).
- **Peringatan:** jangan memaksa pengguna memakai `http://`. Cookie sesi production ber-flag
  `Secure`, sehingga login **tidak akan** bekerja lewat HTTP.

### 7.8 Menguji domain setelah konfigurasi selesai

1. `https://<domain>/` → dialihkan ke `/login`.
2. Login berhasil dan cookie `buna_session` ber-flag `Secure` (DevTools → Application → Cookies).
3. Buka invoice → salin tautan publik → pastikan berawalan `https://<domain>/i/...`.
4. Perbarui `APP_URL` di Railway menjadi `https://<domain>` (tanpa `/` di akhir) → **redeploy**.
5. Ulangi pengujian singkat 6E.1.

**Jika domain belum dibeli:** lewati seluruh Bagian 7, gunakan domain bawaan Railway, dan pastikan
`APP_URL` diisi domain bawaan tersebut (bukan `localhost`).

---

## Bagian 8: Keamanan Production

> Keamanan **tidak** otomatis karena aplikasi berhasil dibuka. Bagian ini memisahkan
> **(A) yang sudah ada di kode**, **(B) yang wajib Anda lakukan saat deploy**, dan
> **(C) temuan yang masih perlu ditangani**.

### 8.1 Yang sudah diterapkan di kode (terverifikasi)

| Aspek          | Implementasi                                                                                               | Bukti                                     |
| -------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Password       | `scrypt` + salt acak 16 byte, perbandingan `timingSafeEqual`                                               | `src/lib/password.ts`                     |
| Token sesi     | 32 byte acak; yang disimpan di DB hanya **hash SHA-256**                                                   | `src/lib/auth.ts`                         |
| Cookie sesi    | `httpOnly`, `sameSite=lax`, `secure` saat production, `path=/`, umur 7 hari                                | `src/lib/auth.ts`                         |
| Guard halaman  | `requireUser` di layout `src/app/(app)/layout.tsx`; `requireStaff`, `requirePermission` per halaman        | layout + halaman                          |
| Guard API      | **Semua** route kecuali `auth/login` & `auth/logout` memakai `requireApiUser` (diverifikasi satu per satu) | `src/app/api/**/route.ts`                 |
| Scope partner  | `assertPartnerScope` — partner hanya boleh menyentuh `partnerId` miliknya                                  | `src/lib/api.ts`                          |
| CSRF           | `assertSameOrigin` membandingkan `Origin` dengan `Host` pada mutasi                                        | `src/lib/api.ts`                          |
| Validasi input | Zod di semua payload API; `Content-Type` wajib `application/json` (415)                                    | `src/lib/api.ts`, `src/lib/validation.ts` |
| Throttle login | 5 gagal/15 menit → kunci 15 menit per (email + IP), `429` + `Retry-After`, state di DB                     | `src/lib/login-throttle.ts`               |
| Audit          | `AuditLog` untuk login, perubahan data, ekspor laporan, hapus pesanan                                      | `src/lib/audit.ts`                        |
| Harga          | Dihitung ulang di server; tidak mempercayai nilai dari browser                                             | `src/lib/pricing.ts`                      |
| Error API      | Pesan generik `500` untuk klien; detail hanya di log server                                                | `src/lib/api.ts`                          |
| Header         | `poweredByHeader: false` (header `X-Powered-By` dimatikan)                                                 | `next.config.ts`                          |
| Hapus data     | Guard bisnis: hanya Owner, hanya `CANCELLED` tanpa pembayaran/invoice                                      | `src/lib/order-delete.ts`                 |

### 8.2 Yang wajib Anda lakukan saat deploy

- [ ] **`SESSION_SECRET`** diisi acak ≥ 32 karakter dan **berbeda** dari nilai lokal.
- [ ] **Password database** kuat dan tidak dipakai ulang di layanan lain.
- [ ] **`.env` tidak** ter-commit / terunggah (periksa `git status` sebelum commit).
- [ ] **`APP_URL`** memakai `https://` domain final.
- [ ] **HTTPS aktif** sebelum mengumumkan aplikasi ke pengguna (cookie `Secure` butuh HTTPS).
- [ ] **Akun demo dihapus/dinonaktifkan** dan password diganti bila seed pernah dijalankan.
- [ ] **Akses repository** dibatasi (repo private; hanya orang yang perlu).
- [ ] **Akses dashboard hosting** memakai 2FA pada akun GitHub/Railway.
- [ ] **Backup** dijadwalkan dan **diuji restore** (Bagian 12).
- [ ] **Log** diperiksa setelah deploy pertama (tidak ada error berulang).
- [ ] **Akses Prisma Studio ke production** hanya sementara dan ditutup setelah selesai.

### 8.3 Temuan audit yang belum ditangani (jujur, jangan diabaikan)

| #   | Temuan                                                                                                       | Dampak                                                                                         | Rekomendasi (butuh persetujuan bila mengubah kode)                                                     |
| --- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 1   | **Seed membuat akun demo dengan password yang diketahui publik** (`Buna12345!`)                              | Jika seed dijalankan di production, siapa pun yang tahu email demo bisa masuk                  | Jangan seed di production; atau buat seed produksi tanpa akun demo; atau segera ganti/nonaktifkan akun |
| 2   | **Rate limit umum in-memory** (`Map` di `src/lib/api.ts`)                                                    | Di serverless/multi-instance, batas tidak konsisten; restart menghapus counter                 | Andalkan throttle login berbasis DB; tambahkan rate limit di edge/WAF penyedia                         |
| 3   | **IP diambil dari `x-forwarded-for` tanpa verifikasi**                                                       | Bila proxy hanya _menambahkan_ header, klien bisa memalsukan IP dan berputar melewati throttle | Pastikan reverse proxy **menimpa** header; aktifkan proteksi di platform                               |
| 4   | **Tidak ada security header tambahan** (CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`) di `next.config.ts` | Risiko clickjacking/XSS lebih tinggi bila ada celah konten                                     | Tambahkan `headers()` di `next.config.ts` — **perubahan kode**, minta persetujuan                      |
| 5   | **Tautan invoice publik = bearer token tanpa kedaluwarsa**                                                   | Siapa pun yang memegang tautan bisa melihat invoice tersebut selamanya                         | Batasi berbagi tautan; pertimbangkan masa berlaku (perubahan kode)                                     |
| 6   | **`SESSION_SECRET` hanya dipakai untuk tautan invoice** (sesi memakai token acak, bukan secret)              | Rotasi secret membatalkan semua tautan invoice lama; tidak memaksa user logout                 | Rencanakan rotasi; beri tahu pengguna bahwa tautan lama mati                                           |
| 7   | **Tidak ada 2FA** untuk akun staf/Owner                                                                      | Akun dengan password lemah = risiko penuh                                                      | Gunakan password manager + password panjang; pertimbangkan 2FA (belum ada)                             |
| 8   | **Tidak ada monitoring/alert**                                                                               | Insiden tidak diketahui cepat                                                                  | Gunakan log platform + uptime monitor eksternal                                                        |
| 9   | **`npm audit` belum dijalankan** saat audit ini                                                              | Status kerentanan dependency **belum diverifikasi**                                            | Jalankan `npm audit` (read-only) dan tinjau hasilnya sebelum go-live                                   |
| 10  | **`npm run lint` tidak dapat dipakai** (belum ada konfigurasi ESLint)                                        | Sebagian masalah kualitas kode tidak tertangkap otomatis                                       | Tambahkan konfigurasi ESLint (perubahan kode)                                                          |

**Kesimpulan:** fondasi keamanan aplikasi (hash password, token sesi di DB, RBAC, validasi, audit)
sudah ada dan cukup baik untuk skala usaha kecil–menengah. Namun **jangan** menyebut aplikasi "aman
sepenuhnya" selama temuan 1–4 belum ditangani sesuai konteks bisnis Anda.

### 8.4 Data pelanggan dan transaksi

- Data yang disimpan mencakup nama, nomor telepon, alamat, riwayat pesanan, dan nominal pembayaran.
- **Jangan** mengekspor database ke spreadsheet lalu menyimpannya di folder publik/OneDrive bersama.
- Batasi jumlah akun dengan izin `reports.export`, `users.manage`, `settings.manage`, dan
  `orders.delete` (khusus Owner).
- Jika ada permintaan penghapusan data pelanggan: tersedia `DELETE /api/customers/[id]`
  (`deleteCustomer`), tetapi **ditolak (409)** bila pelanggan sudah punya pesanan — pesan dari
  aplikasi menyarankan **menonaktifkan** pelanggan agar riwayat transaksi tetap utuh. Ini keputusan
  desain, bukan bug.

---

## Bagian 9: Fitur Eksternal dan Ketergantungan Khusus

### 9.1 Ringkasan integrasi yang ditemukan

| Integrasi                 | Ditemukan? | Wajib untuk menjalankan aplikasi? | Catatan                                                     |
| ------------------------- | ---------- | --------------------------------- | ----------------------------------------------------------- |
| PostgreSQL                | **Ya**     | **Wajib**                         | Satu-satunya database; semua fitur butuh ini                |
| WhatsApp Cloud API (Meta) | **Ya**     | **Tidak** (opsional)              | Default simulasi; tanpa kredensial aplikasi tetap berfungsi |
| Email (SMTP/API)          | **Tidak**  | —                                 | Tidak ada kode pengiriman email                             |
| Object/file storage       | **Tidak**  | —                                 | Tidak ada upload; logo = URL                                |
| Payment gateway online    | **Tidak**  | —                                 | Pembayaran dicatat manual                                   |
| Scheduler/cron/queue      | **Tidak**  | —                                 | Tidak ada job terjadwal                                     |
| API eksternal lain        | **Tidak**  | —                                 | Hanya `graph.facebook.com` untuk WhatsApp                   |

### 9.2 WhatsApp Cloud API

**1. Apakah wajib?** Tidak. Aplikasi berjalan penuh tanpa WhatsApp. Yang hilang hanya pengiriman
pesan otomatis (status pesanan, invoice, pengingat, invoice partner).

**2. Variabel environment yang diperlukan:**

| Variabel                   | Wajib untuk mengirim? | Keterangan                                  |
| -------------------------- | --------------------- | ------------------------------------------- |
| `WHATSAPP_PHONE_NUMBER_ID` | Ya                    | ID nomor pengirim dari Meta                 |
| `WHATSAPP_ACCESS_TOKEN`    | Ya                    | Token akses (perhatikan masa berlaku token) |
| `WHATSAPP_SIMULATE`        | Ya (harus `false`)    | Jika kosong/`true`, pesan tidak dikirim     |
| `WHATSAPP_SENDER`          | Tidak                 | Hanya untuk pencatatan/identitas pengirim   |

**3. Konfigurasi development vs production:**

- **Development:** biarkan kosong / `WHATSAPP_SIMULATE=true`. Pesan tetap tercatat di
  `NotificationLog` dengan status `SIMULATED` dan isinya bisa diperiksa di `/whatsapp`.
- **Production:** isi kredensial, set `WHATSAPP_SIMULATE=false`, **dan** matikan simulasi di
  `/settings` (`whatsapp.simulate = false`). Ketiga syarat ini diperiksa langsung di
  `src/lib/whatsapp.ts`.

**4. Cara menguji:**

1. Buka `/whatsapp` → periksa status provider (terkonfigurasi / belum).
2. Gunakan tombol **uji kirim** ke nomor Anda sendiri (bukan nomor pelanggan).
3. Buka riwayat notifikasi → lihat status terakhir.
4. Untuk pesanan: buat pesanan uji dengan nomor WhatsApp Anda, lalu ubah statusnya.

**5. Cara membaca error:**

- Riwayat notifikasi menyimpan `status` (`SENT`/`SIMULATED`/`FAILED`/`PENDING`/`SKIPPED`), `error`,
  `attempts`, `providerMessageId`, dan `sentAt`.
- Pesan `Mode simulasi aktif — pesan tidak dikirim ke WhatsApp.` = salah satu syarat simulasi masih
  aktif.
- Pesan `Mode simulasi — kredensial belum diisi (WHATSAPP_...)` = variabel environment kosong.
- Pesan `Nomor WhatsApp tidak valid atau belum diisi.` = nomor penerima tidak lolos format
  `^62\d{7,15}$` (dinormalisasi otomatis dari `08...`).
- Pesan dari Meta (mis. token kedaluwarsa, nomor tidak terdaftar) akan tersimpan di kolom `error`.

**6. Memastikan tidak ada "status sukses palsu":**

- Status `SENT` **hanya** ditulis setelah HTTP response Meta sukses (`response.ok`). Jika gagal,
  status menjadi `FAILED` beserta pesannya.
- Jika simulasi aktif, status **selalu** `SIMULATED` — bukan `SENT`.
- Invoice/pesanan **tetap tersimpan** walau notifikasi gagal. Artinya kegagalan WhatsApp tidak
  membatalkan transaksi; jangan menganggap pesan terkirim hanya karena transaksi berhasil.
- Untuk invoice partner, nomor diambil dari `Partner.phone`; jika kosong, notifikasi `FAILED`
  sementara invoice tetap terbit.

**7. Jika belum dikonfigurasi:**

- Tidak ada tindakan khusus. Jangan mengisi kredensial asal-asalan — API akan menolak dan membuat
  riwayat notifikasi penuh `FAILED`.
- Sampaikan ke pengguna bahwa notifikasi WhatsApp belum aktif (status di `/whatsapp` sudah
  menunjukkannya).

### 9.3 Ketergantungan database (bukan "integrasi eksternal", tetapi wajib)

- Semua halaman dinamis membaca database saat request. Tanpa DB: halaman error `500`, login gagal.
- Migrasi harus dijalankan sebelum aplikasi melayani pengguna (6B.5).
- Backup wajib (Bagian 12) — tidak ada replika otomatis dari aplikasi.

---

## Bagian 10: Pemecahan Masalah

Format tiap butir: **Gejala → Kemungkinan penyebab → Cara memeriksa → Solusi aman → Verifikasi.**
Semua solusi di bawah **tidak** menghapus database dan **tidak** mereset data.

### 10.1 Dependency gagal dipasang

- **Gejala:** `npm ERR! code ERESOLVE`, `ETIMEDOUT`, `EACCES`, atau `node_modules` tidak lengkap.
- **Penyebab:** konflik versi, jaringan/proxy, file terkunci OneDrive/antivirus, cache npm rusak.
- **Periksa:** `npm ls --depth=0`; lihat pesan error lengkap; cek koneksi internet.
- **Solusi aman:** `npm cache verify`; tutup VS Code yang mengunci file; ulangi `npm ci`.
  Jangan langsung `--force` atau menghapus `package-lock.json`.
- **Verifikasi:** `npm ls --depth=0` tidak menampilkan `UNMET DEPENDENCY`.

### 10.2 Versi runtime tidak cocok

- **Gejala:** error sintaks aneh, `Unsupported engine`, atau build gagal di hosting.
- **Penyebab:** Node terlalu tua (mis. 16/18) atau builder memakai versi berbeda dari lokal.
- **Periksa:** `node -v`; di hosting, cari baris `Using Node.js ...` pada build log.
- **Solusi aman:** pasang Node LTS 20/22/24; jika hosting memakai versi tidak sesuai, ajukan
  perubahan `engines.node`/`.nvmrc` (butuh persetujuan karena mengubah file proyek).
- **Verifikasi:** build sukses dan `/login` terbuka.

### 10.3 Port lokal sedang digunakan

- **Gejala:** `Port 3000 is in use`.
- **Periksa:** `Get-NetTCPConnection -LocalPort 3000 -State Listen`.
- **Solusi aman:** hentikan proses lama (`Stop-Process -Id <pid>`), atau jalankan
  `npm run dev -- -p 3010` (lalu sesuaikan `APP_URL`).
- **Verifikasi:** terminal menampilkan `Local: http://localhost:3000` (atau port pilihan Anda).

### 10.4 Environment variable tidak terbaca

- **Gejala:** `SESSION_SECRET belum dikonfigurasi`, `Environment variable not found: DATABASE_URL`,
  WhatsApp selalu `SIMULATED` padahal kredensial sudah diisi.
- **Penyebab:** nama variabel salah, `.env` tidak ada/berada di folder salah, nilai kosong, proses
  belum di-restart, atau variabel disimpan di environment yang salah (Preview vs Production).
- **Periksa:** `Test-Path .env`; cek **nama** variabel; di hosting cek environment target.
- **Solusi aman:** perbaiki `.env`/Variables lalu **restart/redeploy**. Jangan menempelkan nilai
  secret ke terminal.
- **Verifikasi:** buka halaman terkait (mis. `/invoices` untuk secret, `/whatsapp` untuk WhatsApp).

### 10.5 Koneksi database ditolak

- **Gejala:** `P1001: Can't reach database server`, halaman error 500, login gagal.
- **Penyebab:** database belum jalan, host/port salah, firewall, TLS wajib, atau kredensial salah.
- **Periksa (lokal):** `npm run db:status`; (production) status service DB di dashboard.
- **Solusi aman:** nyalakan DB (`npm run db:start` di lokal), perbaiki `DATABASE_URL`, aktifkan
  `sslmode=require` bila diminta penyedia. **Jangan** menghapus database.
- **Verifikasi:** `npx prisma migrate status` bisa membaca database.

### 10.6 Database tidak ditemukan

- **Gejala:** `P1003: Database ... does not exist`, atau `database "buna_laundry" does not exist`.
- **Penyebab:** nama database di URL salah, atau database belum dibuat di penyedia.
- **Periksa:** bandingkan nama database di `DATABASE_URL` dengan yang ada di dashboard.
- **Solusi aman:** buat database baru bila memang belum ada (3.6 / B.1); jangan menimpa yang lama.
- **Verifikasi:** `npx prisma migrate status` menampilkan nama database yang benar.

### 10.7 Migrasi gagal

- **Gejala:** `P3009` (failed migration), `P3018`, atau tabel tidak ada (`P2021`).
- **Penyebab:** migrasi dijalankan pada database yang salah, migrasi terputus, atau database sudah
  berisi objek bentrok.
- **Periksa:** baca pesan lengkap; `npx prisma migrate status`; periksa `prisma/migrations/`.
- **Solusi aman:** **backup dulu**, lalu perbaiki penyebabnya. Jangan `db:reset` di production.
- **Verifikasi:** `Database schema is up to date!` dan aplikasi bisa membaca data.

### 10.8 Build gagal

- **Gejala:** `Failed to compile`, `Type error`, `Module not found`, `EINVAL: readlink ...`.
- **Penyebab:** error TypeScript, dependency hilang, Prisma Client belum digenerate, file `.next`
  terkunci OneDrive.
- **Periksa:** jalankan `npm run typecheck` dan `npm run build` di lokal; baca baris pertama error.
- **Solusi aman:** perbaiki kode; `npm run db:generate`; hapus folder `.next` lalu build ulang.
- **Verifikasi:** build selesai dengan tabel rute dan `.next/BUILD_ID` terbentuk.

### 10.9 TypeScript atau lint error

- **Gejala:** `tsc` gagal; `next lint` menggantung.
- **Penyebab:** tipe tidak sesuai; **konfigurasi ESLint belum ada**.
- **Periksa:** `npm run typecheck` (cepat, tanpa interaksi).
- **Solusi aman:** perbaiki tipe. Untuk lint: jangan pakai `npm run lint` sampai konfigurasi ESLint
  dibuat (perubahan file proyek).
- **Verifikasi:** `npm run typecheck` bersih.

### 10.10 Halaman menghasilkan 404

- **Gejala:** `/dashboard` atau halaman lain menampilkan 404 di production.
- **Penyebab:** URL salah (proyek ini **tidak** punya landing page; `/` redirect), atau deployment
  belum berisi rute tersebut (build lama).
- **Periksa:** cek daftar rute di log build; pastikan deployment memakai commit terbaru (D.5).
- **Solusi aman:** buka URL yang benar; redeploy commit terbaru.
- **Verifikasi:** `/login` → 200; setelah login, `/dashboard` → 200.

### 10.11 Login gagal setelah deployment

- **Gejala:** login tampak berhasil tetapi kembali ke `/login`, atau selalu "email/password salah".
- **Penyebab:** (a) cookie `Secure` tetapi situs diakses lewat `http://`; (b) akun belum ada di
  database production; (c) password berbeda dari lokal; (d) `429` karena throttle; (e) `APP_URL`
  atau domain tidak sesuai.
- **Periksa:** DevTools → Application → Cookies (ada `buna_session`?); status HTTP login di tab
  Network; pesan error di layar.
- **Solusi aman:** akses lewat **https**; pastikan akun production memang ada (buat lewat `/users`
  dari akun Owner yang ada); tunggu bila `429`.
- **Verifikasi:** setelah login, cookie ada dan `/dashboard` terbuka; refresh tidak memantulkan ke
  `/login`.

### 10.12 Route API gagal

- **Gejala:** `401`, `403`, `415`, `422`, atau `500` pada `/api/...`.
- **Penyebab:** sesi tidak ada/kadaluwarsa (`401`), role tidak berhak (`403`), `Content-Type` bukan
  `application/json` (`415`), payload tidak lolos Zod (`422`), error server (`500`).
- **Periksa:** tab Network → status + body `{ error: { message, details } }`; log server.
- **Solusi aman:** login ulang; pakai role yang benar; kirim JSON; perbaiki payload. Jangan
  menonaktifkan validasi.
- **Verifikasi:** status `200` dan data sesuai.

### 10.13 Error 500

- **Gejala:** halaman "Terjadi kesalahan pada server" atau response `500`.
- **Penyebab:** error Prisma (tabel/relasi belum ada), bug kode, atau env tidak lengkap.
- **Periksa:** log server, cari `[api] PrismaClientKnownRequestError` beserta `code` (`P2021`,
  `P2002`, `P2003`, `P2025`).
- **Solusi aman:** jalankan migrasi bila `P2021`; perbaiki data bila `P2002`; jangan mengosongkan
  tabel untuk "menghilangkan" error.
- **Verifikasi:** halaman terbuka dan log tidak lagi menampilkan error yang sama.

### 10.14 Static asset atau gambar tidak muncul

- **Gejala:** CSS/JS tidak termuat, atau logo invoice rusak.
- **Penyebab:** (a) logo di `/settings` berisi URL yang salah/tidak publik; (b) aset `.next/static`
  tidak ikut ter-deploy (build/start tidak sesuai); (c) cache browser.
- **Periksa:** DevTools → Network (404 pada file aset?); buka URL logo langsung di browser.
- **Solusi aman:** perbaiki URL logo (harus bisa diakses publik); pastikan build & start memakai
  `npm run build` + `npm run start`; hard refresh (`Ctrl+F5`).
- **Verifikasi:** tidak ada 404 aset; logo tampil di halaman invoice.

### 10.15 Aplikasi berhasil di-build tetapi tidak dapat dijalankan

- **Gejala:** build sukses, container langsung berhenti / "Application failed to respond".
- **Penyebab:** start command salah, aplikasi tidak listen di `PORT`, atau proses crash saat start
  (env/DB).
- **Periksa:** runtime log; cari `No start command could be found`, `EADDRINUSE`, atau stack trace.
- **Solusi aman:** set start command `npm run start`; jangan hardcode port; lengkapi env.
- **Verifikasi:** log menampilkan server siap dan domain merespons `200` di `/login`.

### 10.16 Hosting tidak dapat terhubung ke database

- **Gejala:** `P1001` hanya di production, padahal lokal normal.
- **Penyebab:** memakai URL internal dari luar jaringan, public proxy belum aktif, TLS, atau
  reference variable tidak tersimpan.
- **Periksa:** host pada `DATABASE_URL` di service aplikasi; status Public Networking.
- **Solusi aman:** gunakan reference variable internal untuk aplikasi; aktifkan public proxy hanya
  untuk migrasi/backup dari laptop.
- **Verifikasi:** `/dashboard` menampilkan data; log tidak ada `P1001`.

### 10.17 Domain belum dapat diakses

- **Gejala:** `DNS_PROBE_FINISHED_NXDOMAIN` atau halaman registrar.
- **Penyebab:** record DNS belum dibuat/salah, propagasi belum selesai, atau domain masih _Pending_
  di hosting.
- **Periksa:** `nslookup <domain>`; status domain di dashboard.
- **Solusi aman:** buat record **persis** seperti yang diminta dashboard; tunggu propagasi; jangan
  membuat record ganda.
- **Verifikasi:** `nslookup` menunjuk target hosting dan halaman terbuka.

### 10.18 HTTPS belum aktif

- **Gejala:** "Not secure", sertifikat tidak valid, atau redirect loop.
- **Penyebab:** sertifikat belum terbit (DNS belum terverifikasi), atau mode proxy CDN salah.
- **Periksa:** klik ikon gembok → lihat penerbit & nama domain; status domain di hosting.
- **Solusi aman:** tunggu penerbitan otomatis; pastikan DNS benar; jangan mematikan HTTPS.
- **Verifikasi:** `https://<domain>/login` tanpa peringatan; `http://` dialihkan ke `https://`.

### 10.19 Integrasi eksternal gagal (WhatsApp)

- **Gejala:** semua notifikasi `FAILED` atau tetap `SIMULATED`.
- **Penyebab:** kredensial kosong/kedaluwarsa, simulasi masih aktif (env **atau** `/settings`),
  nomor penerima tidak valid, atau nomor partner kosong.
- **Periksa:** `/whatsapp` (status + error per baris); pastikan tiga syarat di 9.2 terpenuhi.
- **Solusi aman:** perbaiki kredensial/simulasi; lengkapi nomor; kirim ulang manual (fitur _force_).
- **Verifikasi:** status `SENT` dengan `providerMessageId` terisi untuk nomor uji Anda.

### 10.20 Aplikasi tidak menyimpan data secara permanen

- **Gejala:** data yang baru dibuat hilang setelah beberapa saat / setelah deploy.
- **Penyebab:** `DATABASE_URL` menunjuk database yang berbeda; database gratis penyedia
  dihapus/di-pause; atau Anda sedang melihat database lokal vs production.
- **Periksa:** host & nama database pada `DATABASE_URL`; riwayat service database di dashboard
  (pernah dibuat ulang?); cek data lewat Prisma Studio ke database yang benar.
- **Solusi aman:** tetapkan satu database production dan gunakan **reference variable**; pilih paket
  yang tidak menghapus database; jangan membuat database baru saat deploy.
- **Verifikasi:** buat satu data uji, redeploy, lalu pastikan data masih ada.

---

## Bagian 11: Pembaruan Aplikasi Setelah Online

### 11.1 Alur pembaruan standar (perubahan kode)

1. **Simpan perubahan** di VS Code (`Ctrl+K`, `S`).
2. **Periksa status Git:**

   ```powershell
   git status
   git diff --stat
   ```

3. **Jalankan pemeriksaan lokal** (wajib, jangan dilewati):

   ```powershell
   npm run typecheck
   npm test
   npm run build
   ```

4. **Uji di lokal** untuk perubahan yang menyentuh alur bisnis (`npm run dev`, lihat 3.12).
5. **Commit & push** — **hanya jika Anda setuju** dan memakai metode Git:

   ```powershell
   git add -A
   git status          # pastikan .env tidak ikut
   git commit -m "Deskripsi perubahan"
   git push
   ```

6. **Deployment otomatis** berjalan di Railway (karena terhubung ke branch `main`).
7. **Jika ada perubahan skema database:** lihat 11.3 — pre-deploy command akan menjalankan
   `prisma migrate deploy` (bila sudah diatur di B.5).
8. **Verifikasi hasil deploy:** status Active, log bersih, lalu ulangi pengujian singkat 6E.1.
9. **Jika gagal:** rollback (11.4).

> Dokumentasi ini **tidak** melakukan commit/push. Itu keputusan dan tindakan Anda.

### 11.2 Empat jenis perubahan dan dampaknya

| Jenis perubahan          | Contoh                                            | Perlu commit/push?            | Perlu migrasi? | Perlu redeploy?              | Catatan                          |
| ------------------------ | ------------------------------------------------- | ----------------------------- | -------------- | ---------------------------- | -------------------------------- |
| **Kode biasa**           | ubah tampilan, validasi, teks                     | Ya                            | Tidak          | Otomatis (atau manual)       | paling aman                      |
| **Environment variable** | ganti `APP_URL`, `SESSION_SECRET`, token WhatsApp | Tidak (disimpan di dashboard) | Tidak          | **Ya**                       | restart diperlukan agar terbaca  |
| **Skema database**       | tambah kolom/tabel di `schema.prisma`             | Ya                            | **Ya**         | Ya                           | **wajib backup** sebelum migrasi |
| **Domain / DNS**         | pindah domain, tambah subdomain                   | Tidak                         | Tidak          | Hanya bila `APP_URL` berubah | lihat Bagian 7                   |

### 11.3 Perubahan skema database production (paling berisiko)

1. **Backup dulu** (Bagian 12). Tanpa backup, jangan lanjut.
2. Ubah `prisma/schema.prisma` di lokal.
3. Buat migrasi di lokal (hanya terhadap database **lokal**):

   ```powershell
   npm run db:migrate
   ```

   Perintah ini membuat folder baru di `prisma/migrations/`. **Baca** file SQL yang dihasilkan.

4. Uji di lokal: `npm run db:deploy`, lalu jalankan aplikasi dan uji fitur terkait.
5. Commit folder migrasi **dan** perubahan schema.
6. Push → pre-deploy command menjalankan `npx prisma migrate deploy` di production.
7. Verifikasi: `npx prisma migrate status` (dengan URL production) → up to date; aplikasi berjalan.

**Peringatan:**

- Jangan pernah mengedit migrasi yang **sudah** diterapkan di production.
- Migrasi yang menghapus kolom/tabel bisa menghilangkan data — rencanakan (mis. tambah kolom baru →
  isi data → baru hapus kolom lama pada rilis berikutnya).
- Jangan menjalankan `prisma migrate dev` terhadap database production (perintah ini bisa meminta
  reset).

### 11.4 Rollback jika pembaruan bermasalah

- **Rollback aplikasi (tanpa mengubah data):** di Railway, buka **Deployments** → pilih deployment
  sebelumnya yang sehat → **Redeploy** (istilah lain: _Rollback_).
- **Rollback kode:** `git revert <commit>` lalu push (membuat commit baru; riwayat tetap jelas).
- **Rollback database:** hanya dari backup (Bagian 12). Ini **mengembalikan data** ke titik backup —
  semua transaksi setelah backup akan hilang. Pastikan itu keputusan sadar.
- **Verifikasi setelah rollback:** `/login` → login → `/dashboard` → cek satu transaksi terakhir.

---

## Bagian 12: Backup, Restore, dan Pemulihan

### 12.1 Apa yang perlu di-backup

| Aset                                                                                         | Perlu backup?                      | Cara                                                     |
| -------------------------------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------- |
| **Database PostgreSQL** (pesanan, pembayaran, invoice, partner, pengguna, audit, pengaturan) | **Wajib**                          | `pg_dump` / backup platform                              |
| **Kode sumber**                                                                              | Ya, tetapi **beda** dari backup DB | Git + GitHub (bukan dump database)                       |
| **Environment variables / secret** (`SESSION_SECRET`, token WhatsApp)                        | Ya                                 | simpan di password manager (bukan di repo)               |
| **File upload**                                                                              | Tidak ada                          | aplikasi tidak menyimpan file                            |
| **Logo invoice**                                                                             | Tidak perlu file                   | berupa URL di tabel `Setting` (ikut backup DB)           |
| **Konfigurasi hosting**                                                                      | Sebaiknya                          | catat manual (build/start command, nama env var, domain) |

> **Backup database ≠ backup kode.** Dump database tidak bisa "menghidupkan" aplikasi tanpa kode,
> dan repo kode tidak berisi data pesanan.

### 12.2 Backup database lokal (Windows)

- **Perintah:**

  ```powershell
  npm run db:backup
  ```

- **Yang dilakukan skrip `scripts/backup.ps1` (dibaca dari kode):**
  1. membaca `DATABASE_URL` dari `.env`;
  2. mencari `pg_dump.exe` di `%BUNA_PG_HOME%\bin`, lalu `C:\pgsql\bin`, lalu `PATH`;
  3. menjalankan `pg_dump --format=custom --no-owner --no-privileges` →
     `backups\buna-YYYYMMDD-HHmmss.dump`;
  4. memverifikasi arsip dengan `pg_restore --list`;
  5. menghapus dump lebih tua dari **14 hari** (hanya file `buna-*.dump`);
  6. menulis log ke `backups\backup.log`.
- **Opsi:** `npm run db:backup -- -RetentionDays 30`, `-OutputDir <folder>`, `-SkipVerify`.
- **Hasil yang diharapkan:** baris log `Dump selesai: buna-....dump (x MB, y detik)` dan
  `Verifikasi pg_restore -l: N entri terbaca`.
- **Verifikasi manual:**

  ```powershell
  Get-ChildItem backups\buna-*.dump | Sort-Object LastWriteTime -Descending | Select-Object -First 3
  Get-Content backups\backup.log -Tail 10
  ```

- **Peringatan:** jangan mengandalkan satu salinan di folder OneDrive. Salin ke lokasi lain.

### 12.3 Backup database production

**Pilihan 1 — backup bawaan penyedia (disarankan untuk pemula):**

- Railway: aktifkan fitur **Backups** pada service database (ketersediaan bergantung paket), atau
  gunakan **Point-in-Time Recovery** bila tersedia.
- Periksa di dashboard: service database → _Backups_.

**Pilihan 2 — `pg_dump` manual dari laptop:**

1. Aktifkan **Public Networking** pada service Postgres → dapatkan `DATABASE_PUBLIC_URL`.
2. Set `PGSSLMODE=require` (karena skrip memanggil `pg_dump` dengan host/port terpisah, parameter
   `sslmode` pada URL tidak terbawa).
3. Jalankan dump **tanpa** mengubah `.env` permanen:

   ```powershell
   $env:PGSSLMODE = "require"
   $env:PGHOST     = "<host dari dashboard>"
   $env:PGPORT     = "<port dari dashboard>"
   $env:PGUSER     = "<user dari dashboard>"
   $env:PGPASSWORD = "<password dari dashboard>"
   $env:PGDATABASE = "<nama database dari dashboard>"

   & "C:\pgsql\bin\pg_dump.exe" --format=custom --no-owner --no-privileges `
     --file="backups\prod-$(Get-Date -Format yyyyMMdd-HHmmss).dump"
   ```

   Setelah selesai, **tutup terminal** agar variabel hilang dari sesi.

- **Hasil yang diharapkan:** file `backups\prod-*.dump` berukuran > 0 dan bisa dibaca:

  ```powershell
  & "C:\pgsql\bin\pg_restore.exe" --list "backups\prod-....dump" | Select-Object -First 10
  ```

- **Peringatan:** `pg_dump` lokal (17.x) harus **≥** versi server. Jika server memakai versi lebih
  baru, gunakan tool dari penyedia.

### 12.4 Menyimpan backup dengan aman

1. Simpan **minimal 2 lokasi**: laptop/NAS + cloud storage **pribadi** (bukan repo publik).
2. Enkripsi bila backup berisi data pelanggan (mis. arsip 7-Zip berpassword, atau bucket privat).
3. Beri nama bertanggal; jangan menimpa satu file yang sama.
4. Tetapkan retensi (mis. 14–30 hari harian + 1 bulanan).
5. **Jangan** meng-commit dump ke Git (`.gitignore` sudah mengabaikan `*.dump` dan `backups/`).
6. Catat siapa yang bisa mengakses backup.

### 12.5 Menguji restore (tanpa merusak production)

**Tujuan:** membuktikan backup benar-benar bisa dipulihkan. **Jangan** restore ke database
production yang sedang dipakai.

**Langkah (lokal):**

```powershell
# 1) Buat database uji kosong
& "C:\pgsql\bin\createdb.exe" -h 127.0.0.1 -p 5433 -U postgres buna_laundry_restore

# 2) Restore dump ke database uji
& "C:\pgsql\bin\pg_restore.exe" -h 127.0.0.1 -p 5433 -U postgres `
  -d buna_laundry_restore --no-owner "backups\buna-....dump"

# 3) Periksa isi (contoh jumlah pesanan)
& "C:\pgsql\bin\psql.exe" -h 127.0.0.1 -p 5433 -U postgres `
  -d buna_laundry_restore -c "select count(*) from \"Order\";"
```

- **Hasil yang diharapkan:** `pg_restore` selesai tanpa error fatal dan query mengembalikan jumlah
  baris yang masuk akal.
- **Setelah uji:** hapus database uji agar tidak bingung di kemudian hari:

  ```powershell
  & "C:\pgsql\bin\dropdb.exe" -h 127.0.0.1 -p 5433 -U postgres buna_laundry_restore
  ```

- **Peringatan:** jangan menjalankan `pg_restore` ke database yang sedang dipakai aplikasi
  (koneksi aktif + data bercampur). Jika harus memulihkan production, hentikan aplikasi dulu dan
  ikuti prosedur penyedia.

### 12.6 Jika deployment gagal setelah migrasi

1. **Jangan** langsung restore database. Cek dulu apakah kegagalan berasal dari kode/aplikasi
   (bukan data) → rollback aplikasi (11.4).
2. Jika migrasi **merusak data** (kolom hilang, data terpotong), hentikan aplikasi, backup kondisi
   sekarang (walau rusak, untuk bukti), lalu pulihkan dari backup terakhir **sebelum** migrasi.
3. Setelah restore, jalankan aplikasi versi **sebelum** migrasi (rollback deployment).
4. Dokumentasikan apa yang terjadi dan perbaiki migrasinya di lokal sebelum mencoba lagi.

### 12.7 Data yang tidak tercakup backup database

- `SESSION_SECRET` dan kredensial WhatsApp (ada di environment hosting, **bukan** di database).
  Catatan: mengganti `SESSION_SECRET` **tidak** memaksa pengguna logout (sesi memakai token acak),
  tetapi membuat **tautan invoice lama tidak valid**.
- Konfigurasi hosting (build/start command, domain, healthcheck).
- Riwayat commit kode (gunakan Git).
- File `.env` lokal Anda.

---

## Bagian 13: Perkiraan Biaya dan Pemilihan Paket

> **Harga, kuota, dan kebijakan penyedia dapat berubah kapan saja** dan berbeda menurut wilayah,
> kurs, serta paket. Dokumen ini **tidak** mencantumkan angka pasti. Selalu periksa halaman resmi
> sebelum membeli.

### 13.1 Komponen biaya

| Komponen                      | Wajib/Opsional    | Ada paket gratis?                                 | Dasar perhitungan                          | Tautan resmi                                            |
| ----------------------------- | ----------------- | ------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------- |
| Hosting aplikasi (Railway)    | **Wajib**         | Ada kredit trial; tidak permanen                  | pemakaian CPU/RAM/jam + paket              | <https://railway.com/pricing>                           |
| Database PostgreSQL (Railway) | **Wajib**         | Termasuk dalam project (tetap dihitung pemakaian) | ukuran data + pemakaian                    | <https://railway.com/pricing>                           |
| Domain                        | Opsional          | Tidak (umumnya)                                   | per tahun, tergantung TLD                  | harga di registrar pilihan Anda                         |
| Penyimpanan file              | **Tidak perlu**   | —                                                 | aplikasi tidak menyimpan file              | —                                                       |
| WhatsApp Cloud API            | Opsional          | Ada kuota percakapan gratis (berubah-ubah)        | per percakapan/pesan sesuai kebijakan Meta | <https://developers.facebook.com/docs/whatsapp/pricing> |
| Email transaksional           | **Tidak dipakai** | —                                                 | —                                          | —                                                       |
| Alternatif: Vercel            | Opsional          | Ada paket Hobby (non-komersial)                   | per paket + pemakaian                      | <https://vercel.com/pricing>                            |
| Alternatif: Neon (PostgreSQL) | Opsional          | Ada paket gratis terbatas                         | compute-hours + storage                    | <https://neon.com/pricing>                              |
| Backup/egress tambahan        | Opsional          | —                                                 | volume transfer/backup                     | lihat halaman penyedia                                  |

### 13.2 Cara memilih paket (untuk skala laundry kecil)

1. **Mulai dari yang paling murah yang masih punya backup + HTTPS.** Untuk satu outlet, kebutuhan
   CPU/RAM sangat kecil.
2. **Prioritaskan backup database** di atas kapasitas CPU — kehilangan data jauh lebih mahal.
3. **Perhatikan batas egress** bila Anda sering mengunduh laporan/invoice PDF.
4. **Perhitungkan biaya perpanjangan domain** (bukan hanya tahun pertama).
5. **Jangan memilih paket gratis komersial** untuk aplikasi bisnis bila ketentuannya melarang.
6. **Catat tanggal tagihan** dan aktifkan notifikasi biaya di dashboard penyedia.

### 13.3 Komponen yang biayanya belum dapat dipastikan

- Biaya build/deploy berulang (setiap push memicu build).
- Biaya transfer data bila database diakses lewat public proxy.
- Biaya percakapan WhatsApp (kategori & tarif per negara).
- Pajak/PPN dan biaya kurs kartu.
- Biaya domain premium (nama tertentu lebih mahal).

---

## Bagian 14: Checklist Final

> Checklist ini **tidak** menandai apa pun sebagai selesai. Centang sendiri setelah Anda
> benar-benar menjalankannya.

### A. Localhost

- [ ] Prasyarat terpasang (Node 20+, npm, Git, PostgreSQL 17).
- [ ] Folder `BunaLaundry` terbuka di VS Code dan terminal berada di root.
- [ ] Dependency terpasang sesuai lockfile (`npm ci` atau `npm ls --depth=0` bersih).
- [ ] `.env` lokal tersedia: `DATABASE_URL`, `SESSION_SECRET` (≥32), `APP_URL`.
- [ ] `npm run db:status` → PostgreSQL berjalan di port 5433.
- [ ] `npm run db:deploy` dijalankan dan `npx prisma migrate status` → up to date.
- [ ] Seed dijalankan (bila database baru) dan akun demo bisa login.
- [ ] `npm run dev` berjalan dan `http://localhost:3000` terbuka.
- [ ] Halaman penting dibuka: `/login`, `/dashboard`, `/orders`, `/customers`, `/services`,
      `/payments`, `/invoices`, `/reports`, `/settings`, `/users`, `/audit`, `/portal`.
- [ ] Fitur utama diuji: buat pesanan, catat pembayaran, terbitkan invoice + PDF + tautan publik,
      ubah status, ekspor Excel, modul partner.
- [ ] `npm run typecheck` bersih dan `npm test` → 195 passed.
- [ ] `npm run build` sukses dan `.next/BUILD_ID` terbentuk.

### B. Production

- [ ] Build lokal terakhir sukses (bukti: `.next/BUILD_ID`).
- [ ] Repo GitHub berisi kode **tanpa** `.env` dan **tanpa** `node_modules`.
- [ ] Service PostgreSQL production dibuat dan `DATABASE_URL` terhubung sebagai reference variable.
- [ ] `SESSION_SECRET` production diisi acak (beda dari lokal).
- [ ] `APP_URL` production = `https://<domain>` (bukan localhost).
- [ ] `NODE_ENV` **tidak** diset manual di hosting.
- [ ] Build command = `npm run build`; start command = `npm run start`.
- [ ] Pre-deploy command `npx prisma migrate deploy` dijalankan/berhasil.
- [ ] Deployment berstatus Active dan commit-nya benar (`git log -1 --oneline`).
- [ ] HTTPS aktif pada domain yang dipakai.
- [ ] Login/logout diuji; cookie `buna_session` ber-flag `Secure` + `HttpOnly`.
- [ ] Hak akses diuji (Kasir, Operator, Partner, tanpa login).
- [ ] Operasi database diuji dengan data uji aman (pelanggan + pesanan + pembayaran + invoice).
- [ ] PDF invoice dan tautan publik diuji di production.
- [ ] Ekspor Excel diuji di production.
- [ ] Log build & runtime diperiksa (tanpa `P1001`/`P2021`/error berulang).
- [ ] Akun demo dihapus/dinonaktifkan (bila seed pernah dijalankan).
- [ ] Backup database production direncanakan/diaktifkan.

### C. Pemeliharaan

- [ ] Prosedur backup dipahami dan **diuji restore**-nya.
- [ ] Lokasi penyimpanan backup (2 lokasi) dan retensi ditetapkan.
- [ ] Prosedur pembaruan dipahami (typecheck → test → build → commit → push → verifikasi).
- [ ] Prosedur rollback dipahami (redeploy deployment lama / `git revert`).
- [ ] Perubahan skema database selalu didahului backup.
- [ ] Secret disimpan di password manager dan tidak dibagikan.
- [ ] Log dan monitoring (uptime) dipantau berkala.
- [ ] Integrasi WhatsApp diperiksa bila dipakai (status & error di `/whatsapp`).
- [ ] Dependensi ditinjau berkala (`npm audit`, pembaruan paket).
- [ ] Akses dashboard hosting/GitHub memakai 2FA.

---

## Bagian 15: Format, Konvensi, dan Tautan Resmi

### 15.1 Konvensi penulisan dokumen ini

- **Blok `powershell`** = dijalankan di **Windows PowerShell** (VS Code terminal). Contoh:
  `Get-Content`, `Copy-Item`, `$env:NAMA`.
- **Blok `bash`** = untuk macOS/Linux (hanya muncul bila perbedaannya penting).
- **Blok tanpa label** (mis. isi `npm run build`, `npx prisma migrate deploy`) = nilai yang
  ditempel ke kolom pengaturan hosting, bukan perintah terminal.
- **Blok `env`** = isi file `.env` (placeholder, bukan nilai nyata).
- Placeholder ditulis dengan `<...>` dan **harus** Anda ganti.
- Istilah **BELUM DIKONFIGURASI** / **PERLU DIKONFIRMASI** berarti informasinya tidak dapat
  dipastikan dari isi proyek.
- Setiap tahap utama memakai pola: **Tujuan → Prasyarat → Lokasi → Langkah-langkah → Perintah →
  Hasil yang diharapkan → Verifikasi → Jika gagal → Peringatan**. Bila salah satu bagian tidak
  ditulis pada suatu tahap, artinya memang tidak ada hal khusus yang perlu diperiksa di tahap itu.

### 15.2 Ringkasan perintah yang dipakai proyek ini

| Kebutuhan                       | Perintah              | Sumber                                               |
| ------------------------------- | --------------------- | ---------------------------------------------------- |
| Jalankan development            | `npm run dev`         | `package.json`                                       |
| Build produksi                  | `npm run build`       | `package.json`                                       |
| Jalankan hasil build            | `npm run start`       | `package.json`                                       |
| Cek tipe                        | `npm run typecheck`   | `package.json`                                       |
| Unit test                       | `npm test`            | `package.json`                                       |
| Test watch                      | `npm run test:watch`  | `package.json`                                       |
| Generate Prisma Client          | `npm run db:generate` | `package.json`                                       |
| Migrasi (produksi/berlaku umum) | `npm run db:deploy`   | `package.json`                                       |
| Buat migrasi baru (dev)         | `npm run db:migrate`  | `package.json`                                       |
| Seed data awal                  | `npm run db:seed`     | `package.json`                                       |
| Buka Prisma Studio              | `npm run db:studio`   | `package.json`                                       |
| **DESTRUKTIF** — reset database | `npm run db:reset`    | `package.json` (jangan dipakai di production)        |
| Nyalakan DB lokal               | `npm run db:start`    | `scripts/pg.ps1`                                     |
| Matikan DB lokal                | `npm run db:stop`     | `scripts/pg.ps1`                                     |
| Status DB lokal                 | `npm run db:status`   | `scripts/pg.ps1`                                     |
| Backup DB lokal                 | `npm run db:backup`   | `scripts/backup.ps1`                                 |
| Lint                            | `npm run lint`        | **tidak dapat dipakai** (ESLint belum dikonfigurasi) |

### 15.3 Tautan dokumentasi resmi

| Teknologi/Penyedia           | Tautan                                                                                                       | Untuk apa                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Next.js                      | <https://nextjs.org/docs>                                                                                    | App Router, deployment, `next start`       |
| Prisma ORM                   | <https://www.prisma.io/docs>                                                                                 | Migrasi, `migrate deploy`, connection pool |
| Prisma (PgBouncer)           | <https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections/connection-pool> | pooled connection                          |
| PostgreSQL                   | <https://www.postgresql.org/docs/17/>                                                                        | `pg_dump`, `pg_restore`, peran & hak akses |
| Node.js                      | <https://nodejs.org/en/download>                                                                             | instalasi LTS                              |
| Railway (dokumentasi)        | <https://docs.railway.com>                                                                                   | build/start command, variables, pre-deploy |
| Railway — Next.js + Postgres | <https://docs.railway.com/guides/nextjs>                                                                     | langkah resmi deploy Next.js + Postgres    |
| Railway — build & start      | <https://docs.railway.com/reference/build-and-start-commands>                                                | override command                           |
| Railway — PostgreSQL         | <https://docs.railway.com/guides/postgresql>                                                                 | service database, public networking        |
| Vercel                       | <https://vercel.com/docs/frameworks/nextjs>                                                                  | deploy Next.js (alternatif)                |
| Vercel — project settings    | <https://vercel.com/docs/project-configuration/project-settings>                                             | build command, env var, Node version       |
| Neon                         | <https://neon.com/docs/connect/connect-from-any-app>                                                         | connection string                          |
| Neon — pooling               | <https://neon.com/docs/connect/connection-pooling>                                                           | pooled vs direct                           |
| Neon — Prisma                | <https://neon.com/docs/guides/prisma>                                                                        | `directUrl`, migrasi                       |
| GitHub                       | <https://docs.github.com>                                                                                    | repo, Personal Access Token                |
| Meta WhatsApp Cloud API      | <https://developers.facebook.com/docs/whatsapp/cloud-api>                                                    | kirim pesan, error                         |
| Meta WhatsApp pricing        | <https://developers.facebook.com/docs/whatsapp/pricing>                                                      | biaya percakapan                           |
| Tailwind CSS                 | <https://tailwindcss.com/docs>                                                                               | styling (tidak perlu diubah untuk deploy)  |
| Vitest                       | <https://vitest.dev/guide/>                                                                                  | unit test                                  |
| Zod                          | <https://zod.dev>                                                                                            | validasi payload                           |
| pdf-lib                      | <https://pdf-lib.js.org/>                                                                                    | pembuatan PDF invoice                      |
| exceljs                      | <https://github.com/exceljs/exceljs>                                                                         | ekspor laporan                             |

> Tautan di atas adalah dokumentasi resmi. Antarmuka dan harga dapat berubah; jika sebuah langkah
> di dokumen ini berbeda dengan dokumentasi resmi terbaru, **ikuti dokumentasi resmi** dan
> sesuaikan catatan Anda.

---

## Bagian 16: Asumsi, Keterbatasan, dan Hal yang Belum Diverifikasi

### 16.1 Asumsi yang dipakai dokumen ini

1. Anda mengerjakan proyek di **Windows** dengan VS Code dan PowerShell (sesuai mesin yang diaudit).
2. Database lokal memakai cluster portabel di `C:\pgsql` port **5433** (kondisi nyata saat audit).
3. `.env` lokal sudah ada dan berisi `DATABASE_URL`, `SESSION_SECRET`, `APP_URL` (dikonfirmasi
   ada; nilainya tidak dibaca/ditampilkan).
4. Database lokal sudah dimigrasikan dan di-seed (dikonfirmasi lewat `prisma migrate status`).
5. Anda memakai **Railway** sebagai metode utama; alternatif Vercel + Neon hanya jika dipilih.
6. Anda memiliki hak administratif untuk memasang Node.js/Git di komputer.
7. Repository GitHub akan dibuat **private**.

### 16.2 Keterbatasan aplikasi yang perlu Anda ketahui

| Keterbatasan                                        | Dampak                                                  | Status                                          |
| --------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------- |
| Tidak ada landing page publik                       | `/` selalu redirect ke `/login`                         | Sesuai desain                                   |
| Tidak ada fitur upload file                         | Logo invoice harus berupa URL yang dapat diakses publik | Sesuai desain                                   |
| Tidak ada email transaksional                       | Notifikasi hanya WhatsApp (opsional)                    | Belum ada                                       |
| Tidak ada 2FA                                       | Keamanan bergantung pada kekuatan password              | Belum ada                                       |
| PDF memakai font standar Helvetica (WinAnsi)        | Karakter di luar Latin-1 (emoji, CJK) dibuang           | Diketahui (`pdf-kit.ts`)                        |
| Rate limit umum in-memory                           | Tidak konsisten di multi-instance/serverless            | Diketahui (`src/lib/api.ts`)                    |
| Seed selalu membuat akun demo                       | Tidak cocok untuk production apa adanya                 | **BELUM DIKONFIGURASI** (seed produksi)         |
| Tidak ada monitoring/alert bawaan                   | Insiden hanya terlihat dari log                         | Belum ada                                       |
| Belum ada konfigurasi ESLint                        | `npm run lint` tidak dapat dipakai                      | Belum ada                                       |
| Belum ada backup terjadwal                          | Backup harus dijalankan/dijadwalkan manual              | Belum dikonfigurasi                             |
| Peringatan Prisma: `package.json#prisma` deprecated | Akan berubah di Prisma 7                                | Diketahui (muncul saat `prisma migrate status`) |

### 16.3 Perintah yang BENAR-BENAR dijalankan saat dokumentasi dibuat

| Perintah                    | Hasil                                                     |
| --------------------------- | --------------------------------------------------------- |
| `npm run typecheck`         | Sukses tanpa error                                        |
| `npm test`                  | 12 file, **195 tes lolos**                                |
| `npm run build`             | Sukses (`.next/BUILD_ID` = `OjEWoa_0OcL1ZqoMFEKID`)       |
| `npm run db:status`         | PostgreSQL 17.11 berjalan di `C:\pgsql\data`, port 5433   |
| `npx prisma migrate status` | 5 migrasi, `Database schema is up to date!`               |
| `npm ls --depth=0`          | Semua paket terpasang (next 15.5.28, prisma 6.19.3, dst.) |
| `git status`                | `not a git repository`                                    |
| `node -v` / `npm -v`        | `v24.22.0` / `11.19.1`                                    |

### 16.4 Perintah yang **TIDAK** dijalankan (jangan dianggap terverifikasi)

| Perintah/Langkah                               | Alasan                                              | Cara Anda memverifikasi     |
| ---------------------------------------------- | --------------------------------------------------- | --------------------------- |
| `npm ci`                                       | tidak ingin menghapus `node_modules` saat audit     | jalankan sendiri; lihat 3.3 |
| `npm run db:start` / `db:stop`                 | cluster sudah berjalan                              | jalankan; lihat 2.5         |
| `npm run db:deploy`                            | migrasi sudah diterapkan (tidak ingin menyentuh DB) | jalankan; lihat 3.7         |
| `npm run db:seed`                              | akan menambah data demo                             | jalankan hanya bila perlu   |
| `npm run db:backup`                            | tidak membuat file dump saat audit                  | jalankan; lihat 12.2        |
| `npm run dev` / `npm run start`                | tidak menjalankan server saat audit                 | jalankan; lihat 3.9 / 3.13  |
| `npx prisma studio`                            | tidak membuka GUI                                   | jalankan bila perlu         |
| `npm audit`                                    | tidak dijalankan                                    | jalankan (read-only)        |
| `git init`/`commit`/`push`                     | butuh persetujuan Anda                              | lihat 6A.8                  |
| Deployment ke Railway/Vercel                   | di luar cakupan tugas dokumentasi                   | ikuti Bagian 6              |
| Migrasi via pre-deploy / `DATABASE_PUBLIC_URL` | butuh akun & database production                    | ikuti 6B.5                  |
| Backup/restore database remote                 | butuh database production                           | ikuti 12.3 / 12.5           |
| Pengiriman WhatsApp sungguhan                  | butuh kredensial Meta                               | ikuti 9.2                   |

### 16.5 Informasi yang masih perlu Anda konfirmasi/putuskan

1. **Penyedia hosting final** (Railway vs Vercel+Neon vs VPS) dan **region**.
2. **Domain** yang akan dipakai (atau memakai domain bawaan penyedia).
3. **Kebijakan data**: berapa lama backup disimpan, siapa yang boleh mengaksesnya.
4. **Seed produksi**: apakah akan (a) tidak seed lalu isi manual, (b) seed lalu bersihkan, atau
   (c) meminta dibuatkan seed produksi (perubahan kode).
5. **Versi Node** yang ingin dipatok (butuh perubahan `package.json`/`.nvmrc`).
6. **Security header & 2FA**: apakah akan ditambahkan (perubahan kode).
7. **WhatsApp**: apakah akan diaktifkan sekarang atau nanti.
8. **Zona waktu & mata uang**: diatur di `/settings` (bukan environment variable).
9. **Kebijakan retensi audit log & notifikasi** (belum ada pembersihan otomatis).

### 16.6 Hal yang tidak dapat diverifikasi dari dalam proyek

- Nama menu & alur persis di dashboard Railway/Vercel/Neon **pada saat Anda membacanya**
  (antarmuka berubah; dokumen ini memakai istilah dari dokumentasi resmi saat penulisan).
- Harga, kuota, dan kebijakan paket (berubah-ubah).
- Perilaku builder hosting (versi Node default, deteksi framework).
- Status kerentanan dependency (perlu `npm audit`).
- Apakah database production Anda nanti benar-benar menerima migrasi tanpa error (perlu diuji
  pada environment nyata).
- Apakah kuota WhatsApp Cloud API Anda mencukupi.

---

**Selesai.** Jika ada langkah yang gagal, kembali ke Bagian 10, catat pesan error **tanpa**
menyalin nilai secret, lalu perbaiki satu masalah pada satu waktu.
