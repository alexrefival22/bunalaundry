# BUNA-QRIS-STAGING-VALIDATION

**Tanggal:** 2026-10-30
**Branch:** `feature/qris-payment`
**Status:** audit rencana selesai · **staging belum tersedia** · **E2E belum dijalankan** ·
**tidak ada merge/deploy** · **database production tidak disentuh**

> **Update 2026-10-30:** domain `staging.bunalaundry.com` sekarang reachable (Node 22.23.4),
> tetapi masih menyajikan aplikasi default `It works!`; Buna belum ter-mount. Lihat
> `BUNA-STAGING-DEPLOYMENT-PRECHECK.md` untuk audit deployment staging terbaru.

---

## 1. Ringkasan eksekutif

Audit `BUNA-QRIS-STAGING-TEST-PLAN.md` selesai dan dokumen diperbaiki. Seluruh skenario P0 sekarang
memiliki langkah, expected result, kolom bukti, dan protokol pencatatan hasil. Panduan penyiapan
staging dibuat di `BUNA-QRIS-STAGING-SETUP.md`.

Namun **environment staging tidak tersedia** di mesin ini:

- tidak ada URL staging, `.env.staging`, akses cPanel, atau database staging terpisah;
- PostgreSQL lokal berjalan di `127.0.0.1:5433`, tetapi kredensial `.env` ditolak
  (`password authentication failed`);
- tidak ada nomor WhatsApp uji/QRIS sandbox untuk verifikasi manual;
- `scripts/uploads.sh` tidak dapat dieksekusi karena shell Bash tidak tersedia di Windows.

Karena itu **tidak ada klaim E2E PASS**. Yang bisa diverifikasi hanya source/unit/build dan
runtime smoke tanpa database. Status akhir: **NO-GO untuk production** sampai staging tersedia dan
seluruh checklist P0 dieksekusi.

---

## 2. Pemeriksaan environment

| Komponen | Status | Bukti |
|---|---|---|
| Staging cPanel/Node.js | **FAIL — belum tersedia** | Tidak ada URL staging/akses cPanel di workspace |
| `.env.staging` | **FAIL — tidak ada** | Hanya `.env` lokal dan `.env.example` |
| Database staging terpisah | **FAIL — tidak ada** | Tidak ada kredensial staging |
| PostgreSQL lokal | **Ada, tetapi tidak dapat dipakai** | Berjalan di `:5433`; autentikasi `.env` gagal |
| `UPLOAD_DIR` staging | **FAIL — belum ada** | Belum ada direktori persistent staging |
| Akses restart/redeploy cPanel | **FAIL — belum tersedia** | Tidak ada akses panel |
| Nomor WhatsApp uji | **FAIL — belum tersedia** | Tidak boleh mengirim ke pelanggan nyata |
| QRIS sandbox/merchant uji | **FAIL — belum tersedia** | Tidak ada kredensial/gambar uji |
| Bash untuk `scripts/uploads.sh` | **FAIL — tidak tersedia** | Windows PowerShell; Bash tidak terpasang |
| Database production | **Tidak disentuh** | Tidak ada kredensial production yang dipakai |

---

## 3. Audit `BUNA-QRIS-STAGING-TEST-PLAN.md`

### 3.1 Temuan audit

| # | Temuan | Perbaikan |
|---|---|---|
| A1 | Belum ada protokol baku cara mencatat hasil | Ditambah §0.2: status, waktu/penguji, environment, bukti, raw result, catatan |
| A2 | Tabel regresi belum punya kolom bukti | Kolom **Bukti** ditambahkan ke R1–R9 |
| A3 | Belum ada skenario tautan dari nota/invoice | Ditambah E3b dan R9 |
| A4 | Status environment belum dinyatakan | Ditambah §0.1 |
| A5 | Belum ada pemetaan permintaan → skenario | Ditambah §2.1 |
| A6 | Perintah enumerasi/log belum eksplisit | Ditambah §3.1 |
| A7 | Baseline SQL no-auto-PAID belum eksplisit | Ditambah §4.1 dengan query sebelum/sesudah |
| A8 | Perintah backup/restore belum eksplisit | Ditambah §5.1 |
| A9 | Skenario P0 memakai `...0020` yang bisa menyentuh rate limit 20/menit | Diturunkan menjadi 10 nomor berurutan |
| A10 | Referensi setup staging belum ada | Dibuat `BUNA-QRIS-STAGING-SETUP.md` |

### 3.2 Status audit

**PASS** — seluruh skenario P0 sekarang memiliki:

- langkah yang dapat dieksekusi,
- expected result yang terukur,
- kolom bukti,
- cara mencatat PASS/FAIL/NOT TESTED,
- kriteria lulus di §8.

Catatan: **audit dokumen bukan bukti E2E**. Status eksekusi tetap `NOT TESTED`.

---

## 4. Matriks validasi permintaan

| # | Permintaan | Status | Bukti/catatan |
|---|---|---|---|
| 1 | Audit seluruh skenario P0 (langkah/expected/cara catat) | **PASS (dokumen)** | `BUNA-QRIS-STAGING-TEST-PLAN.md` §0.2, §2.1, §3–§8 |
| 2 | Cek environment staging + DB terpisah | **FAIL** | Tidak ada staging; lihat §2 |
| 3 | Panduan setup staging cPanel/Next.js | **PASS (dokumen)** | `BUNA-QRIS-STAGING-SETUP.md` |
| 4 | Tidak memakai DB production | **PASS (kebijakan)** | Tidak ada kredensial production dipakai; semua uji lokal read-only |
| 5 | `UPLOAD_DIR` persistent di luar build | **PASS (kode) / NOT TESTED (redeploy)** | Unit test path + runtime custom `UPLOAD_DIR` 200 `image/png`; redeploy staging belum |
| 6a | Link token dari WhatsApp | **PASS (kode) / NOT TESTED (kirim nyata)** | `whatsapp.ts:347` memakai `publicTrackUrl`; unit test URL `?t=` |
| 6b | Link token dari nota/invoice | **PASS (kode) / NOT TESTED (E2E)** | Footer invoice web/PDF sekarang memuat `publicTrackUrl`; build sukses |
| 7 | Link lama tetap untuk status | **PASS (kode/unit) / NOT TESTED (E2E)** | `/api/track?orderNo=` dan `/lacak?orderNo=` tetap 200 di smoke; data asli belum |
| 8 | Tombol konfirmasi tidak auto-PAID | **PASS (kode/unit) / NOT TESTED (E2E)** | Route publik read-only; tidak ada `payment.create`; uji E6/E8/E10 belum |
| 9 | Pembayaran parsial & pelunasan | **PASS (unit) / NOT TESTED (E2E)** | `qris.test.ts` parsial & lunas; alur admin belum |
| 10 | Backup/restore gambar + redeploy | **PASS (arsip) / NOT TESTED (staging)** | Simulasi tar: 3/3 hash cocok; `scripts/uploads.sh`/redeploy belum |

---

## 5. Hasil yang benar-benar dijalankan

### 5.1 Quality gate

| Perintah | Hasil |
|---|---|
| `npx tsc --noEmit` | **bersih** |
| `npm test` | **306/306 lulus, 23 file** |
| `npm run build:local` | **sukses**; 32/32 static pages; semua rute terkompilasi; error auth DB saat prerender = lingkungan, build exit 0 |
| ESLint | **tidak dijalankan**; technical debt P2 |

Test baru pada tugas ini:

- `src/lib/tracking-lookup.test.ts` +1: `publicTrackUrl` menghasilkan `/lacak?t=`, tanpa `orderNo`,
  dan token dapat diverifikasi kembali ke order.

### 5.2 Runtime smoke tanpa database (`:3013`)

| Uji | Hasil | Makna |
|---|---|---|
| `/api/qris/info?orderNo=<valid>` | **403** | Data finansial ditolak tanpa token |
| `/api/qris/info?t=v1.forged.sig&orderNo=<valid>` | **403** | Token palsu tidak fallback |
| `/api/qris/info?t=<token>&orderNo=<beda>` | **400** | Konflik token/order |
| `/api/qris/info` tanpa parameter | **400** | Validasi input |
| `/api/qris/..%2F..%2Fpackage.json` | **404** | Path traversal ditolak |
| `/lacak?t=<token valid>` | **200** | Halaman token terbuka |
| `/lacak?orderNo=<valid>` | **200** | Halaman legacy tetap terbuka |
| `POST /api/settings/qris` tanpa sesi | **401** | Upload butuh izin |

`500` tidak muncul pada smoke ini. Database tidak dipakai karena kredensial gagal; tidak ada
penulisan data.

### 5.3 Storage smoke (`UPLOAD_DIR` kustom)

Diuji pada build sebelumnya dengan direktori persisten sementara di luar project:

| Uji | Hasil |
|---|---|
| `/api/qris/qris-test-1234.png` | **200 `image/png`** |
| `/api/logo/logo-test-1234.png` | **200 `image/png`** |
| `/api/hero/hero-test-1234.png` | **200 `image/png`** |
| `/api/qris/..%2F..%2Fpackage.json` | **404** |

Ini membuktikan endpoint membaca dari `UPLOAD_DIR` kustom, bukan hanya `public/uploads`.

### 5.4 Backup/restore arsip

Simulasi lokal memakai `tar` (bukan `scripts/uploads.sh`, karena Bash tidak tersedia):

| File | Hash sebelum vs sesudah restore |
|---|---|
| `qris-test.png` | **cocok** |
| `logo-test.png` | **cocok** |
| `hero-test.png` | **cocok** |

Artinya prosedur arsip dasar berfungsi, tetapi **script Bash dan restore di staging belum diuji**.

### 5.5 Pemeriksaan source

- `/api/qris/info` dan `/api/qris/[name]` tidak memiliki operasi `payment/create/update/delete`
  atau akses Prisma tulis.
- `whatsapp.ts:347` memakai `publicTrackUrl(order.orderNo)` → tautan WhatsApp bertoken.
- Footer invoice web (`invoice-document.tsx`) dan PDF (`invoice-pdf.ts`) sekarang memakai
  `publicTrackUrl` untuk tautan nota.
- `UPLOAD_DIR` default berada di `<root>/storage/uploads` saat berjalan dari `.next/standalone`,
  dengan fallback baca `public/uploads`.

---

## 6. Blocker

| ID | Blocker | Dampak | Tindakan |
|---|---|---|---|
| B1 | Staging cPanel/URL belum tersedia | Tidak bisa E2E | Provisioning staging |
| B2 | Database staging terpisah belum ada | Tidak bisa uji nominal/parsial/lunas | Buat DB staging + user |
| B3 | Kredensial PostgreSQL lokal gagal | Tidak bisa uji lokal | Perbaiki kredensial lokal **atau** gunakan staging |
| B4 | Tidak ada akses restart/redeploy cPanel | Tidak bisa uji persistensi/redeploy | Beri akses atau operator staging |
| B5 | Tidak ada nomor WhatsApp uji/QRIS sandbox | Tidak bisa uji E6/E7 dan dokumen nyata | Sediakan nomor uji & QRIS uji |
| B6 | Bash tidak tersedia di Windows | `scripts/uploads.sh` belum dieksekusi | Jalankan di staging Linux |
| B7 | Belum ada pesanan uji T1–T5 di staging | E2E belum bisa | Seed/buat data uji |
| B8 | Link nota baru di kode, belum dirender di staging | E3b/R9 belum terbukti | Redeploy staging lalu uji |

---

## 7. Yang dibutuhkan untuk membuka staging

Ringkasnya (detail di `BUNA-QRIS-STAGING-SETUP.md`):

1. Subdomain staging + SSL.
2. cPanel **Setup Node.js Application**, Node 20/22/24, app root `~/buna-staging/.next/standalone`,
   startup `server.js`.
3. Database PostgreSQL **terpisah** + user staging; jalankan `npx prisma migrate deploy`.
4. Env staging: `DATABASE_URL`, `APP_URL`, `SESSION_SECRET`, `TRACKING_TOKEN_SECRET`,
   `UPLOAD_DIR` absolut di luar `.next`.
5. Folder upload persisten yang writable, mis. `~/buna-staging/storage/uploads`.
6. Build Linux + copy `.next/static` dan `public` ke standalone.
7. Nomor WhatsApp uji/mode simulasi dan gambar QRIS uji.
8. Akses untuk restart/redeploy dan folder bukti.
9. Data uji T1–T5 fiktif.
10. Jalankan `BUNA-QRIS-STAGING-TEST-PLAN.md` dan isi PASS/FAIL/NOT TESTED.

**Jangan** menyiapkan staging dengan meng-clone database production tanpa anonymisasi, dan jangan
memakai QRIS/nomor pelanggan production untuk uji.

---

## 8. Rekomendasi

### Status saat ini: **NO-GO untuk production**

Alasan:

1. Seluruh E2E P0 **NOT TESTED** karena staging tidak tersedia.
2. Backup/restore script dan redeploy **NOT TESTED** di Linux/staging.
3. Link nota baru lolos build, tetapi belum diuji di staging.
4. WhatsApp/QRIS manual verification belum diuji dengan nomor/merchant uji.

### Langkah berikutnya

1. Provisioning staging sesuai `BUNA-QRIS-STAGING-SETUP.md`.
2. Jalankan checklist P0; catat bukti di `~/buna-staging-evidence/`.
3. Jika semua P0 PASS, perbarui laporan ini menjadi **GO staging / kandidat produksi**.
4. Merge dan deploy production tetap memerlukan persetujuan terpisah dari Anda.

Tidak ada merge, deploy production, perubahan database production, atau pengiriman WhatsApp ke
pelanggan yang dilakukan dalam tugas ini.