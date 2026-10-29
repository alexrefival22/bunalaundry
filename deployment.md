# Panduan Deploy Buna Laundry ke Hosting cPanel (Node.js + PostgreSQL)

Panduan langkah-demi-langkah untuk men-deploy proyek ini ke **hosting cPanel** yang mendukung
**Node.js** dan **PostgreSQL**, lengkap dengan versi-versi yang benar-benar dipakai proyek.

> **Penting:** panduan ini untuk cPanel yang menyediakan **"Setup Node.js Application"** (Node.js
> Selector/Passenger) **dan PostgreSQL**. cPanel PHP-only (tanpa Node/PostgreSQL) **tidak cocok**
> untuk proyek ini.

---

## 0. Ringkasan & versi yang dipakai

Proyek: Buna Laundry Management System — Next.js 15 (App Router, output **standalone**),
Prisma + PostgreSQL, Tailwind CSS.

| Komponen | Versi yang dipakai | Catatan |
|---|---|---|
| Node.js | **20+** (direkomendasikan 20/22/24) | Terverifikasi di `v24.22.0`, npm `11.19.1`; tidak ada `engines` di `package.json` |
| PostgreSQL | **13+** (ArenHost: 13.23; teruji lokal 17.11) | Prisma 6.19.3 mendukung 9.6–18; 6 migrasi sudah di-commit |
| Next.js | **15.5.28** | `output: "standalone"` |
| React | **19.2.0** | |
| Prisma | **6.19.3** (client + CLI) | `prisma.config.ts` membaca `DATABASE_URL` dari env |
| Tailwind CSS | **3.4.19** | |
| TypeScript | **5.9.x** | |
| Library pendukung | pdf-lib 1.17.1, zod 3.25.76, lucide-react 1.60, date-fns 4.1, exceljs 4.4 | Tanpa `sharp` (gambar memakai `<img>` biasa) |

Build: `npm run build` = `prisma generate && next build` → hasil utama di `.next/standalone/server.js`.

---

## 1. Prasyarat cPanel

Pastikan paket cPanel Anda punya:

1. Menu **Setup Node.js Application** (Node.js Selector / Application Manager).
2. Menu **PostgreSQL Databases**.
3. **Terminal/SSH** aktif (untuk menjalankan `git`, `npm`, `npx prisma`).
4. Domain/subdomain + SSL (cPanel AutoSSL atau Let's Encrypt — sertakan HTTPS).

---

## 2. Buat database PostgreSQL di cPanel

1. cPanel → **PostgreSQL Databases**.
2. Buat **database** (contoh: `bunalaundry`) dan **user** + password.
3. Catat host database (biasanya `localhost` atau `127.0.0.1`, port default 5432).
4. Susun `DATABASE_URL` dengan format:

```
postgresql://USER:PASSWORD@HOST:5432/bunalaundry?schema=public
```

Bila host Anda mewajibkan TLS, tambahkan `&sslmode=require` di akhir.

> **PostgreSQL 13 (ArenHost) aman dipakai.** Migrasi hanya memakai DDL standar
> (`CREATE TABLE`/`INDEX`, `TIMESTAMP(3)`, `DOUBLE PRECISION`, FK/`ON DELETE`), tanpa fitur
> PG 14/15+ seperti `NULLS NOT DISTINCT` atau `gen_random_uuid()`, dan satu-satunya raw query
> hanyalah `SELECT … FOR UPDATE` (didukung di semua versi). Jadi `prisma migrate deploy` terhadap
> database 13 yang kosong berjalan bersih.

---

## 3. Upload kode lewat SSH

```bash
ssh user@host
mkdir -p ~/buna && cd ~/buna
git clone <REPO_URL> .        # atau unggah file proyek via SFTP/File Manager
```

> Simpan aplikasi di folder rumah (mis. `~/buna`), **bukan** langsung di `public_html`.

---

## 4. Install, build, dan migrasi di host

Jalankan berurutan di folder aplikasi:

```bash
cd ~/buna
npm ci                            # install dependensi persis sesuai package-lock.json
npx prisma migrate deploy         # terapkan 6 migrasi ke database cPanel
npm run build                     # = prisma generate && next build → .next/standalone

# salin aset statis ke folder standalone (WAJIB)
mkdir -p .next/standalone/.next
cp -r .next/static/. .next/standalone/.next/static/
cp -r public/. .next/standalone/public/

# jangan membawa secret lokal ke artefak deploy
rm -f .next/standalone/.env .next/standalone/.env.local \
      .next/standalone/.env.production .next/standalone/.env.production.local
```

> `npm run build` juga menjalankan `postbuild` yang menghapus file `.env*` dari folder standalone;
> perintah `rm` di atas adalah lapisan pengaman tambahan.

> **Fallback bila `npm run build` kehabisan memori (OOM):**
> build di komputer lokal, lalu SFTP unggah hasil `.next/standalone`, `.next/static`, dan `public`
> ke `~/buna`, lalu lanjut ke langkah 5.

---

## 5. Setup Node.js Application di cPanel

1. cPanel → **Setup Node.js Application** → **Create Application**.
2. **Application root / working directory** → arahkan ke `~/buna/.next/standalone` (folder hasil build).
   Alternatif: gunakan root repo `~/buna` dengan `server.js` wrapper di root yang memuat
   `.next/standalone/server.js` (lihat `BUNA-STAGING-DEPLOYMENT-PRECHECK.md`).
3. **Application startup file** → `server.js` (entry standalone; ia membaca `PORT` yang disediakan panel).
   - Bila panel Anda memakai "startup command" alih-alih file: isi `node server.js`.
4. **Node.js version** → pilih 20 / 22 / 24.
5. Mode → **Production**.
6. Isi **Environment variables** (lihat bagian 6).
7. Simpan, lalu catat **Application URL** yang diberikan panel.

---

## 6. Environment variables

| Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | ✔ | Dari langkah 2 |
| `SESSION_SECRET` | ✔ | String acak 32+ karakter. Buat: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `APP_URL` | ✔ | `https://domain-anda` (tanpa `/` di akhir) — basis tautan invoice publik |
| `UPLOAD_DIR` | ✔ (produksi) | Path **absolut** di luar folder build, mis. `/home/USER/buna/storage/uploads`. Tanpa ini, build standalone memakai `<root>/storage/uploads` (di luar `.next`) |
| `TRACKING_TOKEN_SECRET` | Disarankan | HMAC khusus token tracking/QRIS. Bila kosong, memakai `SESSION_SECRET`. 32+ karakter acak |
| `TRACKING_TOKEN_SECRET_PREVIOUS` | Opsional | Hanya saat rotasi: nilai secret lama agar tautan lama tetap valid sementara |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | Opsional | Hanya bila memakai provider WhatsApp Cloud API (Meta) |
| `FONNTE_TOKEN`, `WABLAS_TOKEN`, `WABLAS_URL` | Opsional (fallback) | Token/provider/nomor WhatsApp **diisi lewat UI `/settings`** |

> `NODE_ENV` dan mode simulasi WhatsApp **tidak** diatur lewat env (otomatis oleh build / dari Pengaturan).

---

## 7. Verifikasi & checklist pasca-deploy

1. Buka **Application URL** → landing page termuat tanpa error `500`.
2. Buka `/lacak` → halaman lacak pesanan terbuka.
3. Login sebagai OWNER → **ganti password** akun demo `owner@bunalaundry.id` (default `Buna12345!`),
   lalu nonaktifkan/hapus akun demo lain yang tidak diperlukan.
4. `/settings` → lengkapi identitas bisnis, **upload logo**, **upload gambar hero**, set
   **provider + token + nomor WhatsApp**, dan **matikan mode simulasi**.
5. **Whitelist IP server hosting** di dashboard Wablas/gateway WhatsApp (pakai IP keluar server,
   bukan IP lokal).
6. Uji end-to-end: buat pesanan → notifikasi WhatsApp → `/lacak` → export PDF invoice & rekap intake.

---

## 8. Penyimpanan file upload (logo, hero, QRIS)

- Semua unggahan disimpan di direktori persisten yang ditentukan `UPLOAD_DIR`, **di luar**
  `.next/standalone`. Bila `UPLOAD_DIR` kosong dan aplikasi dijalankan dari `.next/standalone`,
  default-nya `<root>/storage/uploads` (tetap di luar folder build).
- Disajikan lewat `/api/logo/[name]`, `/api/hero/[name]`, dan `/api/qris/[name]` (dibaca dari disk).
  Nama file di-whitelist dan path traversal ditolak.
- **Migrasi sekali dari lokasi lama** (sebelum redeploy berikutnya):
  ```bash
  cd ~/buna
  export UPLOAD_DIR="$HOME/buna/storage/uploads"
  bash scripts/uploads.sh migrate .next/standalone/public/uploads
  ```
  File lama tetap bisa dibaca lewat fallback `public/uploads` sampai build berikutnya menghapusnya.
- **Backup & restore**:
  ```bash
  export UPLOAD_DIR="$HOME/buna/storage/uploads"
  export BACKUP_DIR="$HOME/buna/backups/uploads"

  # Backup (buat sebelum deploy/rotasi)
  bash scripts/uploads.sh backup

  # Restore (aplikasi sebaiknya dihentikan sementara)
  bash scripts/uploads.sh restore "$BACKUP_DIR/uploads-YYYYMMDD-HHMMSS.tar.gz"
  ```
  Simpan arsip di luar `~/buna` atau unduh via SFTP agar tidak ikut terhapus.
- Pastikan direktori dapat ditulis proses Node (cPanel → File Manager → permissions, biasanya `755`
  untuk folder dan `644` untuk file, owner user aplikasi).
- **Rotasi token tracking/QRIS:** tautan baru memakai `TRACKING_TOKEN_SECRET`. Jika sebelumnya token
  ditandatangani dengan `SESSION_SECRET`, set `TRACKING_TOKEN_SECRET_PREVIOUS=<SESSION_SECRET lama>`
  selama masa transisi, lalu hapus setelah tautan lama tidak dipakai. Tanpa `_PREVIOUS`, tautan lama
  akan ditolak `403`.

---

## 9. Update / redeploy

> Build **harus dijalankan di host Linux** (bukan upload hasil build dari Windows — engine Prisma
> berbeda platform). Pastikan perubahan sudah di-`commit` & di-`push` sebelum `git pull`.

```bash
ssh user@host
cd ~/buna

# 0. Env yang dibutuhkan saat build/migrate (env cPanel TIDAK otomatis ada di shell SSH)
export DATABASE_URL='postgresql://USER:PASS@localhost:5432/bunalaundry?schema=public'
export UPLOAD_DIR="$HOME/buna/storage/uploads"
export BACKUP_DIR="$HOME/buna/backups/uploads"

# 1. Backup unggahan (logo, hero, QRIS) — runtime, bukan dari git
bash scripts/uploads.sh backup

# 2. Ambil perubahan kode
git pull

# 3. Install dependensi persis sesuai package-lock.json
npm ci

# 4. Terapkan migrasi (LEWATI bila tidak ada migrasi baru)
npx prisma migrate deploy

# 5. Build (di dalamnya sudah menjalankan `prisma generate`)
npm run build

# 6. Salin static & isi public ke folder standalone (pakai `/.` agar tidak bersarang)
cp -r .next/static/. .next/standalone/.next/static/
cp -r public/. .next/standalone/public/

# 7. Restart aplikasi
# cPanel → Setup Node.js Application → aplikasi Anda → Restart
```

- **Wajib `export DATABASE_URL`** karena `prisma generate` (bagian dari `npm run build`) dan
  `npx prisma migrate deploy` membacanya dari environment; env yang di-set di panel tidak ter-propagasi
  ke shell SSH.
- **Backup `UPLOAD_DIR`** sebelum deploy tetap wajib sebagai jaring pengaman, meski folder upload
  sekarang berada di luar `.next/standalone` dan tidak ikut terhapus oleh build.
- `npx prisma generate` terpisah tidak diperlukan (`npm run build` sudah memanggilnya).
- Jangan memakai `cp -r public .next/standalone/public` tanpa `/.` — folder akan menumpuk menjadi
  `.next/standalone/public/public/`.

---

## 10. Troubleshooting singkat

| Gejala | Kemungkinan penyebab | Solusi |
|---|---|---|
| `500` / halaman blank | `DATABASE_URL` salah / migrasi belum jalan | Cek Application Error Log / Passenger log, jalankan ulang `npx prisma migrate deploy` |
| `prisma migrate` gagal | host/port/`sslmode` salah; user tanpa hak | Sesuaikan `DATABASE_URL` dengan info di cPanel → PostgreSQL Databases |
| Notifikasi WhatsApp `SIMULATED` | Mode simulasi masih aktif | Matikan mode simulasi di `/settings` |
| Notifikasi `fetch failed (ENOTFOUND)` | Subdomain Wablas salah | Isi ulang "URL Server Wablas" di `/settings` sesuai dashboard Wablas |
| Logo/hero/QRIS tidak tampil | `UPLOAD_DIR` salah, tidak dapat ditulis, atau file lama belum dimigrasi | Periksa env & permission, jalankan `bash scripts/uploads.sh migrate`, lalu restart |
| QRIS terbuka tapi tanpa rincian pembayaran | Pelanggan memakai link lama tanpa token (`?orderNo=`) | Kirim ulang tautan dari WhatsApp/notifikasi; rincian pembayaran wajib token |