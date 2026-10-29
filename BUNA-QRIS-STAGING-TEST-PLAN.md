# BUNA-QRIS-STAGING-TEST-PLAN

**Tanggal:** 2026-10-30
**Branch:** `feature/qris-payment`
**Tujuan:** checklist dan prosedur uji production readiness QRIS di **staging**.

> **Belum dijalankan.** Staging cPanel + database staging **belum tersedia** di lingkungan ini.
> Cluster PostgreSQL lokal berjalan di `127.0.0.1:5433`, tetapi autentikasi gagal dengan kredensial
> `.env` (`password authentication failed`). Karena itu tidak ada klaim E2E yang lulus.
> Dokumen ini adalah prosedur yang harus dieksekusi di staging sebelum GO produksi; panduan
> penyiapan ada di `BUNA-QRIS-STAGING-SETUP.md`.

---

## 0. Guardrail

1. **Jangan memakai database production** untuk pengujian yang mengubah data.
2. Gunakan database staging hasil **clone/snapshot** production atau database staging kosong
   yang di-seed. Jika clone production, anonymize nama/telepon pelanggan.
3. Gunakan nomor WhatsApp admin **uji** (bukan nomor pelanggan nyata) dan mode simulasi
   WhatsApp bila memungkinkan. Jangan mengirim pesan ke pelanggan nyata.
4. Gunakan QRIS GoPay Merchant **uji/sandbox** bila tersedia. Jangan memindai QRIS produksi
   dengan nominal uji.
5. Simpan bukti (screenshot, HTTP status, output SQL, log) di folder terpisah; jangan
   menyalin token asli ke tiket publik.
6. Setelah selesai, hapus pesanan/pembayaran uji atau restore snapshot staging.

---

## 0.1 Status lingkungan (per 2026-10-30)

| Komponen | Status | Bukti |
|---|---|---|
| Staging cPanel/Node.js | **Belum tersedia** | Tidak ada URL staging, `.env.staging`, atau akses cPanel di workspace |
| Database staging terpisah | **Belum tersedia** | Tidak ada kredensial staging; lokal `5433` menolak autentikasi |
| `UPLOAD_DIR` staging | **Belum tersedia** | Belum ada direktori persistent staging |
| Production database | **Tidak disentuh** | Tidak ada koneksi/kredensial production yang dipakai |

Penyiapan lengkap: `BUNA-QRIS-STAGING-SETUP.md`.

### 0.2 Cara mencatat hasil

Setiap baris checklist wajib diisi dengan format yang sama:

1. **Status:** `PASS`, `FAIL`, atau `NOT TESTED` (jangan memakai "OK" tanpa bukti).
2. **Waktu & penguji:** tanggal/jam (zona waktu staging) dan nama.
3. **Lingkungan:** URL staging, commit SHA, dan `UPLOAD_DIR` yang dipakai.
4. **Bukti:** path file screenshot/log/output di folder bukti staging, bukan token asli.
5. **Raw result:** HTTP status/response body yang disensor, output SQL, atau baris log.
6. **Catatan:** jika FAIL, tulis langkah reproduksi dan dugaan penyebab.

Simpan bukti di folder staging di luar aplikasi, mis.
`~/buna-staging-evidence/2026-10-30/` dengan nama `S03-qris-orderno.txt`,
`E10-before.json`, `E10-after.json`, dst. Jangan menyalin token utuh ke tiket/chat publik;
sensor bagian payload/signature.

---

## 1. Konfigurasi staging

| Variabel | Nilai uji |
|---|---|
| `DATABASE_URL` | Database **staging** (bukan production) |
| `APP_URL` | URL staging, mis. `https://staging.domain-anda` |
| `SESSION_SECRET` | 32+ karakter acak khusus staging |
| `TRACKING_TOKEN_SECRET` | 32+ karakter acak khusus staging |
| `TRACKING_TOKEN_SECRET_PREVIOUS` | Kosong (kecuali menguji rotasi) |
| `UPLOAD_DIR` | Path absolut persisten staging, mis. `/home/USER/buna-staging/storage/uploads` |
| `NODE_ENV` | `production` (hasil `npm run build`) |

Jalankan build seperti produksi:

```bash
cd ~/buna-staging
export DATABASE_URL='postgresql://USER:PASS@HOST:5432/buna_staging?schema=public'
export UPLOAD_DIR="$HOME/buna-staging/storage/uploads"
npm ci
npx prisma migrate deploy
npm run build
mkdir -p .next/standalone/.next
cp -r .next/static/. .next/standalone/.next/static/
cp -r public/. .next/standalone/public/
# cPanel Node.js Application root -> ~/buna-staging/.next/standalone
# startup file -> server.js
```

Pastikan `UPLOAD_DIR` ada dan dapat ditulis:

```bash
mkdir -p "$UPLOAD_DIR"
touch "$UPLOAD_DIR/.write-test" && rm "$UPLOAD_DIR/.write-test"
```

---

## 2. Data uji minimum

Buat 5 pesanan **baru** di staging (jangan pakai pesanan pelanggan nyata):

| Kode | Kondisi | Total | Dibayar | Tujuan |
|---|---|---:|---:|---|
| `T1` | Belum bayar | 100.000 | 0 | Alur bayar penuh |
| `T2` | Bayar sebagian | 100.000 | 40.000 | Sisa 60.000 |
| `T3` | Lunas | 75.000 | 75.000 | Panel "Lunas" |
| `T4` | Belum bayar, QRIS nonaktif | 50.000 | 0 | Tidak ada tombol bayar |
| `T5` | Belum bayar, nomor WA admin invalid | 50.000 | 0 | Tombol WA nonaktif |

Catat `orderNo` asli dari database/detail pesanan. Untuk setiap pesanan, ambil tautan
tracking bertoken dari notifikasi WhatsApp atau dari kode (`publicTrackUrl`) di lingkungan
staging. **Jangan** mengarang token.

Query verifikasi awal:

```sql
SELECT "orderNo", "status", "paymentStatus", "total", "paidAmount", "dueAmount"
FROM "Order"
WHERE "orderNo" IN ('<T1>','<T2>','<T3>','<T4>','<T5>')
ORDER BY "orderNo";

SELECT count(*) AS payment_rows
FROM "Payment" p
JOIN "Order" o ON o.id = p."orderId"
WHERE o."orderNo" = '<T1>';
```

---

## 2.1 Pemetaan permintaan ke skenario

| Permintaan | Skenario | Status awal |
|---|---|---|
| 1. Audit seluruh skenario P0 (langkah/expected/cara catat) | Dokumen ini + §0.2 | **PASS (audit dokumen)** |
| 2. Cek environment staging + DB terpisah | §0.1 | **FAIL (belum tersedia)** |
| 3. Panduan setup staging cPanel/Next.js | `BUNA-QRIS-STAGING-SETUP.md` | **PASS (dokumen)** |
| 4. Tidak memakai DB production | §0 guardrail + setup | **PASS (kebijakan)** |
| 5. `UPLOAD_DIR` persistent di luar build | U1–U13, E12–E13 | **NOT TESTED** |
| 6. Link token dari WhatsApp dan nota | E3, E3b, R8 | **PASS (kode)**; tautan nota ditambahkan di footer invoice; E2E NOT TESTED |
| 7. Link lama tetap untuk status | S1–S2, R1–R2 | **PASS (kode/unit)**; E2E NOT TESTED |
| 8. Tombol konfirmasi tidak auto-PAID | E6, E8, E10 | **PASS (kode/unit)**; E2E NOT TESTED |
| 9. Pembayaran parsial & pelunasan | E11a–E11b | **PASS (unit)**; E2E NOT TESTED |
| 10. Backup/restore gambar + redeploy | U10–U13, E12–E13 | **NOT TESTED** |

---

## 3. Checklist keamanan akses publik

| ID | Langkah | Hasil yang diharapkan | Status | Bukti |
|---|---|---|---|---|
| S1 | Buka `/lacak?orderNo=<T1>` (tautan lama, tanpa token) | Status pesanan tampil; **tidak ada** total/dibayar/sisa; ada keterangan rincian pembayaran hanya lewat tautan aman | ☐ | |
| S2 | `GET /api/track?orderNo=<T1>` | 200; JSON **tanpa** `total`, `paidAmount`, `dueAmount`, `outstanding` | ☐ | |
| S3 | `GET /api/qris/info?orderNo=<T1>` | **403**; tidak ada data finansial | ☐ | |
| S4 | Enumerasi: `orderNo` berurutan `...0001` s/d `...0010` ke `/api/qris/info` | **403** untuk semua; tidak ada 200 | ☐ | |
| S5 | Buka `/lacak?t=<token T1>` | 200; status + total 100.000 + sisa 100.000 | ☐ | |
| S6 | `GET /api/qris/info` dengan header `X-Tracking-Token: <token T1>` | 200; nominal sama dengan database | ☐ | |
| S7 | Token dipalsukan (`v1.<payload>.<sig salah>`) + `orderNo=<T1>` | **403**; tidak fallback ke orderNo | ☐ | |
| S8 | Token T1 + `orderNo=<T2>` | **400** "Parameter tautan tidak konsisten" | ☐ | |
| S9 | Header token T1 + query token T2 | **400** | ☐ | |
| S10 | Token T1 kedaluwarsa/rusak (`v1.xxx.yyy`) tanpa orderNo | **403** | ☐ | |
| S11 | Rotasi: set `TRACKING_TOKEN_SECRET_PREVIOUS=<secret lama>`, restart, buka tautan lama | 200 selama secret lama masih ada | ☐ | |
| S12 | Hapus `TRACKING_TOKEN_SECRET_PREVIOUS`, restart, buka tautan lama | **403** | ☐ | |
| S13 | Periksa Application Error Log & access log | Tidak ada token di log aplikasi; token hanya mungkin ada di access log URL awal | ☐ | |
| S14 | Klik "Saya Sudah Bayar" | URL `wa.me` **tidak** memuat token; hanya orderNo + nominal | ☐ | |
| S15 | Periksa tool analytics/pihak ketiga (jika ada) | Tidak ada event yang mengirim token/URL `/lacak?t=` | ☐ | |
| S16 | Buka `/api/qris/info` tanpa parameter | **400** | ☐ | |

### 3.1 Perintah bantu (staging Linux)

```bash
BASE="https://staging.domain-anda"
STAMP="20261030"   # sesuaikan tanggal pesanan uji

# S4 — enumerasi 10 nomor berurutan; simpan hanya status code
for i in $(seq -w 1 10); do
  curl -s -o /dev/null -w "%{http_code} " "$BASE/api/qris/info?orderNo=BL-ORD-$STAMP-00$i"
done; echo

# S13 — hitung kemunculan token di log (jangan mencetak token)
# Ganti path dengan Application Error Log / access log cPanel Anda.
grep -c 't=v1\.' "$HOME/logs/access.log" || true
grep -c 'TRACKING_TOKEN' "$HOME/logs/error.log" || true
```

S15 diperiksa lewat DevTools → Network saat membuka `/lacak?t=...`: pastikan tidak ada request
ke analytics/pihak ketiga yang membawa URL/token. S11/S12 memerlukan restart aplikasi setelah
mengubah `TRACKING_TOKEN_SECRET_PREVIOUS` (lihat `BUNA-QRIS-STAGING-SETUP.md`).

---

## 4. Checklist end-to-end fungsional

| ID | Langkah | Hasil yang diharapkan | Status | Bukti |
|---|---|---|---|---|
| E1 | Login OWNER → Pengaturan → Pembayaran QRIS → centang **Aktifkan** → Simpan | `qris.enabled=true`; halaman publik menganggap QRIS aktif | ☐ | |
| E2 | Unggah QRIS GoPay Merchant (PNG/JPEG/WebP) | Upload sukses; preview tampil; file tersimpan di `UPLOAD_DIR` | ☐ | |
| E3 | Pelanggan membuka tautan tracking bertoken T1 **dari WhatsApp** | Halaman `/lacak?t=...` memuat status T1 | ☐ | |
| E3b | Pelanggan membuka tautan tracking bertoken dari **nota/invoice** | Link token tercetak di footer nota (web/PDF) dan membuka order yang sama | ☐ | |
| E4 | Bandingkan nominal tagihan dengan data pesanan | Total/sisa di panel **sama** dengan DB (`total=100.000`, `paid=0`, `sisa=100.000`) | ☐ | |
| E5 | Pelanggan klik **Bayar Sekarang** | Gambar QRIS tampil; peringatan QRIS statis + nominal yang harus dimasukkan | ☐ | |
| E6 | Pelanggan klik **Saya Sudah Bayar** | Tab WhatsApp terbuka; pesan berisi orderNo, total, nominal; **tidak ada** perubahan status di sistem | ☐ | |
| E7 | Admin memverifikasi pembayaran di GoPay Merchant | Admin melihat dana masuk sesuai nominal (manual, di luar sistem) | ☐ | |
| E8 | Admin mencatat pembayaran di sistem (alur pembayaran yang ada) | `Payment` baru dibuat; `paidAmount` bertambah; status pembayaran dihitung ulang | ☐ | |
| E9 | Pelanggan refresh tautan T1 | Status tagihan menjadi **Lunas**; tombol bayar hilang | ☐ | |
| E10 | Sebelum E8, bandingkan `paymentStatus`/jumlah `Payment` sebelum & sesudah klik WhatsApp | **Tidak ada** pembayaran otomatis; jumlah baris `Payment` tidak berubah | ☐ | |
| E11a | T2 (parsial) buka tautan | Total 100.000, dibayar 40.000, sisa 60.000; tombol bayar tetap ada | ☐ | |
| E11b | T3 (lunas) buka tautan | Kartu **Lunas**; tanpa tombol bayar; total/dibayar benar | ☐ | |
| E11c | T4 (QRIS nonaktif) buka tautan | Tidak ada panel/tombol QRIS; tracking tetap tampil | ☐ | |
| E11d | T5 (nomor WA admin invalid) buka tautan | Tombol WhatsApp nonaktif/tersembunyi; QRIS tetap tampil; tidak ada link mati | ☐ | |
| E11e | Nominal di query/body diubah manual (mis. `?total=1`) | Nominal tetap dari DB; tidak ada efek | ☐ | |
| E12 | Restart aplikasi (cPanel Restart) lalu buka ulang tautan T1 | Status & nominal tetap; gambar QRIS tetap tampil | ☐ | |
| E13 | Redeploy penuh (build + copy static + restart) lalu buka ulang | Data pesanan & gambar QRIS tetap; `UPLOAD_DIR` tidak berubah | ☐ | |

### 4.1 Baseline SQL untuk E6/E8/E9/E10

Jalankan query ini **sebelum** klik WhatsApp (baseline), **setelah** klik WhatsApp (harus sama),
dan **setelah** admin mencatat pembayaran (harus berubah):

```sql
SELECT o."orderNo", o."paymentStatus", o."total", o."paidAmount", o."dueAmount",
       count(p.id) FILTER (WHERE p."type" = 'PAYMENT') AS payment_count
FROM "Order" o
LEFT JOIN "Payment" p ON p."orderId" = o.id
WHERE o."orderNo" = '<T1>'
GROUP BY o.id;
```

Simpan output sebagai `E10-before.txt`, `E10-after-wa.txt`, `E10-after-payment.txt`. Jika
`payment_count`/`paymentStatus` berubah hanya karena klik WhatsApp → **FAIL** (auto-PAID).

---

## 5. Checklist penyimpanan & keamanan upload

| ID | Langkah | Hasil yang diharapkan | Status | Bukti |
|---|---|---|---|---|
| U1 | Unggah PNG valid | 200; file `qris-*.png` di `UPLOAD_DIR` | ☐ | |
| U2 | Unggah JPEG & WebP valid | 200; ekstensi sesuai isi | ☐ | |
| U3 | Unggah file `.png` yang isinya teks/SVG | **415**; file tidak tersimpan | ☐ | |
| U4 | Unggah > 2 MB | **413**; file tidak tersimpan | ☐ | |
| U5 | Unggah MIME `image/gif` atau `image/svg+xml` | **415** | ☐ | |
| U6 | Unggah tanpa sesi admin | **401** | ☐ | |
| U7 | Unggah dengan origin lintas situs | **403** (CSRF) | ☐ | |
| U8 | Akses `/api/qris/..%2F..%2Fpackage.json` | **404** | ☐ | |
| U9 | Akses `/api/qris/qris-tidak-ada.png` | **404** | ☐ | |
| U10 | Restart + redeploy | Gambar tetap tampil (bukan dari folder release) | ☐ | |
| U11 | Backup: `bash scripts/uploads.sh backup` | Arsip `.tar.gz` berisi file QRIS/logo/hero | ☐ | |
| U12 | Restore ke direktori kosong: `bash scripts/uploads.sh restore <arsip>` | File kembali dan tampil setelah restart | ☐ | |
| U13 | Migrasi dari `public/uploads` lama: `bash scripts/uploads.sh migrate` | File lama tersalin ke `UPLOAD_DIR`; tidak menimpa file baru | ☐ | |

### 5.1 Perintah backup/restore (staging Linux)

```bash
export UPLOAD_DIR="$HOME/buna-staging/storage/uploads"
export BACKUP_DIR="$HOME/buna-staging-evidence/uploads-backups"
bash scripts/uploads.sh backup
# catat path arsip yang dicetak, lalu:
bash scripts/uploads.sh restore "$BACKUP_DIR/uploads-YYYYMMDD-HHMMSS.tar.gz"
# migrasi sekali dari lokasi lama (sebelum build menghapusnya):
bash scripts/uploads.sh migrate .next/standalone/public/uploads
```

Untuk U11–U12, uji restore ke **direktori staging kosong** (bukan production) dan restart
aplikasi; pastikan `/api/qris/<nama-file>` mengembalikan `200 image/png`.

---

## 6. Checklist regresi

| ID | Langkah | Hasil yang diharapkan | Status | Bukti |
|---|---|---|---|---|
| R1 | `/api/track?orderNo=<T1>` (lama) | Tetap 200; field lama tetap ada; tanpa nominal | ☐ | |
| R2 | `/lacak` input nomor manual | Status tampil; tanpa panel pembayaran; ada keterangan tautan aman | ☐ | |
| R3 | `/api/track` dengan token valid | 200; orderNo sesuai token | ☐ | |
| R4 | `/api/track` token invalid + orderNo valid | 403; tidak fallback | ☐ | |
| R5 | Upload/hapus logo & hero | Tetap berfungsi dan tersimpan di `UPLOAD_DIR` | ☐ | |
| R6 | Invoice PDF dengan logo | Logo tertanam; PDF valid | ☐ | |
| R7 | Non-OWNER membuka `/settings` | Nomor WA QRIS & token tetap diredaksi | ☐ | |
| R8 | Notifikasi WhatsApp status pesanan | Tetap berfungsi; `tracking_url` bertoken | ☐ | |
| R9 | Tautan tracking dari nota/invoice | Token tercetak di footer nota dan membuka order yang sama | ☐ | |

---

## 7. Bukti yang harus dikumpulkan

- Screenshot: halaman tracking bertoken, panel QRIS, tombol WA, kartu Lunas, pesan error
  token invalid, halaman pengaturan QRIS.
- HTTP status untuk S2–S12, U3–U9.
- Output SQL sebelum/sesudah E6 dan E8 (jumlah `Payment`, `paymentStatus`, `paidAmount`).
- Daftar isi `UPLOAD_DIR` sebelum & sesudah restart/redeploy (`ls -l`).
- Potongan Application Error Log yang menunjukkan **tidak ada token**.
- Hash/arsip backup dan hasil restore.

---

## 8. Kriteria lulus (P0)

Semua harus terpenuhi:

1. S3, S4, S7, S8/S9 lulus: data finansial tidak bisa diakses tanpa token valid; enumerasi
   `orderNo` tidak menghasilkan data.
2. S5/S6 lulus: token valid membuka order yang benar dengan nominal dari DB.
3. E4, E6, E8, E9, E10 lulus: nominal benar, tidak ada auto-PAID, status berubah hanya
   setelah admin mencatat pembayaran.
4. E11a–E11d lulus: parsial, lunas, QRIS nonaktif, nomor WA invalid.
5. U3–U10 lulus: validasi upload & path traversal; gambar bertahan setelah restart/redeploy.
6. R1–R4 lulus: link tracking lama tetap berfungsi tanpa membuka data finansial.
7. Tidak ada token di log aplikasi/analytics/pihak ketiga (S13–S15).

Jika salah satu gagal: **NO-GO**, perbaiki di branch, ulangi dari langkah terkait.