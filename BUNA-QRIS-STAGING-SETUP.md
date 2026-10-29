# BUNA-QRIS-STAGING-SETUP

**Tanggal:** 2026-10-30
**Tujuan:** menyiapkan staging cPanel/Next.js yang **terpisah dari production** untuk menjalankan
`BUNA-QRIS-STAGING-TEST-PLAN.md`.

> **Jangan menyentuh production.** Jangan memakai `DATABASE_URL` production, folder upload
> production, nomor WhatsApp pelanggan nyata, atau QRIS production untuk pengujian.

---

## 1. Yang harus disiapkan

| Komponen | Rekomendasi staging |
|---|---|
| Subdomain | `staging.domain-anda` + SSL (AutoSSL/Let's Encrypt) |
| Aplikasi | cPanel **Setup Node.js Application**, Node 20/22/24, mode production |
| Folder aplikasi | `~/buna-staging` (bukan `public_html`) |
| Folder build | `~/buna-staging/.next/standalone` |
| Database | PostgreSQL **terpisah**, mis. `buna_staging` + user khusus staging |
| Upload persisten | `~/buna-staging/storage/uploads` (di luar `.next`) |
| Bukti uji | `~/buna-staging-evidence/` |
| WhatsApp | Nomor uji / mode simulasi; **bukan** pelanggan nyata |
| QRIS | Gambar QRIS uji/GoPay Merchant sandbox bila tersedia |

Minimal resource: 1 vCPU, 1 GB RAM, 10 GB disk, PostgreSQL 13+ (lihat `hosting-requirements.md`).

---

## 2. Buat database staging (cPanel)

1. cPanel → **PostgreSQL Databases**.
2. Buat database `buna_staging` (nama aktual bisa berprefix user cPanel).
3. Buat user khusus staging dengan password kuat; beri hak hanya ke database staging.
4. Catat host/port. Susun URL:

```text
postgresql://STAGING_USER:STAGING_PASSWORD@HOST:5432/STAGING_DB?schema=public
```

**Jangan** memakai database production. Jika ingin data realistis, buat clone/snapshot
production terpisah, lalu **anonymize** nama/telepon/email pelanggan sebelum dipakai.

Verifikasi koneksi hanya ke staging:

```bash
export DATABASE_URL='postgresql://STAGING_USER:STAGING_PASSWORD@HOST:5432/STAGING_DB?schema=public'
npx prisma migrate deploy
psql "$DATABASE_URL" -c 'select current_database(), current_user;'
```

`current_database()` harus nama staging, bukan production.

---

## 3. Siapkan kode & build

```bash
ssh user@host
mkdir -p ~/buna-staging
cd ~/buna-staging
git clone <REPO_URL> .
git checkout feature/qris-payment

export DATABASE_URL='postgresql://STAGING_USER:STAGING_PASSWORD@HOST:5432/STAGING_DB?schema=public'
export UPLOAD_DIR="$HOME/buna-staging/storage/uploads"

npm ci
npx prisma migrate deploy
npm run build

mkdir -p .next/standalone/.next
cp -r .next/static/. .next/standalone/.next/static/
cp -r public/. .next/standalone/public/
mkdir -p "$UPLOAD_DIR"
```

Catat commit SHA untuk laporan:

```bash
git rev-parse HEAD
```

> Build harus dijalankan di host Linux. Jangan mengunggah hasil build Windows.

---

## 4. Buat Node.js Application di cPanel

1. cPanel → **Setup Node.js Application** → **Create Application**.
2. **Application root**: `~/buna-staging/.next/standalone`.
   Alternatif: `~/buna-staging` dengan `server.js` wrapper di root (memuat `.next/standalone/server.js`).
3. **Application startup file**: `server.js`.
4. **Node.js version**: 20 / 22 / 24.
5. **Application URL**: subdomain staging.
6. **Environment variables** (cPanel UI atau `.env` yang dibaca proses):

```text
DATABASE_URL=postgresql://STAGING_USER:STAGING_PASSWORD@HOST:5432/STAGING_DB?schema=public
APP_URL=https://staging.domain-anda
SESSION_SECRET=<32+ karakter acak khusus staging>
TRACKING_TOKEN_SECRET=<32+ karakter acak khusus staging>
TRACKING_TOKEN_SECRET_PREVIOUS=
UPLOAD_DIR=/home/USER/buna-staging/storage/uploads
NODE_ENV=production
```

7. Simpan lalu **Restart** aplikasi.
8. Jalankan preflight dari root repo (bukan dari `.next/standalone`):
   ```bash
   node scripts/staging-preflight.mjs
   ```
   Preflight memeriksa target DB, `APP_URL`, `UPLOAD_DIR`, kredensial WhatsApp, dan artefak build.
9. Pastikan `UPLOAD_DIR` dapat ditulis:

```bash
mkdir -p "$UPLOAD_DIR"
touch "$UPLOAD_DIR/.write-test" && rm "$UPLOAD_DIR/.write-test"
```

---

## 5. Isolasi dari production

Checklist sebelum menguji:

- [ ] `DATABASE_URL` menunjuk database staging (cek `current_database()`).
- [ ] Folder aplikasi staging `~/buna-staging`, bukan production.
- [ ] `UPLOAD_DIR` staging unik dan **di luar** `.next/standalone`.
- [ ] `SESSION_SECRET` dan `TRACKING_TOKEN_SECRET` berbeda dari production.
- [ ] `APP_URL` staging, bukan domain production.
- [ ] WhatsApp memakai nomor uji/simulasi; tidak ada pelanggan nyata.
- [ ] QRIS yang diunggah adalah gambar uji, bukan QRIS production.
- [ ] Tidak ada akses shell/cPanel production yang dipakai untuk uji.
- [ ] Backup staging dibuat sebelum uji yang mengubah data.

Jika salah satu tidak terpenuhi, **hentikan** dan perbaiki konfigurasi.

---

## 6. Siapkan data uji

Buat 5 pesanan baru di staging (detail di `BUNA-QRIS-STAGING-TEST-PLAN.md` §2):

- T1 belum bayar 100.000
- T2 parsial 100.000/40.000
- T3 lunas 75.000
- T4 QRIS nonaktif
- T5 nomor WA admin invalid

Gunakan pelanggan fiktif. Jangan memakai pelanggan production.

---

## 7. Aktifkan QRIS di staging

1. Login OWNER staging.
2. **Pengaturan → Pembayaran QRIS**.
3. Unggah gambar QRIS uji (PNG/JPEG/WebP).
4. Isi nama merchant uji + nomor WhatsApp admin uji.
5. Centang **Aktifkan** → Simpan.
6. Verifikasi file tersimpan:

```bash
ls -l "$UPLOAD_DIR" | grep qris-
```

---

## 8. Smoke test setelah restart

```bash
BASE="https://staging.domain-anda"
curl -s -o /dev/null -w "%{http_code}\n" "$BASE/lacak"
curl -s -o /dev/null -w "%{http_code}\n" "$BASE/api/qris/info?orderNo=BL-ORD-..."
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$BASE/api/settings/qris"
```

Harapan: `/lacak` 200; `orderNo` tanpa token 403; upload tanpa sesi 401.

---

## 9. Backup/restore staging

```bash
export UPLOAD_DIR="$HOME/buna-staging/storage/uploads"
export BACKUP_DIR="$HOME/buna-staging-evidence/uploads-backups"
bash scripts/uploads.sh backup

# salin arsip keluar server (contoh)
scp "$BACKUP_DIR"/uploads-*.tar.gz user@backup-host:~/buna-staging-backups/
```

Restore hanya ke direktori staging kosong, lalu restart aplikasi:

```bash
bash scripts/uploads.sh restore "$BACKUP_DIR/uploads-YYYYMMDD-HHMMSS.tar.gz"
```

Backup database staging:

```bash
pg_dump "$DATABASE_URL" > ~/buna-staging-evidence/buna_staging-$(date +%Y%m%d).sql
```

---

## 10. Setelah pengujian

1. Simpan bukti di `~/buna-staging-evidence/`.
2. Hapus pesanan/pembayaran uji atau restore snapshot staging.
3. Hentikan aplikasi staging bila tidak dipakai.
4. Jangan menyalin `.env` staging atau token ke repository/tiket publik.
5. Laporkan PASS/FAIL/NOT TESTED ke `BUNA-QRIS-STAGING-VALIDATION.md`.

---

## 11. Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| 500 semua halaman | `DATABASE_URL` salah/migrasi belum jalan | Cek env staging, `npx prisma migrate deploy` |
| `password authentication failed` | Kredensial DB salah | Perbaiki user/password staging; jangan pakai production |
| Gambar 404 setelah upload | `UPLOAD_DIR` salah/tidak writable | Cek env, permission, `ls -l` |
| Gambar hilang setelah redeploy | `UPLOAD_DIR` masih di dalam `.next` | Pindahkan ke luar build, migrasikan file |
| Token 403 padahal link baru | Secret berubah tanpa `_PREVIOUS` | Set `TRACKING_TOKEN_SECRET_PREVIOUS` ke secret lama, restart |
| `next start does not work with standalone` | Menjalankan `next start` | Gunakan `node .next/standalone/server.js` |