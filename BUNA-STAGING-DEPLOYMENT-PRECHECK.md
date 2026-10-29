# BUNA-STAGING-DEPLOYMENT-PRECHECK

**Tanggal:** 2026-10-30
**Branch:** `feature/qris-payment`
**Status:** audit selesai · **branch fitur sudah di-commit & di-push** · **belum ada migration/deploy staging** · **production tidak disentuh**

**Commit fitur:** `b64af74c9eb7d8b16c40a3d80aeeb2a28bc2e7c9`
**Remote:** `origin/feature/qris-payment`

---

## 1. Ringkasan eksekutif

Staging `https://staging.bunalaundry.com` **sudah reachable** dan menjalankan **Node.js 22.23.4**
(terlihat dari respons server), tetapi saat ini **belum menjalankan aplikasi Buna**:

```text
GET /                  -> 200 text/plain "It works!"
GET /lacak             -> 200 text/plain "It works!"
GET /api/qris/info     -> 200 text/plain "It works!"
```

Artinya Application Root/startup masih menunjuk ke aplikasi contoh/default cPanel, atau build Buna
belum ada/dipasang. Ini **blocker utama** sebelum staging bisa dipakai E2E.

Audit source, env, build, Prisma, dan side effect eksternal selesai. Saya juga menambahkan:

- `server.js` wrapper di root repo agar Application Root `buna-staging` + startup `server.js`
  memuat `.next/standalone/server.js` dengan benar.
- `scripts/staging-preflight.mjs` untuk memeriksa env, target DB, upload dir, dan artefak build
  tanpa mencetak password.

**Rekomendasi: NO-GO untuk migration/deploy staging saat ini.** Setelah blocker di §11
diselesaikan dan preflight PASS, deployment staging dapat dilanjutkan (GO kondisional).

Quality gate kode terakhir di branch: `tsc` bersih, **306/306 test lulus**, production build sukses.
Audit ini tidak menjalankan migration, deploy staging, atau menyentuh database production.

---

## 2. Environment variables yang benar-benar dibaca source

Nama saja — **tidak ada nilai rahasia** yang dicetak.

### 2.1 Wajib runtime / aplikasi

| Variabel | Wajib | Fungsi | Catatan staging |
|---|---|---|---|
| `DATABASE_URL` | **Ya** | Koneksi Prisma/PostgreSQL | Harus `bunalaun_staging`, user `bunalaun_stage` |
| `SESSION_SECRET` | **Ya** | HMAC tautan invoice; fallback HMAC tracking jika `TRACKING_TOKEN_SECRET` kosong | Minimal 16 karakter; gunakan 32+ acak **khusus staging** |
| `APP_URL` | **Ya** | Basis URL invoice/tracking/nota | `https://staging.bunalaundry.com` (tanpa slash) |
| `UPLOAD_DIR` | **Ya (operasional)** | Folder upload persisten QRIS/logo/hero | Path absolut **di luar** `.next/standalone`, khusus staging |
| `NODE_ENV` | **Ya (operasional)** | Mode production, cookie `Secure` | `production`; wrapper `server.js` memaksa ini |

### 2.2 Token tracking / rotasi

| Variabel | Wajib | Fungsi | Catatan staging |
|---|---|---|---|
| `TRACKING_TOKEN_SECRET` | Disarankan | HMAC token tracking/QRIS | Jika kosong, fallback ke `SESSION_SECRET`; gunakan secret terpisah 32+ |
| `TRACKING_TOKEN_SECRET_PREVIOUS` | Opsional | Verifikasi token lama saat rotasi | Kosongkan saat staging pertama; isi hanya saat rotasi |

### 2.3 Runtime Next.js / Passenger

| Variabel | Wajib | Fungsi | Catatan |
|---|---|---|---|
| `PORT` | Passenger | Port HTTP standalone | Standalone membaca `PORT`; default 3000 jika tidak ada |
| `HOSTNAME` | Opsional | Bind address | Wrapper memaksa `0.0.0.0` |
| `KEEP_ALIVE_TIMEOUT` | Opsional | Keep-alive standalone | Tidak perlu diubah |
| `NEXT_TELEMETRY_DISABLED` | Opsional | Mematikan telemetri Next | Boleh `1` untuk staging |

### 2.4 Build / Prisma CLI

| Variabel | Wajib | Fungsi | Catatan |
|---|---|---|---|
| `DATABASE_URL` | **Ya** | `prisma generate`/`migrate`/runtime | Sama dengan runtime staging |
| `BUNA_NEXT_DIST_DIR` | **Tidak** | Folder build alternatif (khusus dev Windows) | **Jangan di-set** di staging; gunakan `.next` |
| `NODE_ENV` | Build | Mode build | `production` |

### 2.5 WhatsApp / integrasi eksternal

| Variabel | Dibaca source | Status staging |
|---|---|---|
| `WHATSAPP_PHONE_NUMBER_ID` | Ya (Meta Cloud API) | **Harus kosong/absent** |
| `WHATSAPP_ACCESS_TOKEN` | Ya (Meta Cloud API) | **Harus kosong/absent** |
| `FONNTE_TOKEN` | Ya (fallback Fonnte) | **Harus kosong/absent** |
| `WABLAS_TOKEN` | Ya (fallback Wablas) | **Harus kosong/absent** |
| `WABLAS_URL` | Ya (fallback Wablas) | **Harus kosong/absent** |
| `WHATSAPP_SENDER` | **Tidak** | Tidak dipakai source; hapus bila ada |
| `WHATSAPP_API_VERSION` | **Tidak** | Tidak dipakai source; hapus bila ada |
| `WHATSAPP_TEMPLATE_LANGUAGE` | **Tidak** | Tidak dipakai source; hapus bila ada |
| `WHATSAPP_BUSINESS_NUMBER` | **Tidak** | Tidak dipakai source; hapus bila ada |
| `DEFAULT_TIMEZONE` | **Tidak** | Tidak dipakai source; default hardcoded |
| `DEFAULT_CURRENCY` | **Tidak** | Tidak dipakai source; default hardcoded |

### 2.6 Kesimpulan audit env

- Hanya **4 env wajib runtime**: `DATABASE_URL`, `SESSION_SECRET`, `APP_URL`, `UPLOAD_DIR`.
- Token tracking adalah **secret terpisah yang disarankan**, bukan wajib (fallback ada).
- Semua kredensial WhatsApp harus **tidak ada** di staging; jangan hanya mengandalkan UI.
- Env WhatsApp/opsional yang tidak dibaca source sebaiknya dihapus agar tidak menyesatkan.

---

## 3. Keamanan secret dan reuse production

| Risiko | Aturan staging |
|---|---|
| `.env` production ikut terunggah | **Jangan** unggah `.env`; cPanel Environment Variables adalah sumber tunggal. Preflight FAIL jika `.env` ada |
| `SESSION_SECRET` sama dengan production | Ganti dengan 32+ karakter acak khusus staging |
| `TRACKING_TOKEN_SECRET` sama dengan production | Ganti; jika tidak, token tracking bisa lintas-valid |
| `DATABASE_URL` production | Wajib `bunalaun_staging`; preflight memeriksa nama database |
| `APP_URL` production | Wajib `https://staging.bunalaundry.com`; jika salah, tautan/nota menunjuk production |
| `UPLOAD_DIR` production | Wajib folder staging unik; jika salah, staging bisa menimpa/menampilkan gambar production |
| Token WhatsApp production | Harus absent; fallback env bisa mengirim meski UI kosong |
| `.env` lokal berisi kredensial | Jangan di-commit/copy; `.env` di `.gitignore` |
| `.env` ikut tercopy ke `.next/standalone` | **Ditemukan** di build lokal (ukuran 1722 byte). Hapus dari artefak sebelum deploy; preflight FAIL jika ada |

**Catatan:** saya tidak membaca/mencetak nilai secret dari `.env`. Pemeriksaan hanya pada nama
variabel dan nilai turunan yang disanitasi (host/database/user). File `.next/standalone/.env`
yang ditemukan tidak dibaca/dicetak isinya; hanya keberadaan dan ukurannya yang dicatat.

---

## 4. Jalur efek samping eksternal

### 4.1 WhatsApp (satu-satunya integrasi keluar yang ditemukan)

| Jalur | Pemicu | Efek |
|---|---|---|
| `src/lib/whatsapp.ts` → Meta Graph | Kirim notifikasi/test jika enabled + tidak simulasi + kredensial Meta ada | HTTP POST ke `graph.facebook.com` |
| `src/lib/whatsapp.ts` → Fonnte | Sama, provider Fonnte | HTTP POST ke `api.fonnte.com` |
| `src/lib/whatsapp.ts` → Wablas | Sama, provider Wablas + URL | HTTP POST ke server Wablas |
| `POST /api/notifications/test` | Admin memicu pesan uji | Memanggil `sendWhatsapp` (tetap kena gate) |
| `POST /api/invoices/[id]/send` | Admin mengirim invoice | Memicu notifikasi invoice |
| Notifikasi status pesanan | Aksi status/order | Memicu `sendOrderNotification` |
| Tombol QRIS "Saya Sudah Bayar" | Klik pelanggan di browser | Membuka `wa.me`; **tidak** mengirim dari server |

**Cara menonaktifkan yang benar (bukan sekadar token kosong):**

1. **Hard gate aplikasi:** set `Setting` di database staging:
   ```sql
   INSERT INTO "Setting" (key, value, "updatedAt")
   VALUES ('whatsapp.enabled', 'false', now()),
          ('whatsapp.simulate', 'true', now())
   ON CONFLICT (key) DO UPDATE
   SET value = EXCLUDED.value, "updatedAt" = now();
   ```
   `sendWhatsapp()` dan `sendOrderNotification()` memeriksa `whatsappEnabled` **sebelum**
   provider/fallback. Jadi ini benar-benar memblokir pengiriman.
2. **Tetap kosongkan/hapus** semua kredensial provider env di §2.5. Ini mencegah fallback
   aktif jika suatu saat flag DB diubah.
3. Jangan mengaktifkan mode non-simulasi di `/settings` selama staging.
4. Jangan memanggil `/api/notifications/test` atau tombol kirim invoice sampai pengujian
   WhatsApp eksplisit disetujui.
5. Gunakan pelanggan fiktif dan nomor uji; jangan nomor pelanggan production.

### 4.2 Email

**Tidak ada jalur pengiriman email** di source: tidak ada `nodemailer`, SMTP, SendGrid, Resend,
Mailgun, atau `fetch` ke layanan email. Kolom `business.email` hanya ditampilkan di UI/dokumen.
Tidak ada aksi staging yang diperlukan selain tidak mengisi kredensial email (tidak ada).

### 4.3 Cron / background job

**Tidak ditemukan** cron, `setInterval`, queue worker, Bull/Agenda, atau scheduler di source.
Notifikasi hanya terpicu oleh request admin/perubahan status. Tidak ada job yang perlu dimatikan.

### 4.4 Integrasi lain

- **QRIS:** gambar statis + tombol `wa.me`; tidak ada payment gateway/auto-callback.
- **PDF/Excel:** dibuat in-process; tidak ada layanan eksternal.
- **Next telemetry:** opsional; set `NEXT_TELEMETRY_DISABLED=1` bila ingin mematikan.
- **Prisma/npm:** akses registry hanya saat install/build, bukan runtime bisnis.

---

## 5. Verifikasi `DATABASE_URL` hanya ke staging

Jangan mencetak password. Jalankan preflight dan cek target:

```bash
# 1. Cek nama host/database/user tanpa password
node -e "const u=new URL(process.env.DATABASE_URL); console.log({host:u.hostname,port:u.port||'5432',database:decodeURIComponent(u.pathname.slice(1)),user:u.username})"

# 2. Cek database yang benar-benar terhubung (read-only)
psql "$DATABASE_URL" -tAc "select current_database(), current_user;"
```

Hasil wajib:

```text
bunalaun_staging|bunalaun_stage
```

Jika hasilnya bukan itu, **STOP** dan jangan jalankan migration.

Preflight yang disiapkan:

```bash
# jalankan dari root repo (~/buna-staging), bukan dari folder .next/standalone
node scripts/staging-preflight.mjs
# opsional saat uji lokal:
# node scripts/staging-preflight.mjs --allow-env-file --build-dir=.next-local
```

Preflight akan FAIL jika:

- database bukan `bunalaun_staging`;
- `APP_URL` bukan host staging;
- `UPLOAD_DIR` di dalam `.next`/`.next-local`, atau tidak writable;
- ada kredensial WhatsApp di env;
- `.env` ada di app root;
- artefak standalone/static/public tidak lengkap;
- `server.js` tidak ada di Application Root.

**Belum dijalankan terhadap staging** karena akses cPanel/DB staging tidak tersedia dari sesi ini.
Jalankan preflight di server staging setelah env diisi, sebelum migration.

---

## 6. Build standalone untuk CloudLinux Node 22 + Passenger

### 6.1 Temuan staging saat ini

| Uji | Hasil |
|---|---|
| HTTPS `staging.bunalaundry.com` | 200, LiteSpeed |
| Body | `It works!` + `NodeJS 22.23.4` |
| `/lacak` | 200 `text/plain` (bukan halaman Buna) |
| `/api/qris/info` | 200 `text/plain` (bukan API Buna) |

**Kesimpulan:** Node 22 terpasang dan domain hidup, tetapi aplikasi Buna belum di-mount. Periksa
Application Root/startup dan pastikan build sudah ada.

### 6.2 `server.js` standalone — hasil audit

Generated `.next/standalone/server.js`:

- `process.chdir(__dirname)` → working directory menjadi folder standalone.
- `PORT` dari env, fallback `3000`.
- `HOSTNAME` dari env, fallback `0.0.0.0`.
- Membaca `.next` relatif terhadap folder standalone.

Karena Application Root Anda `buna-staging` (bukan `.next/standalone`), saya menambahkan wrapper
root `server.js`:

```js
const path = require("path");
process.env.NODE_ENV = "production";
process.env.HOSTNAME = "0.0.0.0";
const distDir = process.env.BUNA_NEXT_DIST_DIR || ".next";
require(path.join(__dirname, distDir, "standalone", "server.js"));
```

Wrapper ini sudah diuji lokal dengan `.next-local`:

```text
/lacak -> 200
/api/qris/info -> 400
/api/qris/info?orderNo=... -> 403
```

`node --check server.js` dan `node --check scripts/staging-preflight.mjs` juga PASS. Preflight diuji
dengan nilai sintetis (bukan secret asli) dan menghasilkan GO dengan WARN sebelum disempurnakan.

**Pilihan Application Root cPanel:**

- **A. `buna-staging` + startup `server.js`** → gunakan wrapper root (didukung).
- **B. `buna-staging/.next/standalone` + startup `server.js`** → gunakan generated standalone
  server (tanpa wrapper).

Jangan mencampur: root `buna-staging` **tanpa** wrapper root akan gagal karena tidak ada
`server.js` bawaan di root.

### 6.3 Static assets — wajib disalin

Build standalone **tidak** otomatis menyalin `.next/static` dan `public` ke folder standalone.
Wajib:

```bash
mkdir -p .next/standalone/.next
cp -r .next/static/. .next/standalone/.next/static/
cp -r public/. .next/standalone/public/
```

Tanpa ini halaman bisa 200 tetapi CSS/JS/gambar 404.

### 6.4 Perintah build (setelah approval)

```bash
cd ~/buna-staging
git fetch origin
git checkout feature/qris-payment
git rev-parse HEAD                 # catat commit di laporan

npm ci
npm run build                      # prisma generate + next build

mkdir -p .next/standalone/.next
cp -r .next/static/. .next/standalone/.next/static/
cp -r public/. .next/standalone/public/

# WAJIB: jangan bawa .env lokal ke dalam artefak deploy
rm -f .next/standalone/.env .next/standalone/.env.local \
      .next/standalone/.env.production .next/standalone/.env.production.local
```

`npm run build` juga menjalankan `postbuild` (`scripts/clean-standalone-env.mjs`) yang menghapus
semua file `.env*` dari folder standalone; perintah `rm` di atas tetap dipertahankan sebagai
lapisan kedua.

Catatan:

- Build **harus di Linux** (bukan upload hasil build Windows); Prisma engine berbeda platform.
- Jangan mengatur `BUNA_NEXT_DIST_DIR` di staging.
- Jangan menyalin `public/uploads` lokal berisi gambar demo/production; gunakan `UPLOAD_DIR`
  staging yang kosong/terpisah.
- Node 22.23.4 sudah terkonfirmasi dari respons staging.

---

## 7. Prosedur Prisma migration staging (belum dijalankan)

### 7.1 Prasyarat

- [ ] Preflight PASS.
- [ ] `psql` menunjukkan `bunalaun_staging|bunalaun_stage`.
- [ ] Backup/snapshot staging (walau kosong).
- [ ] Approval eksplisit dari Anda.
- [ ] Tidak ada `.env` yang membayangi env cPanel.

### 7.2 Perintah aman

```bash
cd ~/buna-staging
export DATABASE_URL='postgresql://bunalaun_stage:...@HOST:5432/bunalaun_staging?schema=public'
export UPLOAD_DIR="$HOME/buna-staging/storage/uploads"

node scripts/staging-preflight.mjs

npx prisma migrate status
npx prisma migrate deploy
npx prisma migrate status
```

**Jangan** memakai:

- `prisma migrate dev` (bisa reset/interaktif),
- `prisma db push` (tidak tercatat sebagai migration),
- `prisma migrate reset` (menghapus data).

### 7.3 Setelah migration

Jika memakai seed:

```bash
npm run db:seed
```

Seed membuat user demo (`owner@bunalaundry.id`, password demo) dan setting default. Untuk staging:

1. Ganti password user demo atau buat user staging sendiri.
2. Nonaktifkan WhatsApp di database (SQL §4.1).
3. Pastikan `qris.enabled=false` sebelum test (default).
4. Jangan memakai seed pada database berisi data pelanggan nyata.

### 7.4 Rollback migration

- Staging: restore snapshot database staging; jangan reset production.
- Jangan menjalankan `migrate reset` pada database yang berisi data uji penting.
- Catat migrasi yang sudah diterapkan (`prisma migrate status`).

---

## 8. Prosedur deploy / restart staging

Setelah build dan migration disetujui:

0. Hapus file env dari artefak:
   `rm -f .next/standalone/.env .next/standalone/.env.local .next/standalone/.env.production .next/standalone/.env.production.local`
1. Pastikan Application Root:
   - `~/buna-staging` + startup `server.js` (wrapper root), **atau**
   - `~/buna-staging/.next/standalone` + startup `server.js` (generated).
2. Set cPanel Environment Variables (nama saja; nilai diisi manual):
   `DATABASE_URL`, `APP_URL`, `SESSION_SECRET`, `TRACKING_TOKEN_SECRET`,
   `TRACKING_TOKEN_SECRET_PREVIOUS`, `UPLOAD_DIR`, `NODE_ENV`.
3. Pastikan `UPLOAD_DIR` ada, writable, dan **bukan** folder production.
4. Restart aplikasi dari cPanel.
5. Cek hasil:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://staging.bunalaundry.com/
curl -s -o /dev/null -w '%{http_code}\n' https://staging.bunalaundry.com/lacak
curl -s -o /dev/null -w '%{http_code}\n' https://staging.bunalaundry.com/api/qris/info
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://staging.bunalaundry.com/api/settings/qris
```

Harapan:

```text
/ -> 200 (HTML Buna, bukan "It works!")
/lacak -> 200
/api/qris/info -> 400 (tanpa parameter; bukan 200 text/plain)
POST /api/settings/qris -> 401
```

6. Upload QRIS uji melalui UI, lalu lanjut ke §10.

---

## 9. Rollback staging

1. **Rollback cepat tanpa deploy:** nonaktifkan QRIS dan WhatsApp di `/settings`.
2. **Rollback kode/build:**
   - Simpan build sebelumnya (`.next/standalone` + static + public).
   - `git checkout <commit-staging-sebelumnya>`; build ulang; restart.
   - Jangan menyentuh `UPLOAD_DIR` saat rollback.
3. **Rollback database:**
   - Restore snapshot database staging.
   - Jangan `migrate reset` pada database dengan data yang masih dibutuhkan.
4. **Rollback uploads:** restore arsip `scripts/uploads.sh backup`.
5. Verifikasi `/`, `/lacak`, `/api/qris/info` setelah restart.

Semua rollback hanya untuk staging. Production tidak disentuh dalam prosedur ini.

---

## 10. Pengujian QRIS E2E setelah aplikasi berjalan

Gunakan `BUNA-QRIS-STAGING-TEST-PLAN.md` secara lengkap. Urutan minimum:

1. Preflight PASS + app menampilkan Buna (bukan `It works!`).
2. Buat 5 pesanan uji T1–T5 dengan pelanggan fiktif.
3. Login OWNER → aktifkan QRIS → unggah QRIS uji.
4. Buka tautan token dari WhatsApp/nota; cocokkan total/sisa dengan DB.
5. Klik **Bayar Sekarang** → QRIS tampil; klik **Saya Sudah Bayar** → `wa.me` terbuka.
6. Cek baseline SQL **sebelum/sesudah** klik: tidak ada `Payment`/status berubah.
7. Admin mencatat pembayaran → cek status berubah menjadi lunas/parsial.
8. Uji `orderNo` tanpa token → 403; enumerasi → 403; forged/conflict → 403/400.
9. Uji T2 parsial, T3 lunas, T4 QRIS nonaktif, T5 nomor WA invalid.
10. Restart + redeploy: gambar QRIS/logo/hero tetap tampil dari `UPLOAD_DIR`.
11. Backup/restore `UPLOAD_DIR`; verifikasi hash/file.
12. Catat PASS/FAIL/NOT TESTED + bukti.

**Jangan kirim WhatsApp ke pelanggan nyata.** Gunakan nomor uji/mode simulasi dan QRIS uji.

---

## 11. Blocker sebelum deploy staging

| ID | Blocker | Dampak | Tindakan |
|---|---|---|---|
| B1 | Staging masih menyajikan `It works!` untuk semua path | Aplikasi Buna belum ter-mount | Perbaiki Application Root/startup dan deploy build |
| B2 | ~~`server.js` root wrapper belum di-commit~~ | **RESOLVED** | Sudah masuk commit `b64af74` |
| B3 | ~~File QRIS/route baru masih untracked~~ | **RESOLVED** | Sudah masuk commit `b64af74` |
| B4 | Env cPanel belum diverifikasi dari sisi server | Bisa salah DB/Upload/Secret | Jalankan `scripts/staging-preflight.mjs` di server |
| B5 | `DATABASE_URL` belum diverifikasi ke `bunalaun_staging` | Risiko salah target | Cek `current_database()` sebelum migration |
| B6 | Migration belum disetujui/dijalankan | Skema DB staging belum ada | Minta approval, lalu `prisma migrate deploy` |
| B7 | Belum ada data uji T1–T5/QRIS uji | E2E belum bisa | Seed/buat data uji |
| B8 | Tidak ada akses cPanel dari sesi ini | Tidak bisa restart/verify langsung | Operator staging menjalankan langkah |
| B9 | `.next/standalone/.env` berisi secret lokal ikut build | **MITIGATED** | `postbuild` menghapus `.env*`; preflight FAIL jika masih ada |

---

## 12. Rekomendasi GO/NO-GO

### **NO-GO untuk migration/deploy staging saat ini**

Karena:

1. Staging belum menjalankan aplikasi Buna (`It works!`).
2. Env dan target database staging belum diverifikasi dari server.
3. Migration belum disetujui.
4. Belum ada data uji/QRIS uji.

Catatan: file fitur, `server.js`, dan script preflight sudah di-commit dan di-push ke
`origin/feature/qris-payment` (`b64af74`), jadi server staging dapat mengambil branch tersebut.

### **GO kondisional setelah blocker diselesaikan**

Urutan yang disarankan:

1. Di server staging: `git fetch origin && git checkout feature/qris-payment && git pull --ff-only`.
2. Deploy build staging, perbaiki Application Root/startup, restart.
3. Jalankan preflight di server; pastikan DB `bunalaun_staging`, `UPLOAD_DIR` staging,
   tidak ada kredensial WhatsApp.
4. Setelah Anda menyetujui, jalankan `prisma migrate deploy`.
5. Nonaktifkan WhatsApp di DB, seed/buat data uji.
6. Jalankan E2E `BUNA-QRIS-STAGING-TEST-PLAN.md`.
7. Baru setelah semua PASS, staging layak menjadi kandidat production.

Tidak ada migration, deploy staging, deploy production, merge, atau akses database production
yang dilakukan dalam audit ini.