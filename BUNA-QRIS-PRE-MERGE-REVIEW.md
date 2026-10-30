# BUNA-QRIS-PRE-MERGE-REVIEW

**Tanggal:** 2026-10-29
**Branch:** `feature/qris-payment` → review untuk merge ke `main`
**Status:** review selesai · **belum di-merge** · **belum di-deploy**

> **Update 2026-10-30:** hardening lanjutan sudah diterapkan. `/api/qris/info` kini **wajib token**;
> `orderNo` saja ditolak 403. Token ber-versi `v1` dan mendukung rotasi secret. Penyimpanan upload
> dipindahkan ke `UPLOAD_DIR` persisten. Lihat `BUNA-QRIS-PRODUCTION-READINESS.md` dan
> `BUNA-QRIS-STAGING-TEST-PLAN.md` untuk status terkini.

---

## Ringkasan Eksekutif

Implementasi QRIS berfungsi dan tidak mengubah alur bisnis. Review menemukan **1 masalah nyata
yang saya perbaiki** (pelebaran data pada endpoint lama `/api/track` + tidak adanya pengikatan
token pada endpoint pembayaran), plus **kekurangan keamanan lama** (nomor pesanan berurutan)
yang **belum sepenuhnya ditutup** karena bertentangan dengan persyaratan "jangan merusak link lama".

**Verdict: GO (dengan syarat)** — lihat bagian terakhir.

---

## 1. Public Tracking Security

### 1.1 Temuan: nomor pesanan enumerable (PRE-EXISTING, MEDIUM)

`src/lib/numbering.ts` → `nextDocNumber()` menghasilkan nomor berurutan:
`BL-ORD-<YYYYMMDD>-0001, 0002, …` (`dateStamp` = tanggal tanpa pemisah, lalu 4 digit sequence).

Artinya `/api/track?orderNo=…` (lama) dan `/api/qris/info?orderNo=…` (baru) dapat **di-enumerasi**
dengan mencoba `0001…00NN` untuk satu tanggal. Yang terbuka: status, tanggal, **nama pelanggan**,
nama layanan + qty, status pembayaran, dan (khusus QRIS) **total/terbayar/sisa tagihan**.

Ini **bukan** diperkenalkan oleh fitur ini — `/api/track` sudah begitu sejak awal.

### 1.2 Perbaikan yang diterapkan: signed tracking token

- `src/lib/signed-link.ts` — `signTrackingToken()` / `verifyTrackingToken()`: HMAC-SHA256
  (`SESSION_SECRET`), payload base64url, verifikasi `timingSafeEqual`.
- `publicTrackUrl()` **kini menghasilkan `/lacak?t=<token>`** → link WhatsApp tidak lagi membocorkan
  nomor pesanan dan tidak bisa ditebak.
- `src/lib/tracking-lookup.ts` — satu resolver dipakai **halaman dan API** agar tidak pernah berbeda:
  - `?t=` valid → pakai orderNo dari token;
  - `?t=` **ada tapi tidak valid → 403**, dan **tidak fallback** ke `orderNo` (mencegah bypass);
  - `?orderNo=` (legacy) → tetap diterima;
  - tanpa keduanya → 400.
- `/lacak` menerima `?t=` maupun `?orderNo=`/`?orderno=`; token invalid menampilkan pesan ramah
  (HTTP 200, form manual tetap bisa dipakai).

### 1.3 Temuan yang SAYA PERBAIKI: endpoint lama ikut melebar

Draf pertama saya menambahkan `total/paidAmount/dueAmount` ke `publicOrderStatus`, sehingga
`/api/track` ikut mengekspos angka finansial. Itu memperluas proyeksi publik lama.

**Perbaikan:** `publicOrderStatus` dikembalikan ke bentuk semula (hanya status/tanggal/nama/item/
status bayar), dan angka pembayaran dipindah ke fungsi terpisah `publicOrderPayment()`
(`src/lib/tracking.ts`) yang hanya dipakai `/api/qris/info`. Jadi **`/api/track` tidak berubah**.

### 1.4 Risiko tersisa (jujur)

Legacy `?orderNo=` **masih diterima** di kedua endpoint (syarat: "tanpa merusak link tracking lama").
Karena itu enumerasi **belum tertutup penuh**; token hanya melindungi link baru. Menutup total berarti
mewajibkan token (memutus input manual & link lama) — direkomendasikan sebagai fase berikutnya setelah
masa deprekasi. **Rate limit bukan pengganti otorisasi** dan tidak dihitung sebagai mitigasi di sini.

### 1.5 Data yang TIDAK diekspos

Tidak ada: nomor HP, alamat, email, catatan internal, diskon, nama staf, ID internal.
`customerName` adalah field lama yang sudah ada di tracking (bukan tambahan baru).

---

## 2. Payment Integrity — PASS (source-verified)

| Pemeriksaan | Hasil | Bukti |
|---|---|---|
| Total dari database, bukan request | PASS | `publicOrderPayment()` `select total, paidAmount, dueAmount`; tidak ada input nominal di endpoint |
| Outstanding benar | PASS | `dueAmountFor()` (`src/lib/pricing.ts:281`) |
| Status bayar | PASS | `paymentStatusFor()` (`:272`) |
| Partial payment | PASS | test `evaluateQrisEligibility` "mendukung pembayaran sebagian" |
| Lunas → tombol hilang | PASS | `outstanding <= 0` → kartu "Lunas", tanpa tombol |
| WhatsApp tidak mengubah status | PASS | `/api/qris/info` hanya `GET` read-only; tidak ada `payment.create` di jalur publik |
| Klien tidak bisa ubah nominal | PASS | hanya `orderNo`/`t` yang diterima; nominal selalu dari DB |
| Verifikasi admin tetap alur lama | PASS | `POST /api/orders/[id]/payments` → `addOrderPayment` (`payments.create`), tidak diubah |
| Tidak ada auto-PAID | PASS | tidak ada penulisan status dari halaman publik |

Catatan LOW: `dueAmount` kolom DB dipakai tracking lama, sedangkan QRIS menghitung ulang via
`dueAmountFor(total, paid)`. Keduanya konsisten selama `recalcOrderPayment` berjalan; potensi drift
hanya jika ada edit data manual di DB.

---

## 3. QRIS Storage — PASS (dengan catatan operasional MEDIUM)

| Pemeriksaan | Hasil | Bukti |
|---|---|---|
| Validasi MIME | PASS | `extensionForMime()` (`src/lib/image-upload.ts`) |
| Validasi isi (magic bytes) | PASS | `sniffImageExtension()`; 5 unit test (PNG/JPEG/WebP/GIF/terpotong) |
| Batas ukuran | PASS | 2 MB di route + pre-check client |
| Path traversal (upload/hapus) | PASS | prefix `/api/qris/` + tolak `..`, `/`, `\` |
| Path traversal (serve) | PASS | regex `^qris-[A-Za-z0-9-]+\.(png|jpg|webp)$` → runtime **404** |
| Tidak ada arbitrary read | PASS | nama file di-whitelist; direktori tetap `public/uploads` |
| Content-Type aman | PASS | map ekstensi tetap, bukan dari input |
| Nama file tidak enumerable | PASS | `qris-<timestamp>-<8 hex>` |
| Disimpan di luar direktori build | **PARTIAL** | `public/uploads/` — lihat catatan |

**Catatan MEDIUM (operasional, sudah terdokumentasi):** pada standalone, `public/uploads` berada di
dalam `.next/standalone`, yang **diregenerasi** saat `npm run build`. `deployment.md` §9 sudah
memuat langkah wajib backup/restore `public/uploads`; jika langkah itu dilewati, **logo, hero, dan
QRIS hilang**. Rekomendasi P1: pindahkan direktori upload ke luar build (env `UPLOAD_DIR`).

---

## 4. Settings & Authorization — PASS

| Pemeriksaan | Hasil | Bukti |
|---|---|---|
| Hanya admin berizin | PASS | `requireApiUser("settings.manage")` = OWNER-only (`src/lib/constants.ts:55`) |
| PATCH settings dilindungi | PASS | `src/app/api/settings/route.ts:16-17` (`settings.manage` + same-origin) |
| Upload/hapus QRIS | PASS | `requireApiUser` + `assertSameOrigin`; runtime **401** tanpa sesi |
| CSRF | PASS | `assertSameOrigin` pada semua mutasi |
| Enable hanya jika ada gambar | PASS | patch `qris.enabled = enabled && Boolean(image)` |
| Hapus → nonaktif + konfirmasi | PASS | `DELETE` set `qris.enabled=false`; UI `confirm()` |
| Redaksi non-OWNER | PASS | `settings/page.tsx` mengosongkan `qrisWhatsappNumber` (seperti token) |
| Validasi nomor WA | PARTIAL | divalidasi saat dipakai (`normalizeWhatsappNumber` → href null → tombol disabled); **tidak** ditolak saat simpan |
| Kebocoran info internal | PASS | respons publik hanya data yang memang untuk pelanggan |

Catatan LOW: `whatsappHref` di respons publik memuat nomor admin (`wa.me/<nomor>`). Itu memang
kontak bisnis untuk pembayaran — by design, bukan kebocoran pelanggan.

---

## 5. Hasil Pengujian

| Perintah | Hasil |
|---|---|
| `npx tsc --noEmit` | **bersih** |
| `npm test` | **276/276 lulus, 21 file** (baseline fitur 250 → +26: qris 12, image-upload 5, tracking-lookup 9) |
| `npx next build` | **✓ Compiled successfully**, 32/32 static pages, `prerender-manifest.json` ada, 52 rute |
| ESLint | **tidak dapat dijalankan** — lihat §5.1 |

### 5.1 Lint (fakta, bukan asumsi)

Repo **tidak memiliki** config ESLint (`.eslintrc*`, `eslint.config.*` semuanya tidak ada) dan
**tidak memasang** paket `eslint` (`node_modules/eslint` tidak ada). `npm run lint` = `next lint`,
yang di kondisi ini membuka **prompt interaktif** ("How would you like to configure ESLint?") —
terbukti saat dijalankan dengan `--max-warnings=0`, dan `next lint` juga sudah deprecated.
Jadi tidak ada lint yang bisa dijalankan tanpa menambah tooling (di luar izin review).
**Rekomendasi P2:** tambahkan ESLint + `eslint-config-next` lalu jadikan CI gate.

### 5.2 Runtime (server produksi lokal, :3011)

| Uji | Hasil | Makna |
|---|---|---|
| `/api/qris/info?t=forged&orderNo=VALID` | **403** | token invalid **tidak** bisa bypass via orderNo |
| `/api/qris/info` tanpa parameter | **400** | validasi input |
| `POST /api/settings/qris` tanpa sesi | **401** | unggah butuh izin |
| `/api/qris/..%2F..%2Fpackage.json` | **404** | path traversal ditolak |
| `/api/qris/info?t=<token valid>` | 500 | **token lolos** (berhenti di DB lokal) |
| `/api/qris/info?orderNo=…` | 500 | legacy tetap sampai ke DB |
| `/api/track?orderNo=…` | 500 | perilaku lama, tidak berubah |

**Batasan verifikasi:** DB lokal tidak dapat dipakai — kredensial `DATABASE_URL` di `.env` tidak cocok
dengan cluster yang berjalan (`password authentication failed`). Ini **lingkungan**, bukan bug kode:
log server menunjukkan request berhenti di `prisma.order.findUnique()` (token sudah lolos), dan
halaman men-degrade dengan baik. **Uji end-to-end dengan data nyata belum dilakukan.**
Tidak ada pesan WhatsApp yang dikirim.

---

## 6. File yang Berubah

**Baru**
- `src/lib/qris.ts`, `src/lib/qris.test.ts`
- `src/lib/image-upload.ts`, `src/lib/image-upload.test.ts`
- `src/lib/tracking-lookup.ts`, `src/lib/tracking-lookup.test.ts`
- `src/app/api/settings/qris/route.ts`
- `src/app/api/qris/[name]/route.ts`
- `src/app/api/qris/info/route.ts`
- `src/app/lacak/qris-payment-card.tsx`
- `BUNA-QRIS-PAYMENT-IMPLEMENTATION.md`, `BUNA-QRIS-PRE-MERGE-REVIEW.md`

**Diubah**
- `src/lib/settings.ts` (5 setting `qris.*` + default)
- `src/lib/signed-link.ts` (token tracking; `publicTrackUrl` → `?t=`)
- `src/lib/tracking.ts` (proyeksi publik **tidak berubah**; tambah `publicOrderPayment`)
- `src/app/lacak/page.tsx` (dukungan `?t=`, `?orderNo=`, pesan token invalid)
- `src/app/lacak/tracking-form.tsx` (state `invalidToken`, ambil `/api/qris/info`)
- `src/app/(app)/settings/settings-form.tsx` (section QRIS + upload/hapus)
- `src/app/(app)/settings/page.tsx` (redaksi nomor WA)
- `src/lib/invoices.test.ts` (fixture `AppSettings`)

**Database:** tidak ada migrasi. 5 baris key-value di tabel `Setting`, default `qris.enabled=false`.

---

## 7. Bug yang Diperbaiki Saat Review

| # | Bug | Dampak | Perbaikan |
|---|---|---|---|
| R1 | `publicOrderStatus` diperluas dengan total/terbayar (ikut terkirim di `/api/track`) | Memperlebar data finansial di endpoint publik lama | Field dikembalikan; angka dipindah ke `publicOrderPayment()` khusus QRIS |
| R2 | Endpoint QRIS tanpa pengikatan token (hanya `orderNo`) | Tidak lebih aman dari tracking; memudahkan enumerasi + data tagihan | Token `?t=` didukung di info/halaman; token invalid → 403 tanpa fallback |
| R3 | `publicTrackUrl` membocorkan nomor pesanan di link WA | Nomor berurutan mudah ditebak dari link | Link WA kini `?t=<HMAC>` |
| R4 | Duplikasi blok total di `tracking-form` saat refactor | Render ganda | Dihapus; ringkasan pindah ke kartu pembayaran |

---

## 8. Risiko Tersisa

| ID | Risiko | Severity | Catatan |
|---|---|---|---|
| X1 | Enumerasi via legacy `?orderNo=` masih terbuka | **MEDIUM** | Pre-existing; konsekuensi syarat "link lama tetap jalan" |
| X2 | Upload hilang jika backup `public/uploads` dilewati saat redeploy | **MEDIUM** | Mitigasi ada di `deployment.md` §9; disarankan `UPLOAD_DIR` |
| X3 | Validasi nomor WA admin hanya saat dipakai | LOW | Invalid → tombol dinonaktifkan (tidak pernah dead link) |
| X4 | ESLint tidak terpasang | LOW | Tidak ada gates statis; hanya `tsc` + test |
| X5 | Uji end-to-end dengan DB nyata belum dijalankan | MEDIUM | Batasan lingkungan; wajib dilakukan sebelum produksi |
| X6 | Drift `dueAmount` kolom vs hasil hitung | LOW | Konsisten selama recalc berjalan |
| X7 | Nomor admin terekspos via `whatsappHref` | LOW | Nomor bisnis, by design |

---

## 9. Kesiapan Deployment cPanel

- Tidak ada service/proses/env baru. Tidak ada migrasi.
- Log produksi mengonfirmasi: `"next start" does not work with "output: standalone"` —
  gunakan `node .next/standalone/server.js` (sudah benar di `deployment.md` §5).
- **Wajib:** backup & restore `public/uploads` (§9) agar QRIS/logo/hero tidak hilang.
- Langkah aktivasi: Pengaturan → Pembayaran QRIS → unggah QRIS GoPay → isi merchant + nomor WA →
  centang Aktifkan → Simpan.
- Rollback: matikan toggle (tanpa deploy) atau `git checkout main`.

---

## 10. Rekomendasi GO / NO-GO

### **GO — dengan syarat**

Kode layak masuk `main`, karena:

1. Tidak ada temuan **CRITICAL/HIGH** pada fitur QRIS.
2. Payment integrity terverifikasi (nominal server-side, tanpa auto-PAID, alur admin tidak berubah).
3. Kontrol upload & otorisasi terbukti (401/403/404 pada uji runtime).
4. `tsc` bersih, **276 test lulus**, build sukses.

**Syarat sebelum production (P0):**
1. Uji end-to-end di staging dengan DB nyata: buat pesanan → buka link WA (`?t=`) → bayar → admin
   catat pembayaran → tracking berubah jadi Lunas. (X5)
2. Uji upload QRIS nyata + restart/redeploy untuk memastikan gambar bertahan. (X2)

**P1 (segera setelah rilis):**
3. `UPLOAD_DIR` di luar build agar upload tidak bergantung pada langkah backup manual.
4. Deprekasi `?orderNo=` pada `/api/qris/info` (wajib token) setelah link lama kedaluwarsa. (X1)

**P2:**
5. ESLint + `eslint-config-next` sebagai CI gate.
6. Validasi format nomor WA admin saat simpan (tolak, bukan hanya dinonaktifkan).

**Tidak ada merge / deploy yang saya lakukan.** Menunggu persetujuan Anda.