# Buna Laundry — Sistem Manajemen Laundry

Aplikasi manajemen operasional laundry: pesanan retail & partner/korporat, layanan dan
treatment, pembayaran, invoice/nota, serta laporan. Antarmuka berbahasa Indonesia,
nilai uang dalam rupiah bulat (integer) dan seluruh harga dihitung di server.

## Stack

| Lapisan | Teknologi |
| --- | --- |
| Framework | Next.js 15 (App Router, Server Components, Route Handlers) |
| Bahasa | TypeScript 5 (strict) |
| UI | Tailwind CSS 3.4, lucide-react, tema terang/gelap |
| Database | PostgreSQL 17 + Prisma ORM 6 |
| Validasi | Zod (semua payload API) |
| Auth | Session cookie `httpOnly` + hash token di database, RBAC per permission |
| Ekspor | exceljs (Excel), pdf-lib (PDF), cetak A4 untuk invoice |

## Prasyarat

- Node.js 20+
- PostgreSQL 17 (lokal atau server). Untuk pengembangan di Windows sudah tersedia
  cluster portabel di `C:\pgsql` (port **5433**, hanya listen di `127.0.0.1`).

## Setup cepat

```bash
npm install
npm run db:start      # menjalankan cluster PostgreSQL lokal (port 5433)
npm run db:deploy     # menerapkan migrasi yang sudah ada
npm run db:seed       # data awal: pengaturan, layanan, partner, pelanggan, 3 pesanan
npm run dev           # http://localhost:3000
```

`.env` minimal:

```env
DATABASE_URL="postgresql://postgres:PASSWORD@127.0.0.1:5433/buna_laundry?schema=public"
SESSION_SECRET="32+ karakter acak"
APP_URL="http://localhost:3000"
# Produksi: path absolut di luar .next/standalone
UPLOAD_DIR="/home/USER/buna/storage/uploads"
# Opsional: HMAC khusus tautan tracking/QRIS (fallback ke SESSION_SECRET)
TRACKING_TOKEN_SECRET="32+ karakter acak"
```

Akun demo (semua password `Buna12345!`):

| Role | Email |
| --- | --- |
| Owner | owner@bunalaundry.id |
| Admin | admin@bunalaundry.id |
| Kasir | kasir@bunalaundry.id |
| Operator | operator@bunalaundry.id |
| Partner | partner@mitrasenja.id |

> Ganti password demo sebelum dipakai di produksi.

## Skrip npm

| Skrip | Fungsi |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run build:local` / `start:local` | Build & serve dengan output `.next-local` (hindari `EBUSY`/`EINVAL` karena OneDrive mengunci `.next`); lihat `scripts/next-build-local.ps1` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest: unit test pricing, format WIB, validasi Zod, operasional partner, invoice partner, throttle login, penomoran, snapshot invoice pesanan & partner, PDF invoice pesanan & partner, guard hapus/ubah pesanan |
| `npm run db:start` / `db:stop` / `db:status` | Kontrol cluster PostgreSQL lokal (`scripts/pg.ps1`) |
| `npm run db:backup` | Dump `pg_dump -Fc` ke `backups/` + retensi 14 hari + verifikasi (`scripts/backup.ps1`) |
| `npm run db:migrate` | Buat + terapkan migrasi baru (development) |
| `npm run db:deploy` | Terapkan migrasi di server (produksi) |
| `npm run db:seed` / `db:reset` / `db:studio` | Seed, reset, Prisma Studio |

## Struktur proyek

```
PROGRESS.md                # catatan lanjut antar sesi (status, keputusan, backlog, resep QA)
prisma/
  schema.prisma            # model PostgreSQL (uang = Int rupiah)
  migrations/              # migrasi SQL yang dipakai di produksi
  seed.ts                  # data awal + akun demo
scripts/pg.ps1             # start/stop cluster PostgreSQL lokal
scripts/backup.ps1         # backup pg_dump -Fc + retensi + verifikasi + log (npm run db:backup)
src/
  app/page.tsx             # landing page marketing publik untuk semua pengunjung (termasuk yang sudah login)
  app/landing/             # komponen seksi landing (nav, hero, keunggulan, layanan, harga, cara kerja, FAQ, CTA, footer)
  app/lacak/               # halaman lacak pesanan publik (input nomor pesanan, tanpa login)
  app/(app)/               # area login: dashboard, orders, customers, services,
                           # payments, invoices, partners, partner-ops,
                           # partner-invoices, expenses, reports, targets,
                           # whatsapp, users, settings, audit, portal
                           # (sidebar punya tautan "Landing Page" ke `/`)
  app/i/[token]/           # invoice publik (tautan bertanda tangan)
  app/api/                 # route handler JSON (termasuk /api/reports/export,
                           # /api/partner-ops/*, /api/partner-invoices/*, PDF invoice,
                           # /api/track untuk status pesanan publik)
  components/ui/           # primitif UI (button, card, table, modal, toast, ...)
  components/invoice/      # dokumen invoice siap cetak
  components/partner/      # dokumen invoice rekap partner siap cetak
  lib/                     # domain logic: orders, pricing, payments, invoices,
                           # invoice-pdf, pdf-kit, partner-invoice-pdf, order-delete,
                           # order-edit, settings, users, partners, partner-ops,
                           # partner-invoices, expenses, targets, reports, portal,
                           # numbering, auth, whatsapp, validasi
  lib/*.test.ts            # unit test Vitest (pricing, format, validation,
                           # partner-ops, partner-invoices, login-throttle,
                           # numbering, invoices, invoice-pdf, partner-invoice-pdf,
                           # order-delete, order-edit)
```

## Aturan bisnis penting

- **Harga tidak pernah dipercaya dari browser.** `createOrder` mengambil ulang harga
  katalog/partner di server lewat `resolvePrices`, lalu menghitung total dengan
  `computeOrderTotals` (`src/lib/pricing.ts`). Override harga hanya untuk Owner/Admin
  dan dicatat di audit log.
- **Uang selalu integer rupiah.** Tidak ada float untuk nominal; pembulatan dilakukan
  sekali di level baris sehingga invoice selalu balance.
- **Transisi status** dibatasi `canTransition` (`src/lib/constants.ts`). Status
  `CANCELLED` hanya lewat endpoint pembatalan khusus; perubahan status ganda ditolak 422.
- **Diskon** divalidasi `validateDiscount`: batas persen diatur di Pengaturan, diskon di
  atas ambang persetujuan hanya boleh Owner/Admin.
- **Invoice membekukan data.** `Invoice.snapshot` menyimpan salinan JSON dokumen (identitas
  bisnis, item, harga, diskon, pajak) saat diterbitkan. Status bayar tetap dihitung dari
  pesanan sehingga selalu terbaru. Satu pesanan = satu invoice (unique `orderId`).
- **Tautan invoice publik** ditandatangani HMAC (`SESSION_SECRET`) dan hanya membuka satu
  dokumen, tanpa login dan tanpa data lain.
- **Scope partner** dijaga `assertPartnerScope`: akun partner hanya bisa membaca datanya
  sendiri; pembuatan pesanan/penagihan partner dilakukan staf.
- **Operasional partner** memakai model batch: `IntakeBatch` (laundry masuk) →
  `DispatchBatch` (laundry keluar) → `ReconciliationAdjustment` (selisih). Sisa item
  dihitung per baris dengan `computeOutstandingLines` (`intake + penyesuaian − dispatch`,
  tidak pernah negatif) dan status batch diturunkan otomatis
  (RECEIVED → PROCESSING → PARTIALLY_DISPATCHED → DISPATCHED) lewat `intakeStatusFor`.
  Dispatch yang melebihi sisa intake atau item di luar batch ditolak (409/422).
- **Login dibatasi** `src/lib/login-throttle.ts`: 5 kegagalan dalam 15 menit untuk pasangan
  email + IP mengunci pasangan itu selama 15 menit (percobaan berikutnya `429` +
  `Retry-After`). Counter disimpan di tabel `LoginAttempt` sehingga bertahan setelah restart,
  dihapus saat login berhasil, dan setiap kegagalan/kunci dicatat sebagai
  `LOGIN_FAILED`/`LOGIN_LOCKED` di audit log (password tidak pernah disimpan).
- **Hapus pesanan** hanya untuk Owner (`orders.delete`) dan hanya pesanan `CANCELLED` tanpa
  pembayaran/refund, tanpa invoice, dan belum masuk invoice partner (`src/lib/order-delete.ts`).
  Pembayaran ikut terhapus lewat cascade, sedangkan invoice & invoice partner memakai `Restrict`
  agar dokumen arsip tidak hilang; riwayat notifikasi tetap ada dengan `orderId` di-null-kan.
- **PDF invoice** dibuat langsung dari snapshot (`src/lib/invoice-pdf.ts`, `pdf-lib`) lewat
  `GET /api/invoices/[id]/pdf` — dokumen lama tetap sama dengan saat diterbitkan. Teks di luar
  Latin-1 dibuang karena memakai font standar Helvetica.
- **Invoice partner** menagih sisa tagihan pesanan yang belum pernah ditagih
  (`computePartnerInvoiceTotals` + unique `PartnerInvoiceOrder.orderId`). Diskon invoice
  dibagi proporsional ke pesanan (`distributeDiscount`) agar sisa tagihan pesanan tidak
  menggantung; pembatalan (VOID) hanya untuk invoice tanpa pembayaran dan mengembalikan
  diskon tersebut. Pembayaran invoice dialokasikan FIFO ke pesanan sehingga status bayar
  pesanan, kuitansi, dan laporan tetap konsisten.
- **PDF & notifikasi invoice partner** memakai `src/lib/partner-invoice-pdf.ts` (primitif bersama
  di `src/lib/pdf-kit.ts`): staf mengunduh lewat `GET /api/partner-invoices/[id]/pdf`, akun portal
  lewat `GET /api/portal/invoices/[id]/pdf` (kepemilikan diperiksa dari `partnerId` sesi). Saat
  invoice terbit, notifikasi WhatsApp dikirim ke nomor partner dengan template `PARTNER_INVOICE`
  dan dicatat di `NotificationLog` (`SIMULATED` bila mode simulasi aktif).
- **Invoice partner juga membekukan data.** `PartnerInvoice.snapshot` menyimpan kop bisnis,
  identitas partner, nominal, dan baris pesanan saat invoice terbit. Halaman & PDF memakai snapshot
  (`partnerInvoiceBusiness`), sedangkan status dan riwayat pembayaran tetap live. Invoice lama tanpa
  snapshot (kolom nullable) dirender dari relasi. Karena baris pesanan ikut tersimpan, dokumen tetap
  utuh setelah VOID melepas `PartnerInvoiceOrder`.
- **Pesanan yang sudah ditagihkan terkunci nominalnya.** `updateOrder` menolak perubahan
  subtotal/diskon/biaya/total selama pesanan punya baris invoice partner (`src/lib/order-edit.ts`)
  karena total invoice dan alokasi diskonnya sudah dibekukan; VOID invoice tersebut bila nilai
  pesanan memang harus diubah. Perubahan non-nominal (catatan, estimasi selesai) tetap diizinkan.

## Database

- **Lokal:** cluster portabel di `C:\pgsql` (data `C:\pgsql\data`, log `C:\pgsql\logs`).
  Lokasi lain bisa lewat `BUNA_PG_HOME`. Karena bukan Windows Service, jalankan
  `npm run db:start` setelah reboot.
- **Produksi:** pakai PostgreSQL terkelola/self-hosted, set `DATABASE_URL` dengan password
  kuat dan `sslmode=require`, lalu `npm run db:deploy`.
- **Backup:** `npm run db:backup` menulis `backups/buna-YYYYMMDD-HHmmss.dump` (format custom,
  `--no-owner`), memverifikasi dengan `pg_restore -l`, menghapus dump lebih lama dari 14 hari
  (`-RetentionDays`), dan mencatat ke `backups/backup.log`. Kredensial dibaca dari `.env`.
  Jadwalkan harian lewat Task Scheduler, lalu uji restore:
  `createdb buna_laundry_restore` → `pg_restore -d buna_laundry_restore --no-owner backups\buna-....dump`.
  Simpan salinan dump di luar folder proyek untuk produksi.
- **Migrasi:** setelah mengubah `schema.prisma`, jalankan `npm run db:migrate` dan commit
  folder `prisma/migrations`.

## Status pengembangan

| Tahap | Cakupan | Status |
| --- | --- | --- |
| 1 | Fondasi: auth/RBAC, dashboard, pelanggan, layanan & treatment, pengaturan | Selesai |
| 2 | Pesanan (retail), pembayaran & refund, pembatalan, audit | Selesai |
| 3 | Invoice/nota + tautan publik + cetak, laporan & ekspor Excel, pengeluaran, target, pengguna, audit log, WhatsApp | Selesai |
| 4 | Partner: data partner + portal (pesanan/invoice/laporan/profil) | Selesai |
| 4b | Operasional partner (intake → dispatch → rekonsiliasi) & invoice partner | Selesai |
| 5.1 | Hapus pesanan aman: cascade pembayaran, invoice/partner invoice `Restrict`, guard Owner | Selesai |
| 5.2 | Rate limit login (5 gagal per email+IP → kunci 15 menit, audit, `429` + `Retry-After`) | Selesai |
| 5.3 | Tes penomoran dokumen & snapshot invoice (36 tes baru, tanpa DB) | Selesai |
| 5.4 | Backup otomatis `pg_dump -Fc` + retensi + log + uji restore | Selesai |
| 5.5 | Ekspor PDF native invoice (`GET /api/invoices/[id]/pdf`) + tombol Unduh PDF | Selesai |
| 5.6 | PDF native + notifikasi WhatsApp invoice partner, index komposit query partner, detail invoice di portal, guard ubah pesanan tertagih | Selesai |
| 5.6+ | Snapshot dokumen invoice partner (`PartnerInvoice.snapshot`): halaman & PDF tetap sama walau partner/pengaturan berubah atau invoice di-VOID | Selesai |
| 5.7 | Landing page publik di `/` (konten dari data usaha + katalog layanan aktif, tanpa klaim fitur yang belum ada) | Selesai |

> Catatan lanjutan antar sesi kerja (ringkasan status, keputusan desain Tahap 4b, backlog
> Tahap 5, dan resep QA runtime) ada di [`PROGRESS.md`](./PROGRESS.md).

## Modul yang tersedia

| Halaman | Fungsi |
| --- | --- |
| `/` | Landing page publik (semua pengunjung); saat sudah login tombolnya menjadi **Buka Dashboard** ke `/dashboard` atau `/portal` |
| `/settings` | Identitas bisnis, prefix dokumen, pajak & kebijakan diskon, branding invoice, template WhatsApp |
| `/users` | Akun staf & partner: role, status, reset password, proteksi Owner terakhir |
| `/audit` | Jejak aktivitas (aktor, aksi, entitas, before/after) dengan filter |
| `/whatsapp` | Status provider, uji kirim, riwayat notifikasi (SENT/SIMULATED/FAILED) |
| `/partners` | Data partner B2B: PIC, termin, limit kredit, siklus tagihan, status |
| `/partner-ops` | Intake batch (item masuk), pengiriman ke partner, rekonsiliasi selisih + detail batch |
| `/partner-invoices` | Invoice rekap partner: pilih periode/pesanan, catat pembayaran, cetak/PDF, VOID |
| `/expenses` | Pengeluaran operasional + rekap per kategori/bulan |
| `/targets` | Target harian/bulanan/tahunan dan realisasi dari pembayaran masuk |
| `/reports` | KPI, pendapatan harian, per layanan, per partner, metode bayar + ekspor `.xlsx` |
| `/portal/*` | Portal partner: ringkasan, pesanan, invoice + detail/unduh PDF, laporan 6 bulan, profil |

Catatan:

- **Landing page `/`** adalah satu-satunya halaman yang boleh diindeks mesin pencari. Layanan &
  harga diambil lewat `publicServiceHighlights()` (`src/lib/services.ts`, hanya baris `active: true`,
  urut kategori lalu harga); kolom kontak hanya tampil bila diisi di `/settings`, dan CTA pemesanan
  diarahkan ke WhatsApp hanya bila nomor valid (8–15 digit). Landing tetap tampil (dengan empty state)
  walau database mati; seksi Layanan/Harga dan tautan `#harga` otomatis hilang bila tidak ada layanan
  aktif. Area login `(app)`, `/login`, dan `/lacak` diberi `noindex` lewat metadata masing-masing.
- **Lacak pesanan publik** tersedia di `/lacak` (input nomor pesanan, tanpa login) lewat `GET /api/track`
  (`src/lib/tracking.ts`). Endpoint ini hanya mengembalikan kolom non-sensitif (status, tanggal, nama
  pelanggan, rincian layanan, status bayar — tanpa total, diskon, no. HP, atau alamat) dan dibatasi
  rate-limit per IP (`rateLimit` di `src/lib/api.ts`).
- **Ekspor Excel** memakai `exceljs` di server (`/api/reports/export`) dan mencatat
  `REPORT_EXPORT` di audit log. Tombolnya hanya tampil untuk role dengan izin
  `reports.export`.
- **Cetak invoice** tetap memakai dialog cetak browser, dan invoice pesanan maupun invoice rekap
  partner juga bisa diunduh sebagai **PDF native** (`GET /api/invoices/[id]/pdf`,
  `GET /api/partner-invoices/[id]/pdf`, tombol *Unduh PDF*) yang dirender dengan `pdf-lib`
  (`pdf-kit.ts` dipakai bersama). Akun portal partner mengunduh invoice miliknya lewat
  `/api/portal/invoices/[id]/pdf`.
- **Aset logo:** logo invoice ditampilkan dengan `object-contain` (web) dan `drawImage` (PDF) yang
  memusatkan **seluruh kanvas gambar**. Agar logo tampak tepat di tengah pada invoice web maupun PDF,
  unggah logo yang sudah di-crop rapat (**tanpa ruang transparan/putih yang tidak simetris** di
  sekelilingnya). PDF native (`pdf-lib`) hanya menanamkan **PNG/JPEG** — logo **WebP** tidak muncul
  di file PDF hasil export (hanya di web). Sistem mempertahankan rasio aspek (tanpa distorsi/
  pemotongan); file asli tidak pernah diedit — yang disimpan adalah salinan di `UPLOAD_DIR`
  (direktori persisten di luar folder build).
- **Hapus pesanan permanen** hanya untuk Owner dan hanya pada pesanan batal tanpa
  pembayaran/invoice (tombol *Hapus permanen* di detail pesanan); aturan lengkapnya ada di
  bagian "Aturan bisnis penting".
- **Backup & restore** database dijelaskan di bagian Database (`npm run db:backup`,
  `pg_restore`, retensi 14 hari, log di `backups/backup.log`).
- **Hak akses partner ops:** halaman `/partner-ops` butuh izin `partner.ops`
  (Operator/Admin/Owner), sedangkan `/partner-invoices` butuh `partner.invoice`
  (Admin/Owner). Kasir dan akun portal partner tidak melihat menu ini.
- **Pembayaran invoice partner** tampil di `/payments` sebagai kuitansi per pesanan
  (kolom invoice partner terisi) sehingga kas dan laporan penjualan tetap satu sumber.
- **Mengubah pesanan setelah ditagihkan** ditolak bila menyentuh nominal: total invoice partner dan
  alokasi diskonnya sudah dibekukan, jadi subtotal/diskon/biaya/total harus tetap sampai invoice
  tersebut di-VOID. Perubahan non-nominal (catatan, estimasi selesai) tetap boleh dan banner di
  detail pesanan menampilkan nomor invoice partner terkait.
- **Index database untuk partner:** selain index per kolom, ada index komposit
  `(partnerId, receivedAt)` pada `Order` & `IntakeBatch`, `(partnerId, dispatchedAt)` pada
  `DispatchBatch`, `(partnerId, issuedAt)` pada `PartnerInvoice`, `(partnerId, createdAt)` pada
  `ReconciliationAdjustment`, dan `(partnerInvoiceId, paidAt)` pada `Payment`
  (migrasi `20261021130000_partner_query_indexes`).

