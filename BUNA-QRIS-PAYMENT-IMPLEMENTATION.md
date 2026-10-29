# BUNA-QRIS-PAYMENT-IMPLEMENTATION

**Tanggal:** 2026-10-29 · **Branch:** `feature/qris-payment` · **Tidak di-deploy.**

## Ringkasan

Static QRIS payment untuk GoPay Merchant + konfirmasi pembayaran via WhatsApp. Alur **manual
verification**: tombol WhatsApp **tidak** pernah mengubah status pembayaran. Tidak menyentuh Baileys,
Midtrans, atau provider WhatsApp (Meta/Fonnte/Wablas) yang sudah ada.

**Status: CONDITIONALLY READY** — siap dipakai setelah upload QRIS & nomor admin diisi (lihat §Deployment).
**Catatan:** dokumen ini mencatat implementasi awal. Hardening terbaru (token wajib untuk data
finansial, rotasi secret, `UPLOAD_DIR` persisten) dan status terkini ada di
`BUNA-QRIS-PRODUCTION-READINESS.md`.

---

## Files modified

| File | Perubahan |
|---|---|
| `src/lib/settings.ts` | 5 setting baru `qris.*` + `DEFAULT_QRIS_INSTRUCTIONS`; `AppSettings` diperluas; `getSettings` membaca nilai |
| `src/lib/tracking.ts` | Proyeksi `/api/track` **tidak berubah**; angka pembayaran dipisah di `publicOrderPayment()` untuk QRIS |
| `src/app/lacak/tracking-form.tsx` | Ringkasan tagihan + render `QrisPaymentCard` hanya saat tautan bertoken (`X-Tracking-Token`) |
| `src/app/(app)/settings/settings-form.tsx` | Section "Pembayaran QRIS"; state/ref/handler upload & hapus; 5 field masuk `patch` |
| `src/app/(app)/settings/page.tsx` | Redaksi `qrisWhatsappNumber` untuk non-OWNER |
| `src/lib/invoices.test.ts` | Fixture `AppSettings` ditambah field QRIS (tipe tetap valid) |

## New routes / components

| Path | Tipe | Keterangan |
|---|---|---|
| `src/app/api/settings/qris/route.ts` | POST / DELETE | Upload & hapus QRIS. `settings.manage` + `assertSameOrigin`; validasi MIME **dan** magic bytes; maks 2 MB; simpan ke `UPLOAD_DIR` (fallback baca `public/uploads`) |
| `src/app/api/qris/[name]/route.ts` | GET | Menyajikan file QRIS dari direktori persisten; regex nama menolak path traversal |
| `src/app/api/qris/info/route.ts` | GET | Info pembayaran **per token bertanda tangan** (`?t=` / `X-Tracking-Token`): nominal dari DB, kelayakan, `whatsappHref`. `orderNo` saja **ditolak** (403). Rate-limit 20/menit/IP sebagai proteksi DoS, bukan autentikasi. **Read-only** |
| `src/app/lacak/qris-payment-card.tsx` | Client component | Panel "Bayar Sekarang", gambar QRIS, Simpan QRIS, tombol WhatsApp |

Shared (unit-tested, tanpa DB): `src/lib/qris.ts` (eligibility, normalisasi nomor, pesan & URL WA),
`src/lib/image-upload.ts` (validasi MIME + magic bytes).

## Database changes

**Tidak ada migrasi.** Semua nilai disimpan sebagai baris key-value di tabel `Setting` yang sudah ada
(`qris.enabled`, `qris.imageUrl`, `qris.merchantName`, `qris.instructions`, `qris.whatsappNumber`).
`saveSettings()` memfilter lewat `SETTING_KEYS`, jadi backward-compatible: instalasi lama tetap jalan
dengan default (QRIS **nonaktif**).

## Feature verification checklist

| # | Fitur | Status | Bukti |
|---|---|---|---|
| 1 | Setting QRIS (aktif/nonaktif) default off | PASS | `settings.ts` `"qris.enabled": "false"` |
| 2 | Upload QRIS (PNG/JPEG/WebP) + preview/ganti/hapus | PASS | route POST/DELETE + UI section |
| 3 | Validasi isi file (magic bytes) | PASS | `image-upload.test.ts` 5 test |
| 4 | Tolak upload tanpa izin | PASS | runtime: `401` |
| 5 | Tolak path traversal | PASS | runtime: `/api/qris/..%2F..%2Fpackage.json` → `404` |
| 6 | Penyimpanan persisten (bukan build dir) | PASS | `UPLOAD_DIR` (default `<root>/storage/uploads` pada standalone) + route baca disk |
| 7 | Tracking menampilkan total/dibayar/sisa | PASS (token) | Hanya lewat tautan bertoken; link lama/manual tetap menampilkan status tanpa angka |
| 8 | "Bayar Sekarang" hanya bila aktif+gambar+sisa>0 | PASS | `evaluateQrisEligibility` (6 test) |
| 9 | Partial payment menampilkan sisa | PASS | test "mendukung pembayaran sebagian" |
| 10 | Order lunas: aksi disembunyikan, "Lunas" tampil | PASS | test + `qris-payment-card.tsx` |
| 11 | QRIS nonaktif → tanpa kontrol rusak | PASS | test + guard render |
| 12 | Gambar QRIS belum ada → tanpa panel | PASS | test "gambar belum ada" |
| 13 | Simpan QRIS (download) | PASS (deskriptif) | `<a download>` + fallback teks; belum diuji di device |
| 14 | Tombol WhatsApp memakai `wa.me` + pesan ter-encode | PASS | `buildQrisWhatsappHref` test |
| 15 | Nomor admin invalid → tombol dinonaktifkan | PASS | test `null` + UI fallback |
| 16 | Nominal tidak bisa dikendalikan klien | PASS | semua nominal dari DB (`/api/qris/info`) |
| 17 | **Tidak** ada transisi PAID otomatis | PASS | endpoint publik read-only; tidak ada `payment.create` publik |
| 18 | Verifikasi tetap lewat alur pembayaran lama | PASS | `POST /api/orders/[id]/payments` (`payments.create`) tidak diubah |
| 19 | Fonnte/Wablas/Meta tidak terganggu | PASS | `whatsapp.ts` tidak diubah; 267 test hijau |
| 20 | Instruksi manual (nominal diisi sendiri) | PASS | peringatan di kartu pembayaran |

## Tests executed

```
npx tsc --noEmit      → bersih
npm test              → 267/267 lulus (20 file)  [baseline 250 → +17]
npx next build        → ✓ Compiled successfully (52 rute; /api/qris/*, /api/settings/qris terdaftar)
runtime smoke (:3011)→ /api/qris/info tanpa orderNo = 400
                        POST /api/settings/qris tanpa sesi = 401
                        /api/qris/..%2F..%2Fpackage.json = 404
```

Test baru: `src/lib/qris.test.ts` (12), `src/lib/image-upload.test.ts` (5).

**Tidak dijalankan:** `npm run lint` (`next lint` interaktif di repo ini — batasan proyek yang sudah
tercatat), dan uji kirim WhatsApp nyata (dilarang tanpa nomor uji disetujui).

## Known limitations

1. **Belum ada status "Menunggu Verifikasi".** Sesuai instruksi, membuka WhatsApp bukan bukti apa pun,
   jadi order tetap `UNPAID`/`PARTIAL` sampai admin mencatat pembayaran. Tidak ada tabel baru.
2. **Verifikasi upload di level byte, bukan decode penuh.** Magic bytes menolak file non-gambar, tetapi
   tidak mem-parse seluruh struktur PNG/JPEG. Jika perlu lebih ketat, decode penuh memerlukan dependensi
   tambahan (belum ditambahkan).
3. **Uji perangkat nyata belum dilakukan** (`download` attribute & perilaku tab WhatsApp di Android/iOS).
4. **DB lokal tidak dapat diverifikasi live** di mesin ini (kredensial `DATABASE_URL` lokal tidak cocok
   dengan cluster yang berjalan). Verifikasi memakai test terisolasi + smoke test HTTP.
5. QRIS bersifat **statis**: nominal harus diisi manual oleh pelanggan (dinyatakan eksplisit di UI).

## UI description

Halaman `/lacak` setelah membuka tautan bertoken menampilkan: status cucian, rincian layanan,
status pembayaran, lalu ringkasan **Total tagihan / Sudah dibayar / Sisa tagihan**. Pencarian manual
atau tautan lama tetap menampilkan status, tetapi tanpa rincian pembayaran. Bila memenuhi
syarat muncul kartu dengan sisa tagihan besar dan tombol **Bayar Sekarang**. Saat dibuka: gambar QRIS
dalam kartu putih, badge nama merchant, peringatan kuning "QRIS statis — masukkan nominal sendiri
sebesar Rp X", instruksi yang dapat diedit admin, lalu dua tombol: **Simpan QRIS** dan
**Saya Sudah Bayar**. Di bawahnya dijelaskan bahwa bukti harus dilampirkan manual dan status berubah
setelah admin memverifikasi. Order lunas menampilkan kartu hijau **Lunas** tanpa tombol bayar.

Di `/settings` ada section **Pembayaran QRIS**: checkbox aktif, uploader gambar dengan preview 112×112,
tombol Ganti/Hapus (dengan konfirmasi), nama merchant, nomor WhatsApp konfirmasi, dan instruksi.

## Deployment requirements (cPanel)

1. Deploy build seperti biasa (`deployment.md` §4/§5/§9) — **tidak ada proses/service baru**.
2. Set `UPLOAD_DIR` ke direktori persisten di luar `.next/standalone`; migrasikan file lama dengan
   `bash scripts/uploads.sh migrate` (lihat `deployment.md` §8).
3. Set `TRACKING_TOKEN_SECRET` (disarankan) dan biarkan kosong untuk memakai `SESSION_SECRET`.
4. Setelah deploy: login OWNER → **Pengaturan → Pembayaran QRIS** → unggah gambar QRIS GoPay Merchant,
   isi nama merchant + nomor WhatsApp admin → centang **Aktifkan** → Simpan.
5. Uji: buka tautan `/lacak?t=…` dari WhatsApp/notifikasi (bukan input nomor manual), klik
   **Bayar Sekarang**, scan, klik WhatsApp, verifikasi nominal di GoPay Merchant, lalu catat
   pembayaran lewat alur pembayaran yang ada.

## Rollback instructions

1. Nonaktifkan QRIS dari `/settings` (tanpa deploy) — tombol bayar langsung hilang, tracking tetap jalan.
2. Atau kembalikan kode: `git checkout main` (atau revert commit fitur).
3. Baris `Setting` `qris.*` tidak berbahaya bila tertinggal (default = nonaktif); hapus manual hanya bila
   benar-benar perlu. File `UPLOAD_DIR/qris-*` aman dihapus.
4. Tidak ada migrasi untuk di-rollback.

## Potential regressions

| Area | Risiko | Mitigasi |
|---|---|---|
| `/lacak` | Tambahan 1 fetch `/api/qris/info` | Dibungkus `try/catch`; gagal → tracking tetap tampil |
| `/api/track` response | Tidak berubah (status-only) | Angka pembayaran hanya di `/api/qris/info` bertoken |
| `/settings` | Section baru + 5 key patch | `saveSettings` memfilter `SETTING_KEYS`; default aman |
| `AppSettings` type | Field wajib baru | Semua fixture test sudah diperbarui; 267 test hijau |
| Notifikasi WA | Tidak disentuh | `whatsapp.ts` tidak diubah |
