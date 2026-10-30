# BUNA-QRIS-PRODUCTION-READINESS

**Tanggal:** 2026-10-30
**Branch:** `feature/qris-payment`
**Status:** hardening selesai · **belum di-merge** · **belum di-deploy** · **database production tidak disentuh**

---

## 1. Ringkasan eksekutif

Hardening P0 untuk akses publik QRIS dan penyimpanan gambar selesai di branch. Temuan utama review
(X1: enumerasi nomor pesanan) ditutup untuk **data finansial**: `/api/qris/info` sekarang **wajib
token bertanda tangan**; `orderNo` saja ditolak `403`. Tracking lama tetap berjalan, tetapi hanya
menampilkan status — tanpa total/dibayar/sisa.

Penyimpanan QRIS (dan logo/hero/favicon/PDF) dipindahkan ke direktori persisten yang dapat
dikonfigurasi `UPLOAD_DIR`, dengan fallback baca ke `public/uploads` lama, validasi upload yang sama,
serta prosedur backup/restore.

Quality gate lokal: **TypeScript bersih**, **306 test lulus (23 file)**, **production build sukses**,
dan **runtime smoke** menunjukkan `403/400/401/404` yang diharapkan. **E2E dengan database nyata
belum dijalankan** karena database lokal tidak dapat diakses; checklist staging disiapkan terpisah.

**Rekomendasi akhir: NO-GO untuk deploy produksi sampai checklist staging P0 lulus.**
Kode layak dilanjutkan ke staging; merge ke `main` menunggu persetujuan Anda setelah staging.

---

## 2. Perubahan yang dilakukan

### 2.1 TASK 1 — Akses pembayaran publik

| Perubahan | Detail |
|---|---|
| Token wajib untuk data finansial | `/api/qris/info` hanya menerima token valid (`?t=` atau header `X-Tracking-Token`). `orderNo` saja → **403** tanpa query database |
| Rate limit bukan autentikasi | Rate limit 20/menit/IP tetap ada hanya sebagai proteksi DoS; keputusan otorisasi sepenuhnya dari token |
| Token terikat order | HMAC-SHA256 atas order yang ditandatangani; bukan sekadar nomor pesanan |
| Versioning | Format `v1.<payload>.<signature>`; versi tak dikenal ditolak. Token legacy tanpa versi tetap diverifikasi |
| Rotasi secret | `TRACKING_TOKEN_SECRET` (fallback `SESSION_SECRET`) + `TRACKING_TOKEN_SECRET_PREVIOUS` untuk verifikasi masa transisi. Menghapus `_PREVIOUS` mencabut tautan lama |
| Domain separation | Signature memakai konteks `track:`; token invoice tidak bisa dipakai sebagai token tracking |
| Perbandingan aman | `timingSafeEqual` untuk signature |
| Konflik token + orderNo | Token dan `orderNo` yang berbeda → **400**; tidak memilih salah satu diam-diam |
| Token invalid | Tidak pernah fallback ke `orderNo` → **403** |
| Tracking lama | `/api/track` tetap menerima `?orderNo=`; proyeksi status **tidak berubah** (tanpa angka finansial) |
| Tautan nota | Footer invoice web/PDF memuat tautan tracking bertoken (`publicTrackUrl`), sehingga tautan tersedia dari WhatsApp maupun nota |
| Halaman `/lacak` | Tautan bertoken menampilkan panel pembayaran; input manual/tautan lama hanya status + keterangan bahwa rincian pembayaran butuh tautan aman |
| Kebocoran log | Tidak ada logging URL/token di aplikasi; `Referrer-Policy: no-referrer`; analitik pihak ketiga tidak ada; API mendukung header agar token tidak masuk access log API |
| Cache | Respons `/api/qris/info` memakai `Cache-Control: no-store` |

**Batas yang perlu dipahami:** payload token adalah base64url dari nomor pesanan, **bukan enkripsi**.
Pemegang tautan bisa men-decode nomor pesanan. Token mencegah **pemalsuan dan enumerasi**, bukan
merahasiakan nomor pesanan dari pemegang tautan. Klaim review sebelumnya bahwa tautan "tidak
membocorkan nomor pesanan" tidak akurat dan dikoreksi di sini.

### 2.2 TASK 2 — Penyimpanan gambar persisten

| Perubahan | Detail |
|---|---|
| `src/lib/upload-paths.ts` | Satu sumber path upload: `UPLOAD_DIR` absolut/relatif, default `<root>/storage/uploads` saat berjalan dari `.next/standalone`, fallback `public/uploads` untuk checkout biasa |
| Fallback migrasi | Baca file lama dari `public/uploads`; tulis selalu ke direktori persisten baru |
| Semua aset | QRIS, logo, hero, favicon, dan logo PDF memakai helper yang sama |
| API publik | Kontrak `/api/qris/[name]`, `/api/logo/[name]`, `/api/hero/[name]` tidak berubah |
| Validasi QRIS | Tetap: MIME whitelist, magic bytes, maks 2 MB, nama file acak, whitelist regex, proteksi path traversal |
| Backup/restore | `scripts/uploads.sh backup`, `restore`, `migrate`; prosedur cPanel di `deployment.md` §8 |
| Header keamanan | `X-Content-Type-Options: nosniff` pada endpoint gambar |

Path default tidak lagi bergantung pada folder release ketika aplikasi dijalankan dari
`.next/standalone`. Tetap disarankan mengisi `UPLOAD_DIR` eksplisit di cPanel agar lokasi tidak
bergantung pada cara startup.

### 2.3 TASK 3 — Rencana uji E2E staging

Dibuat `BUNA-QRIS-STAGING-TEST-PLAN.md` berisi:

- guardrail (tanpa database production, tanpa data pelanggan nyata, tanpa pesan nyata),
- konfigurasi staging + `UPLOAD_DIR`,
- 5 data uji (belum bayar, parsial, lunas, QRIS nonaktif, nomor WA invalid),
- checklist keamanan S1–S16 (enumerasi, token invalid/forged/konflik, rotasi, log),
- checklist fungsional E1–E13 (1–12 dari permintaan Anda + regresi restart/redeploy),
- checklist upload U1–U13 dan regresi R1–R8,
- bukti yang harus dikumpulkan dan kriteria lulus P0.

### 2.4 TASK 4 — Quality gate

Lihat §4 untuk hasil yang benar-benar dijalankan.

---

## 3. Keputusan produk yang perlu persetujuan

Persyaratan "link lama tetap berjalan" dan "data finansial wajib token" saling bertentangan untuk
pelanggan yang hanya punya **nomor pesanan**. Implementasi memilih keamanan lebih dulu:

| Opsi | Dampak | Status |
|---|---|---|
| **A. Token wajib untuk rincian pembayaran (dipilih)** | Link lama/manual tetap bisa lacak status, tetapi tidak bisa melihat QRIS/tagihan. Pelanggan harus membuka tautan dari WhatsApp/nota | **Diimplementasikan** |
| B. Admin mengirim ulang tautan aman | Tidak ada perubahan kode; beban operasional admin | Tersedia |
| C. Verifikasi tambahan (OTP/WhatsApp) untuk akses manual | Alur baru, butuh provider & desain | Belum |
| D. Tetap membuka nominal via `orderNo` | Melanggar P0; enumerasi tagihan tetap terbuka | **Ditolak** |

Jika Opsi A tidak dapat diterima secara bisnis, jangan deploy dulu; perlu keputusan Anda untuk Opsi B/C.
Tidak ada perubahan diam-diam: halaman manual sekarang menampilkan keterangan bahwa rincian
pembayaran hanya lewat tautan aman.

---

## 4. Hasil tes yang benar-benar dijalankan

| Perintah/uji | Hasil | Catatan |
|---|---|---|
| `npx tsc --noEmit` | **bersih** | — |
| `npm test` | **306/306 lulus, 23 file** | Baseline review 276 → +30 |
| `npm run build:local` | **sukses** | `next build` di `.next-local`; 32/32 static pages; seluruh rute terkompilasi; `prisma:error` auth DB saat prerender = lingkungan, build tetap exit 0 |
| Runtime smoke `:3011` | lihat tabel di bawah | Server lokal production mode |

Test baru/berubah:

- `src/lib/tracking-lookup.test.ts` (22 test): token v1, legacy, tamper, forged, rotasi, secret
  dedicated, version refusal, konflik, otorisasi QRIS.
- `src/lib/qris-info-route.test.ts` (6 test): route `GET /api/qris/info` → enumerasi `orderNo` 403,
  forged 403, konflik 400, missing 400, header/query mismatch 400, token valid 200 + `no-store`
  + token tidak ada di `whatsappHref`.
- `src/lib/upload-paths.test.ts` (10 test): default dev, default standalone (termasuk cwd bersarang),
  `UPLOAD_DIR` absolut/relatif, path traversal, baca/hapus file.

### 4.1 Runtime smoke (tanpa database)

| Uji | Hasil | Makna |
|---|---|---|
| `/api/qris/info?orderNo=<valid>` | **403** | Enumerasi finansial ditolak sebelum DB |
| `/api/qris/info?t=v1.forged.sig&orderNo=<valid>` | **403** | Token palsu tidak fallback |
| `/api/qris/info?t=<token T1>&orderNo=<T2>` | **400** | Konflik token/order |
| `/api/qris/info` tanpa parameter | **400** | Validasi input |
| `/api/qris/info` header token valid | **500** | Token lolos; berhenti di DB (auth DB gagal) |
| `/api/track?orderNo=<valid>` | **500** | Perilaku lama; berhenti di DB |
| `/api/qris/..%2F..%2Fpackage.json` | **404** | Path traversal ditolak |
| `/api/qris/qris-test-1234.png` dengan `UPLOAD_DIR` kustom | **200, `image/png`** | File dibaca dari direktori persisten, bukan `public/uploads` |
| `/api/logo/...` & `/api/hero/...` dengan `UPLOAD_DIR` kustom | **200, `image/png`** | Semua aset memakai helper yang sama |
| `/lacak?t=<token valid>` | **200** | Halaman memuat; token diterima |
| `/lacak?t=forged&orderNo=<valid>` | **200** | Halaman menampilkan pesan token tidak valid, bukan data |
| `POST /api/settings/qris` tanpa sesi | **401** | Upload tetap butuh izin |
| Log server | tidak memuat token | Hanya error Prisma |

**Batasan:** `500` pada dua uji adalah kegagalan kredensial database lokal
(`password authentication failed`), bukan bug kode. Tidak ada data yang ditulis.

### 4.2 ESLint

Repo masih tidak memiliki config/paket ESLint; `next lint` membuka prompt interaktif dan sudah
deprecated. **Tidak dijalankan.** Ini tetap **technical debt P2**; tidak ada perubahan konfigurasi
lint besar yang dilakukan.

---

## 5. Status syarat P0

| # | Syarat | Status | Bukti/catatan |
|---|---|---|---|
| 1 | `/api/qris/info` wajib token/otorisasi setara | **PASS** | Route test + runtime 403/400 |
| 2 | Rate limit bukan autentikasi | **PASS** | Otorisasi diputuskan sebelum DB; rate limit hanya DoS |
| 3 | Link `/lacak` & `/api/track` lama tetap berfungsi | **PASS (status-only)** | `/api/track` tetap menerima `orderNo`; smoke 500 hanya karena DB |
| 4 | Tidak memperluas info finansial di tracking lama | **PASS (source-verified)** | `publicOrderStatus` tidak berubah; `publicOrderPayment` terpisah |
| 5 | Link lama tanpa token tetap tracking, tanpa detail sensitif | **PASS (source-verified)** | Halaman hanya fetch QRIS saat token ada; runtime `/lacak` 200 |
| 6 | Token HMAC terikat order, versi, rotasi | **PASS** | 22 test token; `v1`, `_PREVIOUS`, legacy |
| 7 | Token tidak muncul di log/analytics/pihak ketiga | **PARTIAL** | Log aplikasi & analytics bersih; **access log web server** bisa memuat `?t=` |
| 8 | Tes enumerasi/invalid/forged/konflik | **PASS** | Route + resolver tests |
| 9 | Gambar QRIS tidak hilang setelah rebuild/redeploy | **PASS (code) / belum E2E** | `UPLOAD_DIR` di luar build; perlu uji staging E12/E13/U10 |
| 10 | Tidak bergantung folder release sementara | **PASS (code)** | Default standalone `<root>/storage/uploads`; env eksplisit disarankan |
| 11 | Direktori persistent dapat dikonfigurasi env | **PASS** | `UPLOAD_DIR`; 10 test |
| 12 | Gambar tetap dilayani endpoint aman | **PASS** | Kontrak route tidak berubah; regex + nosniff |
| 13 | MIME, magic bytes, ukuran, path traversal | **PASS** | 5 test upload + runtime 404 |
| 14 | Prosedur backup/restore jelas | **PASS (dokumen/script)** | Belum dieksekusi di staging |
| 15 | E2E staging dengan DB nyata | **BELUM** | DB lokal tidak dapat diakses; lihat `BUNA-QRIS-STAGING-TEST-PLAN.md` |
| 16 | Upload QRIS nyata + restart/redeploy | **BELUM** | Wajib staging |
| 17 | TypeScript/test/build/security regression | **PASS** | 306 test, tsc bersih, build sukses |
| 18 | ESLint | **P2 debt** | Tidak tersedia; tidak dijadikan blocker fitur |

---

## 6. Tes yang masih membutuhkan staging

Semua item berikut **belum diklaim lulus**:

1. Admin mengaktifkan QRIS dan mengunggah QRIS GoPay Merchant nyata.
2. Pelanggan membuka tautan bertoken dari WhatsApp, melihat nominal yang benar, membuka QRIS,
   lalu menekan tombol WhatsApp.
3. Admin memverifikasi dana di GoPay Merchant dan mencatat pembayaran; status berubah menjadi
   lunas hanya setelah pencatatan.
4. Pembayaran parsial, pesanan lunas, QRIS nonaktif, dan nomor WhatsApp admin invalid.
5. Tidak ada pembayaran otomatis setelah tombol ditekan (bandingkan jumlah `Payment` sebelum/sesudah).
6. Gambar QRIS bertahan setelah restart dan redeploy penuh.
7. Backup/restore `UPLOAD_DIR` dan migrasi dari `public/uploads` lama.
8. Rotasi `TRACKING_TOKEN_SECRET` dengan `_PREVIOUS`, lalu pencabutan tautan lama.
9. Regresi `/api/track` lama, `/lacak` manual, logo/hero, PDF, notifikasi WhatsApp.
10. Bukti access log: token tidak muncul di log aplikasi; jika muncul di access log, lakukan
    redaksi/retensi sesuai kebijakan.

---

## 7. Risiko yang tersisa

| ID | Risiko | Severity | Mitigasi/status |
|---|---|---|---|
| X1 | Enumerasi `/api/track` legacy masih membuka status/nama/items (bukan nominal) | **MEDIUM** | Pre-existing; dipertahankan karena kompatibilitas. Deprekasi `orderNo` setelah masa transisi |
| X2 | Token di query `?t=` dapat tercatat di access log web server | **LOW–MEDIUM** | Tidak ada log token di aplikasi; `no-referrer`; API memakai header. Opsi hash-link belum diambil karena risiko WhatsApp memotong fragment |
| X3 | Payload token dapat di-decode menjadi orderNo | **LOW** | Token adalah kredensial; pemegang tautan memang berhak. Bukan enkripsi |
| X4 | Tautan tidak kedaluwarsa | **LOW–MEDIUM** | Dicabut lewat rotasi secret; belum ada expiry per token |
| X5 | E2E DB nyata belum dijalankan | **HIGH** | Blocker produksi; checklist staging disiapkan |
| X6 | `UPLOAD_DIR` salah/tidak dapat ditulis → gambar 404 | **MEDIUM** | Default standalone + verifikasi permission + smoke |
| X7 | File lama belum dimigrasi sebelum build menghapus `public/uploads` | **MEDIUM** | `scripts/uploads.sh migrate`; fallback baca sementara |
| X8 | Rollback ke `main` lama memutus tautan `?t=` yang sudah dikirim | **MEDIUM** | Simpan artefak release; rollback ke build QRIS sebelumnya; kirim ulang link `orderNo` bila perlu |
| X9 | ESLint tidak tersedia | **LOW (P2)** | `tsc` + test + build sebagai gate sementara |
| X10 | QRIS statis: pelanggan mengisi nominal manual | **LOW** | Peringatan eksplisit di UI; verifikasi admin |
| X11 | Nomor admin & nominal ada di URL `wa.me` | **LOW** | By design untuk konfirmasi; token tidak disertakan |
| X12 | Drift `dueAmount` kolom vs hitung ulang | **LOW** | Konsisten selama recalc; tidak diubah fitur ini |

---

## 8. Checklist deploy cPanel

> **Jangan deploy sekarang.** Checklist ini untuk setelah persetujuan dan staging lulus.

### Sebelum deploy

- [ ] Staging checklist P0 lulus dan ditandatangani.
- [ ] Backup database production (`pg_dump`) dan `UPLOAD_DIR` (`bash scripts/uploads.sh backup`).
- [ ] Siapkan `UPLOAD_DIR` absolut di luar `.next/standalone`, mis. `/home/USER/buna/storage/uploads`.
- [ ] Pastikan direktori dapat ditulis proses Node.
- [ ] Migrasikan file lama: `bash scripts/uploads.sh migrate .next/standalone/public/uploads`.
- [ ] Set env: `DATABASE_URL`, `SESSION_SECRET`, `APP_URL`, `UPLOAD_DIR`,
      `TRACKING_TOKEN_SECRET` (disarankan).
- [ ] Jika rotasi token: set `TRACKING_TOKEN_SECRET_PREVIOUS` ke secret lama **sebelum** restart.
      Jika sebelumnya memakai `SESSION_SECRET`, isi `_PREVIOUS` dengan nilai `SESSION_SECRET` lama
      sampai tautan lama tidak dipakai.
- [ ] Tidak ada migrasi database baru untuk fitur ini; `npx prisma migrate deploy` hanya bila ada
      migrasi lain yang belum diterapkan.

### Build & rilis

- [ ] `cd ~/buna && git fetch && git checkout <release-commit>` (setelah approval; bukan sekarang).
- [ ] `npm ci`.
- [ ] `npm run build` (di host Linux; jangan upload build Windows).
- [ ] `cp -r .next/static/. .next/standalone/.next/static/`
- [ ] `cp -r public/. .next/standalone/public/`
- [ ] Pastikan Application root cPanel = `~/buna/.next/standalone`, startup `server.js`.
- [ ] Restart aplikasi.

### Smoke pasca-deploy

- [ ] `/lacak` terbuka (200).
- [ ] Tautan `?t=` dari WhatsApp membuka order yang benar.
- [ ] `/api/qris/info?orderNo=...` → 403.
- [ ] `/api/qris/info` dengan header token valid → 200.
- [ ] `/api/qris/..%2F..%2Fpackage.json` → 404.
- [ ] `POST /api/settings/qris` tanpa sesi → 401.
- [ ] Foto QRIS/logo/hero tampil dari `UPLOAD_DIR`.
- [ ] Application log tidak memuat token; access log diperiksa/redaksi sesuai kebijakan.
- [ ] Notifikasi WhatsApp mengirim tautan baru.

### Setelah deploy

- [ ] Pantau error 5xx dan 403 yang tidak wajar.
- [ ] Setelah masa transisi rotasi, hapus `TRACKING_TOKEN_SECRET_PREVIOUS` dan restart.
- [ ] Dokumentasikan tanggal deploy, commit, dan hasil smoke.

---

## 9. Rollback

1. **Rollback bisnis tanpa deploy:** nonaktifkan QRIS di `/settings` (toggle). Tombol/panel bayar
   hilang; tracking tetap berjalan.
2. **Rollback aplikasi:**
   - Simpan artefak build QRIS terakhir sebelum rollback.
   - `git checkout <commit-release-sebelumnya>` atau revert commit, build ulang, restart.
   - **Perhatian:** kembali ke `main` yang belum mendukung `?t=` akan memutus tautan baru. Jika itu
     terjadi, kirim ulang tautan `?orderNo=` atau pertahankan commit parsing token.
3. **Data:** tidak ada migrasi database untuk fitur ini. Baris `Setting` `qris.*` aman dibiarkan
   (default nonaktif). File `UPLOAD_DIR/qris-*` boleh dihapus manual bila perlu.
4. **Uploads:** restore dari arsip `scripts/uploads.sh backup` bila terjadi kehilangan file.
5. **Setelah rollback:** verifikasi `/api/track?orderNo=...` dan `/lacak` berjalan; cek log.

---

## 10. Rekomendasi GO/NO-GO

### **NO-GO untuk deploy produksi saat ini**

Alasannya bukan temuan kritis baru, tetapi **syarat P0 review belum terpenuhi**:

1. E2E dengan database nyata belum dijalankan (X5).
2. Upload QRIS nyata + restart/redeploy belum diuji di staging (X2 lama).
3. Rotasi secret dan backup/restore belum dieksekusi di staging.

### **GO untuk lanjut ke staging**

Secara kode:

- Data finansial tidak lagi dapat dienumerasi lewat `orderNo` (403 sebelum DB).
- Token terikat order, berversi, dapat dirotasi, dan konflik ditolak.
- Tracking lama tetap berfungsi tanpa memperluas proyeksi finansial.
- Penyimpanan persisten dapat dikonfigurasi dan memiliki prosedur backup/restore.
- `tsc` bersih, 306 test lulus, build sukses, security smoke sesuai harapan.

Jika seluruh checklist staging P0 lulus, rekomendasi dapat dinaikkan menjadi **GO produksi**.
Sampai saat itu, **jangan merge ke `main`, jangan deploy, dan jangan mengubah database production**
tanpa persetujuan Anda.