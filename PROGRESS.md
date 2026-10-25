# Buna Laundry — Catatan Progress & Rencana Lanjutan

Dokumen ini adalah **titik lanjut antar sesi**. Terakhir diperbarui: 21 Oktober 2026
(setelah Tahap 4b selesai + QA runtime + Tahap 5.1–5.6).

## 1. Ringkasan status

| Tahap | Cakupan | Status |
| --- | --- | --- |
| 1 | Fondasi: auth/RBAC, dashboard, pelanggan, layanan & treatment, pengaturan | Selesai |
| 2 | Pesanan (retail), pembayaran & refund, pembatalan, audit | Selesai |
| 3 | Invoice/nota + tautan publik + cetak, laporan & ekspor Excel, pengeluaran, target, pengguna, audit log, WhatsApp | Selesai |
| 4 | Partner: data partner + portal (pesanan/invoice/laporan/profil) | Selesai |
| **4b** | **Operasional partner (intake → dispatch → rekonsiliasi) & invoice partner** | **Selesai** |
| **5.1** | **Hapus pesanan aman: `Payment` cascade, invoice/partner invoice `Restrict`, guard + endpoint Owner** | **Selesai** |
| **5.2** | **Rate limit login: 5 gagal per email+IP → kunci 15 menit, audit, 429 + Retry-After** | **Selesai** |
| **5.3** | **Tes penomoran dokumen (fake `Counter`) & snapshot invoice (build/parse)** | **Selesai** |
| **5.4** | **Backup otomatis `pg_dump -Fc` + retensi + log + uji restore** | **Selesai** |
| **5.5** | **Ekspor PDF native (`GET /api/invoices/[id]/pdf`) + tombol Unduh PDF** | **Selesai** |
| **5.6** | **PDF + notifikasi WhatsApp invoice partner, index komposit, detail invoice portal, guard ubah pesanan tertagih** | **Selesai** |
| **5.6+** | **Snapshot dokumen invoice partner (`PartnerInvoice.snapshot`): halaman & PDF tetap sama setelah partner/pengaturan berubah atau invoice di-VOID** | **Selesai** |
| **5.7** | **Landing page publik di `/`: konten dari pengaturan + katalog layanan aktif, tanpa klaim fitur yang belum ada, halaman login tetap `noindex`** | **Selesai** |

Bukti verifikasi terakhir (semua dijalankan dari folder ini):

- `npm run typecheck` → bersih tanpa error.
- `npm test` → **195 tes lolos** (12 file: pricing, format, validation, partner-ops, partner-invoices,
  login-throttle, order-delete, order-edit, numbering, invoices, invoice-pdf, partner-invoice-pdf).
- `npm run build` → sukses; termasuk rute `/api/invoices/[id]/pdf`, `/api/partner-invoices/[id]/pdf`,
  `/api/portal/invoices/[id]/pdf`, halaman `/portal/invoices/[id]`, dan `DELETE /api/orders/[id]`.
- QA runtime Tahap 4b di server produksi (port 3010, database nyata) → **54 PASS / 0 FAIL**.
- QA runtime Tahap 5.2 → 5×401 dengan sisa percobaan menurun, percobaan ke-6 **429 + `Retry-After: 900`**,
  lock bertahan setelah server restart, kombinasi email+IP lain tidak terpengaruh, dan login yang benar
  menghapus counter.
- QA Tahap 5.1 (skrip sementara, 12 pemeriksaan) → cascade pembayaran terhapus, notifikasi jadi
  `orderId = null`, invoice & invoice partner menolak hapus (`P2003`), guard mengembalikan 409.
- QA Tahap 5.4 → `npm run db:backup` menghasilkan dump 0,08 MB, `pg_restore -l` membaca 200 entri,
  retensi menghapus dump lama, dan restore ke database uji `buna_laundry_restore` menghasilkan
  3 order / 2 payment / 5 user (lalu database uji dihapus).
- QA Tahap 5.5 → `GET /api/invoices/[id]/pdf` tanpa sesi `401`, dengan sesi `200 application/pdf`
  2.988 byte berawalan `%PDF-`; `DELETE /api/orders/[id]` → `200` untuk pesanan batal bersih dan
  `409` (`HAS_PAYMENT`) untuk pesanan yang sudah dibayar.
- QA Tahap 5.6 (server :3010, database nyata) → invoice partner uji terbit `201` + notifikasi
  `SIMULATED`; PDF staf & portal `200 application/pdf` 3.023 byte (`%PDF-`), tanpa sesi `401`,
  sesi staf di rute portal `403`; halaman portal & staf `200`; `PATCH` pesanan tertagih dengan
  nominal berubah `409`, tanpa perubahan nominal `200`; VOID `200`; seluruh data QA dihapus.
- QA snapshot invoice partner (server :3010, database nyata) → invoice `201` menyimpan `snapshot`;
  setelah `Partner.name` diubah, detail dan PDF tetap menampilkan nama lama; VOID `200` dan dokumen
  tetap berisi 1 baris pesanan (sebelum snapshot: kosong); PDF `200` 2.995 byte (`%PDF-`);
  data QA + sesi/audit login dibersihkan (kembali 3 order / 2 payment / 11 sesi / 17 audit).
- Cek tautan sidebar: 21 `href` di `src/lib/nav.ts` semuanya punya `page.tsx` (tidak ada tautan 404).
- Cek dokumen ini: 77 path file yang disebut di bawah semuanya ada, dan 37 file modul partner
  (`partner-ops`, `partner-invoices`, `components/partner`, `src/lib/partner*`, API invoice partner)
  semuanya tercatat di sini.

Status environment saat dokumen ini disimpan: PostgreSQL **berjalan** (port 5433), data baseline
utuh, tidak ada file `tmp-*`, port 3000/3010 bebas, dan `git` belum dipakai.

## 2. Kondisi repository saat ini

- Folder ini **belum menjadi repo git** (`git status` → *not a git repository*), jadi tidak ada
  commit/riwayat; kelanjutan proyek mengandalkan dokumen ini. `.gitignore` sudah tersedia dan sudah
  mengabaikan `node_modules`, `.next`, `.env`, `*.log`, dan `*.tsbuildinfo` bila nanti ingin memakai
  git: `git init; git add -A; git commit -m "Tahap 4b: operasional partner + invoice partner selesai"`.
- Tidak ada file sementara (`tmp-*`) yang tertinggal; server QA di port 3010 sudah dimatikan.
- Cluster PostgreSQL lokal **sedang berjalan** (lihat bagian 3).

### File baru di Tahap 4b

```
src/lib/partner-ops.ts                                  # domain intake/dispatch/rekonsiliasi
src/lib/partner-ops.test.ts                             # 19 tes (fungsi murni)
src/lib/partner-invoices.ts                             # domain invoice rekap partner
src/lib/partner-invoices.test.ts                        # 17 tes (fungsi murni)
src/components/partner/partner-invoice-document.tsx      # dokumen invoice siap cetak
src/app/(app)/partner-ops/page.tsx                       # tab Intake / Pengiriman / Rekonsiliasi
src/app/(app)/partner-ops/[id]/page.tsx                  # detail batch (item, sisa, riwayat)
src/app/(app)/partner-ops/partner-ops-filters.tsx
src/app/(app)/partner-ops/intake-table.tsx
src/app/(app)/partner-ops/intake-history.tsx             # tabel pengiriman + penyesuaian + pesanan
src/app/(app)/partner-ops/intake-lines-table.tsx
src/app/(app)/partner-ops/intake-status-button.tsx
src/app/(app)/partner-ops/intake-create-button.tsx
src/app/(app)/partner-ops/intake-form.tsx
src/app/(app)/partner-ops/partner-item-editor.tsx        # editor item multi-baris (berat & kondisi)
src/app/(app)/partner-ops/dispatch-table.tsx
src/app/(app)/partner-ops/dispatch-create-button.tsx
src/app/(app)/partner-ops/dispatch-form.tsx              # bisa prefill dari sisa intake
src/app/(app)/partner-ops/outstanding-batches.tsx        # panel sisa per batch
src/app/(app)/partner-ops/adjustment-table.tsx
src/app/(app)/partner-ops/reconcile-adjust-button.tsx
src/app/(app)/partner-invoices/page.tsx                  # daftar + KPI + filter
src/app/(app)/partner-invoices/partner-invoice-form.tsx  # terbitkan invoice (periode → pesanan)
src/app/(app)/partner-invoices/partner-invoice-create-button.tsx
src/app/(app)/partner-invoices/partner-invoice-filters.tsx
src/app/(app)/partner-invoices/partner-invoice-table.tsx
src/app/(app)/partner-invoices/[id]/page.tsx             # dokumen printable + ringkasan bayar
src/app/(app)/partner-invoices/[id]/partner-invoice-toolbar.tsx  # cetak + bayar + VOID
src/app/api/partner-ops/intake/route.ts                  # GET daftar, POST intake baru
src/app/api/partner-ops/intake/[id]/route.ts             # GET detail, PATCH mulai proses
src/app/api/partner-ops/dispatch/route.ts                # GET daftar, POST pengiriman
src/app/api/partner-ops/reconcile/route.ts               # GET sisa, POST penyesuaian
src/app/api/partner-invoices/route.ts                    # GET daftar, POST terbitkan
src/app/api/partner-invoices/billable/route.ts           # GET pesanan belum tertagih
src/app/api/partner-invoices/[id]/route.ts               # GET detail
src/app/api/partner-invoices/[id]/payments/route.ts      # POST catat pembayaran
src/app/api/partner-invoices/[id]/void/route.ts          # POST batalkan (VOID)
```

### File yang diubah di Tahap 4b

```
src/lib/nav.ts                  # menu /partner-ops (PackageOpen, izin partner.ops) &
                                # /partner-invoices (FileSpreadsheet, izin partner.invoice)
src/lib/validation.ts           # skema intake/dispatch/adjustment/partnerInvoice/partnerPayment/void
src/lib/validation.test.ts      # 29 tes (termasuk skema baru)
src/lib/partner-ops.ts          # IntakeBatchDetail pakai select eksplisit + roundSigned
src/lib/partners.ts             # service partner (list/detail/simpan/status/ringkasan) + partnerOptions
README.md                       # struktur, aturan bisnis, status, tabel modul, catatan
```

### File baru di Tahap 5.2 (rate limit login)

```
src/lib/login-throttle.ts                                          # aturan murni + penyimpanan LoginAttempt
src/lib/login-throttle.test.ts                                     # 20 tes (fungsi murni, tanpa DB)
prisma/migrations/20261021111903_login_throttle/migration.sql      # tabel LoginAttempt (aditif)
```

### File yang diubah di Tahap 5.2

```
src/app/api/auth/login/route.ts   # cek lock sebelum verifikasi password, audit LOGIN_FAILED/LOGIN_LOCKED,
                                  # 429 + header Retry-After, reset counter saat login sukses
prisma/schema.prisma              # model LoginAttempt (@@unique email+ip, index lockedUntil/updatedAt)
PROGRESS.md / README.md           # status & catatan Tahap 5.2
```

### File baru di Tahap 5.1 / 5.3 / 5.4 / 5.5

```
src/lib/order-delete.ts                                             # aturan hapus pesanan + deleteOrder (FOR UPDATE)
src/lib/order-delete.test.ts                                        # 14 tes guard (tanpa DB)
src/lib/numbering.test.ts                                           # 13 tes (tx Counter palsu di memori)
src/lib/invoices.test.ts                                            # 23 tes build & parse snapshot
src/lib/invoice-pdf.ts                                              # renderer PDF A4 dengan pdf-lib
src/lib/invoice-pdf.test.ts                                         # 8 tes (PDF valid, multi-halaman, data kosong)
src/app/api/invoices/[id]/pdf/route.ts                              # GET unduhan PDF (application/pdf)
scripts/backup.ps1                                                  # pg_dump -Fc, retensi, verifikasi, log
prisma/migrations/20261021113926_payment_cascade_order/migration.sql # FK Payment CASCADE, Invoice RESTRICT
```

### File yang diubah di Tahap 5.1 / 5.3 / 5.4 / 5.5

```
prisma/schema.prisma                                # Payment→Order Cascade, Invoice→Order Restrict,
                                                    # komentar untuk NotificationLog (SetNull) & PartnerInvoiceOrder
src/lib/constants.ts                                # izin baru orders.delete (hanya OWNER)
src/lib/orders.ts                                   # orderInclude menyertakan invoiceLinks (tombol hapus)
src/app/api/orders/[id]/route.ts                    # handler DELETE (Owner, 409 + daftar blockers)
src/app/(app)/orders/[id]/page.tsx                  # hitung canDelete
src/app/(app)/orders/[id]/order-actions.tsx         # tombol "Hapus permanen" + dialog konfirmasi
src/app/(app)/invoices/[id]/invoice-toolbar.tsx     # tombol "Unduh PDF", label cetak jadi "Cetak"
package.json                                        # skrip db:backup
.gitignore                                          # folder backups/
PROGRESS.md / README.md                             # status, aturan bisnis, catatan operasional
```

### File baru di Tahap 5.6

```
src/lib/pdf-kit.ts                                              # primitif PDF bersama (konstanta, wrapText, pdfSafeText)
src/lib/partner-invoice-pdf.ts                                  # renderer PDF invoice partner (A4, multi-halaman)
src/lib/partner-invoice-pdf.test.ts                             # 6 tes (valid, multi-halaman, data kosong, WinAnsi)
src/lib/order-edit.ts                                           # guard murni perubahan pesanan tertagih
src/lib/order-edit.test.ts                                      # 14 tes (nominal berubah vs non-nominal)
src/app/api/partner-invoices/[id]/pdf/route.ts                  # GET PDF invoice partner (izin partner.invoice)
src/app/api/portal/invoices/[id]/pdf/route.ts                   # GET PDF untuk akun portal (cek partnerId sesi)
src/app/(app)/portal/invoices/[id]/page.tsx                     # detail invoice read-only + Unduh PDF
prisma/migrations/20261021130000_partner_query_indexes/migration.sql # 6 index komposit query partner
```

### File yang diubah di Tahap 5.6

```
src/lib/invoice-pdf.ts                       # memakai pdf-kit (pdfSafeText tetap diekspor)
src/lib/orders.ts                            # invoiceLinks menyertakan invoiceNo + guard billedOrderEditBlocker
src/lib/partner-invoices.ts                  # notifikasi PARTNER_INVOICE + perbaikan orderCount
src/lib/whatsapp.ts                          # sendPartnerInvoiceNotification (dedupe per invoice)
src/lib/settings.ts                          # template default PARTNER_INVOICE
src/lib/constants.ts                         # event PARTNER_INVOICE + label
src/lib/portal.ts                            # portalInvoiceDetail (cek kepemilikan partner)
prisma/schema.prisma                         # index komposit Order/PartnerInvoice/Payment/IntakeBatch/
                                             # DispatchBatch/ReconciliationAdjustment
src/app/(app)/orders/[id]/page.tsx           # banner "terkunci" + tautan invoice partner
src/app/(app)/partner-invoices/[id]/partner-invoice-toolbar.tsx # tombol Cetak + Unduh PDF
src/app/(app)/partner-invoices/partner-invoice-form.tsx         # toast status notifikasi
src/app/(app)/portal/invoices/page.tsx       # nomor invoice menjadi tautan detail
src/app/(app)/settings/settings-form.tsx     # variabel preview template partner
PROGRESS.md / README.md                      # status, aturan bisnis, resep QA 5.6
```

### File baru/berubah di penyempurnaan pasca-5.6 (snapshot invoice partner)

```
prisma/migrations/20261021140000_partner_invoice_snapshot/migration.sql # kolom PartnerInvoice.snapshot
prisma/schema.prisma                         # PartnerInvoice.snapshot String? + komentar alasan
src/lib/partner-invoices.ts                  # tipe snapshot, buildPartnerInvoiceSnapshot,
                                             # parsePartnerInvoiceSnapshot, penulisan saat create,
                                             # getPartnerInvoice memakai snapshot, partnerInvoiceBusiness
src/lib/partner-invoices.test.ts             # +6 tes build/parse snapshot (total 23)
src/lib/partner-invoice-pdf.ts               # komentar alur snapshot
src/lib/partner-invoice-pdf.test.ts          # fixture detail menyertakan snapshot: null
src/app/(app)/partner-invoices/[id]/page.tsx # kop dokumen dari partnerInvoiceBusiness
src/app/(app)/portal/invoices/[id]/page.tsx  # kop dokumen dari partnerInvoiceBusiness
src/app/api/partner-invoices/[id]/pdf/route.ts # kop PDF dari snapshot
src/app/api/portal/invoices/[id]/pdf/route.ts  # kop PDF dari snapshot (portal)
PROGRESS.md / README.md                      # status, risiko 19 selesai, catatan snapshot
```


## 3. Cara menjalankan dari nol (sesi berikutnya)

```powershell
npm install                       # bila node_modules hilang
npm run db:start                  # cluster portabel C:\pgsql, data C:\pgsql\data, port 5433
npm run db:status                 # pastikan "PostgreSQL berjalan"
npm run dev                       # http://localhost:3000
```

- `.env` sudah ada di folder ini (berisi `DATABASE_URL`, `SESSION_SECRET`, dsb.).
  `.env.example` jadi acuan variabel yang dibutuhkan.
- Akun demo (password semua: `Buna12345!`):
  `owner@bunalaundry.id` (OWNER), `admin@bunalaundry.id` (ADMIN),
  `kasir@bunalaundry.id` (CASHIER), `operator@bunalaundry.id` (OPERATOR),
  `partner@mitrasenja.id` (PARTNER, terhubung ke partner "Mitra Senja").
- Setelah reboot, cluster PostgreSQL tidak otomatis jalan → jalankan `npm run db:start`.
- Cluster boleh dimatikan kalau tidak dipakai: `npm run db:stop` (data tetap aman di `C:\pgsql\data`).

> **Quirk `npm run db:start`:** perintah ini kadang tidak mengembalikan output di terminal
> (terlihat "menggantung") karena `pg_ctl -w start` menahan stdout. Cluster tetap menyala —
> jangan diulang-ulang, cukup cek dengan `npm run db:status` atau
> `Get-NetTCPConnection -LocalPort 5433 -State Listen`. Kalau sudah listen, lanjut saja.

## 4. Verifikasi cepat sebelum lanjut kerja

```powershell
npm run db:status        # bila "tidak berjalan" → npm run db:start (lihat quirk di atas)
npm run typecheck
npm test
npm run build
```

Hasil yang diharapkan: typecheck tanpa output error, `Tests 169 passed (169)`,
build berakhir `Compiled successfully`.

## 5. Data baseline database saat ini

Database sudah dikembalikan ke kondisi sebelum QA (tidak ada sisa data QA):

| Tabel | Jumlah |
| --- | --- |
| Order | 3 (1 di antaranya pesanan partner) |
| Payment | 2 |
| IntakeBatch / DispatchBatch / ReconciliationAdjustment | 0 / 0 / 0 |
| PartnerInvoice | 0 |
| Invoice | 0 (dokumen pesanan; dibuat lewat tombol Terbitkan invoice) |
| NotificationLog | 0 |
| Expense / RevenueTarget | 0 / 0 |
| Partner | 2 |
| User | 5 (owner, admin, kasir, operator, partner) |
| AuditLog / Session | 17 / 11 (runtime dari sesi kerja sebelumnya, bukan data QA) |
| LoginAttempt | 0 (tabel baru Tahap 5.2; baris hanya muncul setelah ada login gagal) |

- Pesanan partner baseline: `BL-ORD-20261021-9002` — status `WASHING`,
  `paymentStatus UNPAID`, total & sisa tagihan `258.000` (dipakai sebagai bahan QA Tahap 4b;
  sudah dikembalikan ke kondisi awal setelah diskon invoice dibalikkan).
- Baris `Session` dengan `userAgent = 'qa-script'` sudah dihapus karena sesi QA memakai token
  tetap (bukan lewat login).
- Cara memeriksa cepat isi database: `npm run db:studio`, atau `psql` ke
  `127.0.0.1:5433/buna_laundry`.

## 6. Keputusan desain (jangan diubah tanpa alasan)

1. **Sisa item dihitung, tidak disimpan.** `computeOutstandingLines` = `intake + penyesuaian − dispatch`,
   di-clamp ≥ 0, per kunci baris `lineKey(category, itemName, unit?)`. Status batch diturunkan dari
   sisa (`intakeStatusFor`): RECEIVED → PROCESSING → PARTIALLY_DISPATCHED → DISPATCHED.
2. **Dua fungsi pembulatan berbeda:**
   - `roundQty` (`src/lib/pricing.ts`) → membulatkan **dan** clamp ≥ 0 (untuk kuantitas fisik).
   - `roundSigned` (`src/lib/partner-ops.ts`, lokal) → 2 desimal, aman untuk nilai negatif
     (penyesuaian selisih, mis. barang hilang −1). Jangan pakai `roundQty` untuk penyesuaian.
3. **Dispatch divalidasi terhadap sisa**: melebihi sisa → 409, item di luar batch → 422.
   Penyesuaian juga divalidasi agar sisa tidak menjadi negatif.
4. **Invoice partner menagih sisa tagihan pesanan** yang belum pernah ditagih; dijaga
   `PartnerInvoiceOrder.orderId` unique (satu pesanan hanya boleh masuk satu invoice partner).
5. **Diskon invoice dibagi proporsional ke pesanan** (`distributeDiscount`: floor + sisa ke
   pesanan terakhir agar total selalu pas) dan **dibalikkan saat VOID**. Tanpa ini, pesanan tetap
   dianggap belum lunas setelah invoice berdiskon dibayar penuh.
6. **Pembayaran invoice dialokasikan FIFO ke pesanan** (`recordPartnerInvoicePayment`) sambil
   memperbarui `totalPaid/paidAmount/dueAmount/paymentStatus` tiap pesanan, lalu mencatat
   `Payment` per pesanan (muncul di `/payments` sebagai kuitansi biasa).
7. **VOID hanya untuk invoice tanpa pembayaran** — dokumen yang sudah dibayar tidak bisa dibatalkan (409).
8. **RBAC:** `/partner-ops` → izin `partner.ops` (Operator/Admin/Owner);
   `/partner-invoices` → izin `partner.invoice` (Admin/Owner). Akun portal partner tidak melihat menu ini.
9. **`IntakeBatchDetail.items` memakai `select` eksplisit** (bukan `BatchWithLines`) agar hasil query
   bisa dikirim ke client component (serializable).
10. **Mutasi selalu lewat `nextDocNumber`** (BL-IN / BL-OUT / BL-PINV / kuitansi) + audit log,
    sehingga nomor dokumen dan jejak aktivitas tetap konsisten dengan modul lain.

### Tambahan dari Tahap 5.2 (rate limit login)

11. **State throttle disimpan di tabel `LoginAttempt`**, bukan in-memory: lock bertahan setelah
    restart dan berlaku lintas instance. Kunci per pasangan `(email, ip)` — penyerang tidak bisa
    mengunci akun asli dari alamat lain.
12. **Kebijakan: 5 gagal dalam 15 menit → kunci 15 menit.** Kegagalan ke-5 tetap `401` (pesan
    "batas percobaan tercapai"); percobaan ke-6 dan seterusnya `429` + header `Retry-After` (detik).
    Jendela 15 menit dihitung dari kegagalan pertama (`firstFailureAt`) dan direset setelah lewat.
13. **Logika murni + `now` sebagai parameter** (`evaluateLoginThrottle`, `registerLoginFailure`)
    sehingga bisa diuji tanpa database. `recordLoginFailure` membaca + menulis dalam satu transaksi
    agar dua request paralel tidak mulai dari hitungan yang sama.
14. **Login sukses menghapus baris counter** (`clearLoginThrottle`), bukan hanya menolkan. Audit
    `LOGIN_FAILED` menyimpan `reason`, `failures`, `remainingAttempts`; `LOGIN_LOCKED` menyimpan
    `retryAfterSeconds` (dan `blocked: true` untuk percobaan saat masih terkunci). Password tidak
    pernah dicatat.
15. **Cleanup oportunistik 2% per kegagalan** (`maybePruneLoginAttempts`) menghapus baris lebih dari
    24 jam, tetapi **tidak pernah** menghapus baris yang lock-nya masih aktif.
16. **`rateLimit` per-IP lama dinaikkan ke 30 / 5 menit** dan hanya menjadi jaring pengaman untuk
    trafik rusak (mis. body JSON invalid); kebijakan sebenarnya adalah throttle email+IP di atas.

### Tambahan dari Tahap 5.1 / 5.3 / 5.4 / 5.5

17. **Hapus pesanan adalah operasi Owner, bukan alur harian.** `DELETE /api/orders/[id]` butuh izin
    `orders.delete` (hanya OWNER), status `CANCELLED`, tanpa pembayaran/refund, tanpa invoice, dan
    belum masuk invoice partner. Aturan murni ada di `orderDeletionBlockers`; `deleteOrder` mengunci
    baris (`SELECT ... FOR UPDATE`) agar pembayaran yang masuk bersamaan tidak lolos dari pemeriksaan.
18. **Perilaku FK dipilih per relasi:** `Payment.order` → **Cascade** (kuitansi milik pesanan),
    `Invoice.order` → **Restrict** (dokumen arsip), `PartnerInvoiceOrder.order` → **Restrict**
    (total invoice harus tetap cocok dengan barisnya), `NotificationLog.order` → **SetNull**
    (riwayat kirim tetap ada), item/treatment/riwayat status → Cascade.
19. **Penomoran diuji dengan `Counter` palsu di memori**, bukan database: `nextSequence` hanya
    membutuhkan `tx.counter.upsert`, sehingga key per periode, prefix dari Settings, padding, dan
    reset harian bisa diuji deterministik tanpa menyentuh DB.
20. **Snapshot invoice diuji dua arah tanpa database:** `buildInvoiceSnapshot` (pemetaan field,
    fallback nama partner/"Pelanggan", logo & warna aksen) dan `parseInvoiceSnapshot`
    (JSON rusak, `null`, array, field wajib hilang, data lama tanpa `payments`/`treatments`).
21. **PDF dibuat dari snapshot**, bukan data hidup; hanya status pembayaran dan sisa tagihan yang
    memakai nilai terbaru. Font standar Helvetica hanya mendukung WinAnsi, jadi `pdfSafeText`
    menormalkan tanda baca tipografis dan membuang karakter di luar Latin-1 (emoji/CJK).
22. **Backup memakai `pg_dump -Fc`** (bisa `pg_restore -l` dan restore selektif), retensi default
    14 hari, log di `backups/backup.log`, dan folder `backups/` di-.gitignore. Kredensial dibaca
    dari `.env` (bukan argumen CLI) agar tidak muncul di riwayat perintah.

## 7. Rencana lanjutan — Tahap 5 (status per item)

Urutan yang disarankan (dari yang paling berdampak ke paling opsional):

### 5.1 Cascade pembayaran saat pesanan dihapus — ✅ SELESAI (21 Okt 2026)

- **Skema:** `Payment.order` → `onDelete: Cascade` (migrasi `20261021113926_payment_cascade_order`).
  `Invoice.order` diubah dari Cascade → **Restrict** (dokumen arsip), `PartnerInvoiceOrder.order`
  eksplisit **Restrict** (pesanan yang sudah ditagihkan tidak boleh hilang), `NotificationLog.order`
  **SetNull** (riwayat WhatsApp tetap ada; default Prisma untuk relasi opsional, kini diberi komentar).
- **Guard aplikasi:** `src/lib/order-delete.ts` — `orderDeletionBlockers` (murni) menolak pesanan yang
  bukan `CANCELLED`, sudah punya pembayaran/refund, sudah ber-invoice, atau sudah masuk invoice
  partner. `deleteOrder` mengunci baris (`SELECT ... FOR UPDATE`) sebelum memeriksa dan menghapus.
- **Endpoint & UI:** `DELETE /api/orders/[id]` dengan izin baru `orders.delete` (hanya OWNER).
  Tombol **Hapus permanen** di detail pesanan muncul hanya bila `canDelete` (CANCELLED, tanpa
  pembayaran/invoice/invoice partner), memakai dialog konfirmasi.
- **Verifikasi:** skrip tsx sementara (12 pemeriksaan) — pesanan batal bersih terhapus; pembayaran ikut
  terhapus (cascade) sementara notifikasi menjadi `orderId = null`; hapus pesanan ber-invoice dan
  ber-invoice partner ditolak database (`P2003`); guard mengembalikan `HAS_PAYMENT`, `HAS_INVOICE`,
  `HAS_PARTNER_INVOICE`, `NOT_CANCELLED`; id tak dikenal → 404. QA HTTP: `DELETE` → `200` untuk
  pesanan bersih dan `409` + daftar blockers untuk pesanan yang sudah dibayar.

### 5.2 Rate limit login — ✅ SELESAI (21 Okt 2026)

- **Yang dibuat:** `src/lib/login-throttle.ts` (fungsi murni `evaluateLoginThrottle`,
  `registerLoginFailure`, `formatRetryAfter` + penyimpanan `readLoginThrottleState`,
  `recordLoginFailure`, `clearLoginThrottle`, `pruneLoginAttempts`), tabel `LoginAttempt`
  (migrasi `20261021111903_login_throttle`), dan 20 tes di `login-throttle.test.ts`.
- **Perilaku terpasang:** 5 gagal dalam 15 menit per `(email, ip)` → kunci 15 menit. Kegagalan
  ke-1..5 → `401` dengan sisa percobaan; ke-6 dst → `429` + `Retry-After` (detik) dan pesan
  "Terlalu banyak percobaan login. Coba lagi dalam 15 menit." Login sukses menghapus counter.
  Audit: `LOGIN_FAILED` (reason/failures/remainingAttempts) dan `LOGIN_LOCKED`
  (retryAfterSeconds, `blocked: true` saat masih terkunci).
- **QA runtime:** 6× salah → `401,401,401,401,401,429`; lock bertahan setelah restart server;
  email sama dari IP lain dan email lain dari IP terkunci tetap `401`; login benar menghapus baris.
- **Catatan:** baris `LoginAttempt` dibersihkan otomatis (probabilistik 2%, retensi 24 jam).
  Kalau nanti perlu multi-instance dengan trafik tinggi, pertimbangkan Redis atau job harian.

### 5.3 Tes tambahan (penomoran dokumen & snapshot invoice) — ✅ SELESAI (21 Okt 2026)

- `src/lib/numbering.test.ts` (13 tes): `dateStamp` memakai tanggal WIB (bukan UTC), `nextSequence`
  menaikkan counter per key dan melanjutkan nilai lama, `nextDocNumber` (prefix bawaan & dari Settings,
  padding, reset per hari, nomor di atas 9999), dan `nextCode` (CUS/PTR, prefix khusus, counter
  terpisah dari dokumen). Dipakai `tx` palsu dengan `counter.upsert` di memori — tidak butuh database.
- `src/lib/invoices.test.ts` (23 tes): `buildInvoiceSnapshot` (identitas bisnis, logo & warna aksen,
  pelanggan retail/partner/"Pelanggan", item + treatment, pembayaran, total konsisten) dan
  `parseInvoiceSnapshot` (round-trip, JSON rusak/`null`/array/angka/string → `null`, field wajib
  hilang → `null`, data lama tanpa `payments`/`treatments` tetap terbaca).
- Keduanya murni sehingga ikut berjalan di `npm test` tanpa menyentuh database dev.

### 5.4 Backup otomatis — ✅ SELESAI (21 Okt 2026)

- `scripts/backup.ps1`: membaca `DATABASE_URL` dari `.env`, mencari `pg_dump`/`pg_restore` di
  `%BUNA_PG_HOME%\bin` → `C:\pgsql\bin` → PATH, menulis `backups/buna-YYYYMMDD-HHmmss.dump`
  (`--format=custom --no-owner --no-privileges`), memverifikasi dengan `pg_restore -l`, retensi
  default 14 hari (hanya `buna-*.dump`), log ke `backups/backup.log`, dan keluar kode 1 bila gagal
  (aman untuk Task Scheduler).
- `npm run db:backup` (opsi: `npm run db:backup -- -RetentionDays 30` atau `-SkipVerify`);
  folder `backups/` sudah masuk `.gitignore`.
- **Verifikasi:** dump 0,08 MB dengan 200 entri; dump lama (30 hari) terhapus saat `-RetentionDays 7`;
  restore ke database uji `buna_laundry_restore` → 3 order / 2 payment / 5 user / 3 migrasi,
  lalu database uji dihapus.
- **Penjadwalan harian (Task Scheduler):** aksi `powershell.exe` dengan argumen
  `-NoProfile -ExecutionPolicy Bypass -File <folder>\scripts\backup.ps1`, *Start in* = folder proyek.
- **Restore manual:** `pg_restore -l backups\buna-....dump` (inspeksi), lalu
  `createdb buna_laundry_restore` + `pg_restore -d buna_laundry_restore --no-owner backups\buna-....dump`.

### 5.5 Ekspor PDF native — ✅ SELESAI (21 Okt 2026)

- `src/lib/invoice-pdf.ts` merender A4 dengan `pdf-lib`: kop bisnis (tagline, alamat, kontak, warna
  aksen), blok pelanggan & detail pesanan, tabel item + treatment/catatan, ringkasan biaya
  (diskon/pajak/ongkos), status pembayaran terbaru (Dibayar/Sisa), riwayat pembayaran, serta
  syarat/info pembayaran/footer dan nomor halaman. Tabel otomatis pindah halaman bila panjang.
- `GET /api/invoices/[id]/pdf` (izin `invoices.view`) → `application/pdf` +
  `Content-Disposition: attachment`; tombol **Unduh PDF** ada di toolbar invoice (sebelah **Cetak**).
- Isi dokumen diambil dari snapshot; teks dinormalkan (`pdfSafeText`) karena font standar hanya WinAnsi.
- **Verifikasi:** 8 tes (`%PDF-`, satu halaman untuk invoice kecil, lebih dari satu halaman untuk 60
  item, data opsional kosong tetap aman) + QA HTTP: tanpa sesi `401`, dengan sesi `200 application/pdf`
  sebesar 2.988 byte.
- Invoice partner memakai renderer terpisah (`partner-invoice-pdf.ts`) yang dibangun di 5.6; isinya
  kini dibaca dari `PartnerInvoice.snapshot` (lihat 5.6, penyempurnaan pasca-5.6).

### 5.6 PDF & operasional invoice partner (selesai)
- **PDF native invoice partner:** `src/lib/partner-invoice-pdf.ts` (A4, multi-halaman, termasuk
  riwayat pembayaran) memakai primitif bersama `src/lib/pdf-kit.ts`; rute
  `GET /api/partner-invoices/[id]/pdf` (izin `partner.invoice`) dan tombol **Unduh PDF** di toolbar
  (tombol print kini dilabeli **Cetak**).
- **Portal partner:** halaman `/portal/invoices/[id]` menampilkan dokumen read-only + tombol
  **Unduh PDF** lewat `GET /api/portal/invoices/[id]/pdf`; kepemilikan diperiksa dari `partnerId`
  sesi (`portalInvoiceDetail`), invoice milik partner lain → 404.
- **Notifikasi WhatsApp:** event `PARTNER_INVOICE` (template bisa diubah di `/settings`) dikirim ke
  nomor partner setelah invoice terbit; tercatat di `NotificationLog` dengan `dedupeKey`
  `partner-invoice:<id>` dan berstatus `SIMULATED` saat mode simulasi aktif.
- **Index komposit:** migrasi `20261021130000_partner_query_indexes` menambah
  `Order(partnerId, receivedAt)`, `PartnerInvoice(partnerId, issuedAt)`,
  `Payment(partnerInvoiceId, paidAt)`, `IntakeBatch(partnerId, receivedAt)`,
  `DispatchBatch(partnerId, dispatchedAt)`, dan `ReconciliationAdjustment(partnerId, createdAt)`.
  Pagination `/partner-ops`, `/partner-invoices`, dan `/portal/invoices` memang sudah ada.
- **Guard ubah pesanan tertagih:** `src/lib/order-edit.ts` (`billedOrderEditBlocker`) menolak
  perubahan nominal pada pesanan yang punya baris invoice partner (409 + nomor invoice), sedangkan
  perubahan non-nominal (catatan, estimasi) tetap boleh. Detail pesanan menampilkan banner dan
  tautan ke invoice terkait.
- **Perbaikan kecil:** `orderCount` pada respons pembuatan invoice kini memakai jumlah pesanan yang
  benar (sebelumnya `orderIds.length`, sehingga 0 saat memakai mode periode).
- **Verifikasi:** 20 tes baru (6 PDF partner + 14 guard), total **189**; QA HTTP di :3010 (lihat §1).
- **Snapshot dokumen (penyempurnaan pasca-5.6):** migrasi
  `20261021140000_partner_invoice_snapshot` menambah `PartnerInvoice.snapshot` (JSON teks, nullable).
  `buildPartnerInvoiceSnapshot` membekukan kop bisnis, identitas partner, nominal, dan baris pesanan
  (termasuk item) saat terbit; `getPartnerInvoice` memakai snapshot untuk halaman & PDF, sedangkan
  status dan riwayat pembayaran tetap live. Invoice lama tanpa snapshot dirender dari relasi
  (`parsePartnerInvoiceSnapshot` → `null`). Ini juga memperbaiki dokumen VOID yang sebelumnya
  kehilangan seluruh baris pesanan karena `PartnerInvoiceOrder` dihapus saat pembatalan.
  **Verifikasi:** 6 tes baru (build/parse), total **195**; QA runtime lihat §1.

## 8. Resep QA runtime (kalau perlu uji ulang end-to-end)

QA Tahap 4b dijalankan di server produksi port 3010 dengan database nyata lewat skrip sementara
(semua sudah dihapus). Resep mengulang:

1. `npm run build` lalu `npm run start -- -p 3010`. Mode produksi memakai cookie sesi `Secure`,
   sehingga cookie tidak terkirim lewat `http://localhost`.
2. Karena itu QA memakai **sesi token tetap**: hitung `sha256(token)` (mis. `qa-owner-token`,
   `qa-operator-token`, `qa-partner-token`), lalu sisipkan baris ke tabel `Session`
   (`id = hash`, `userId` sesuai akun, `expiresAt` jauh ke depan, `userAgent = 'qa-script'`)
   memakai skrip `tsx` + PrismaClient.
3. Di PowerShell buat `New-Object Microsoft.PowerShell.Commands.WebRequestSession`, tambahkan cookie
   `buna_session=<token>` (tanpa flag `Secure`), lalu pakai `Invoke-RestMethod -WebSession $sess`
   untuk POST/PATCH. Untuk halaman HTML cukup
   `curl.exe -s -o NUL -w "%{http_code}" <url>`.
4. Alur yang diuji: intake → dispatch sebagian → tolak over-dispatch & item di luar batch →
   rekonsiliasi selisih → dispatch penuh → daftar pesanan bisa ditagih → terbitkan invoice (+diskon)
   → tolak double-billing → tolak overpay → bayar penuh → cek pesanan menjadi PAID → VOID &
   pemulihan pesanan; sekaligus cek RBAC tiap role.
5. **Wajib dibersihkan setelah selesai:** hapus data QA (invoice partner, batch, penyesuaian, pesanan
   QA), hapus `Session` dengan `userAgent = 'qa-script'`, hapus `AuditLog` dengan
   `createdAt >=` waktu mulai QA, lalu `Stop-Process` server 3010 dan pastikan port bebas
   (`Get-NetTCPConnection -LocalPort 3010`).
6. **Uji throttle login (Tahap 5.2), tanpa sesi:** kirim `POST /api/auth/login` dengan header
   `x-forwarded-for` berbeda per skenario. Di PowerShell, tulis body JSON ke file (`tmp-body.json`)
   lalu `curl.exe --data-binary '@tmp-body.json'` agar quoting tidak rusak. Skrip yang dipakai:
   5× password salah → `401` dengan sisa percobaan menurun; ke-6 → `429` + `Retry-After: 900`;
   restart server lalu ulangi → tetap `429` (bukti lock ada di database); email sama dari IP lain
   dan email lain dari IP terkunci → tetap `401`; login benar → `200` dan baris counter hilang.
   Bersihkan: `deleteMany` semua `LoginAttempt`, lalu hapus `AuditLog`/`Session` sejak waktu mulai QA.
7. **Uji PDF & hapus pesanan (Tahap 5.1/5.5).** Siapkan satu invoice uji (pesanan + invoice langsung
   lewat Prisma, atau `issueInvoice`), tambahkan cookie sesi seperti langkah 2, lalu:
   `curl.exe -s -o tmp.pdf -w "%{http_code} %{content_type}" -H "Cookie: buna_session=<token>"
   http://127.0.0.1:3010/api/invoices/<id>/pdf` → `200 application/pdf` dan file berawalan `%PDF-`;
   tanpa cookie → `401`. Untuk hapus pesanan: `curl.exe -X DELETE -H "Cookie: ..."
   http://127.0.0.1:3010/api/orders/<id>` → `200` untuk `CANCELLED` tanpa pembayaran, dan `409` +
   `details.blockers` untuk pesanan yang sudah dibayar/ber-invoice.
8. **Uji backup (Tahap 5.4).** `npm run db:backup` → cek `backups/buna-*.dump` + `backups/backup.log`,
   lalu `pg_restore -l <dump>`. Restore ke database uji seperti pada 5.4, lalu hapus database uji dan
   folder `backups/` bila tidak ingin menyimpan dump di OneDrive.
9. **Uji PDF invoice partner, portal, dan guard ubah pesanan (Tahap 5.6).** Siapkan sesi staf dan
   sesi partner seperti langkah 2, lalu terbitkan invoice lewat `POST /api/partner-invoices` (body:
   `partnerId`, `periodStart`, `periodEnd`, `discount`, `orderIds`). Periksa:
   `curl.exe -s -o tmp.pdf -w "%{http_code} %{content_type}" -H "Cookie: buna_session=<staf>"
   http://127.0.0.1:3010/api/partner-invoices/<id>/pdf` dan rute portal
   `/api/portal/invoices/<id>/pdf` → `200 application/pdf`; tanpa cookie → `401`; cookie staf di
   rute portal → `403`. `PATCH /api/orders/<id>` dengan item yang menambah total → `409` (pesan
   menyebut nomor invoice), dengan nominal sama → `200`. Akhiri dengan
   `POST /api/partner-invoices/<id>/void`, lalu hapus invoice uji, `NotificationLog` dengan
   `dedupeKey` invoice tersebut, serta `AuditLog`/`Session` sejak waktu mulai QA.
10. **Uji snapshot invoice partner (pasca-5.6).** Terbitkan invoice seperti langkah 9, lalu:
    (a) `SELECT "snapshot" FROM "PartnerInvoice" WHERE id = '<id>'` → JSON berisi `business`,
    `partner`, `totals`, dan `orders`; (b) ubah `Partner.name` lewat Prisma (`tmp-*.ts`), buka
    halaman detail & unduh PDF → nama partner **lama** tetap tampil; (c) `POST .../void` → `200`,
    lalu buka dokumen lagi → baris pesanan **masih ada** walau `PartnerInvoiceOrder` sudah dilepas;
    (d) kembalikan nama partner, hapus invoice/`NotificationLog`/`AuditLog`/`Session` QA, dan
    pastikan hitungan baseline pulih (3 order / 2 payment / 0 invoice).

## 9. Catatan risiko & hal yang perlu diingat

1. **Mengubah pesanan setelah ditagihkan** kini ditolak bila menyentuh nominal (`order-edit.ts` →
   `409`). Guard membandingkan `subtotal`, `itemDiscount`, `discountAmount`, `pickupFee`,
   `deliveryFee`, `additionalFee`, `taxAmount`, dan `total`; perubahan catatan/estimasi tetap boleh.
   Bila nominal memang harus dikoreksi, VOID invoice lalu terbitkan ulang (alur yang didukung).
2. **Tes otomatis tidak menyentuh database** (semuanya fungsi murni). Regresi pada query Prisma,
   RBAC, dan alur HTTP hanya tertangkap QA runtime manual di bagian 8.
3. **`roundQty` vs `roundSigned`** mudah tertukar: `roundQty` meng-clamp ke ≥ 0 sehingga merusak nilai
   penyesuaian negatif (mis. barang hilang).
4. **Nomor dokumen** memakai tabel `Counter` di database; data QA yang dihapus tidak memundurkan
   counter (normal, nomor tetap unik dan tidak dipakai ulang).
5. **Klaster PostgreSQL portabel** harus dinyalakan manual setelah reboot; jika aplikasi error
   "can't reach database server", cek `npm run db:status` lebih dulu.
6. **Belum ada version control di folder ini — sudah dikonfirmasi 21 Okt 2026:** cukup memakai
   dokumen ini untuk melanjutkan (folder berada di OneDrive, jadi `git init` belum dijalankan).
   `.gitignore` sudah siap bila nanti ingin mulai memakai git
   (mengabaikan `node_modules`, `.next`, `.env`, `*.log`, `*.tsbuildinfo`); hapus catatan ini
   setelah repo git dibuat.
7. **Throttle login menyimpan state di database.** Lock hanya untuk pasangan `(email, ip)`, jadi
   pengguna sah dari perangkat lain tetap bisa masuk — tetapi orang di IP yang sama tetap terkunci
   15 menit. Untuk trafik besar/credential stuffing, ganti cleanup probabilistik dengan job harian
   atau Redis; jangan hapus baris yang `lockedUntil` masih di masa depan.
8. **Kegagalan ke-5 menulis dua baris audit** (`LOGIN_FAILED` + `LOGIN_LOCKED`) dan percobaan saat
   terkunci juga menulis `LOGIN_LOCKED` (`blocked: true`). Ini disengaja agar jejak lengkap; kalau
   audit terasa bising, gabungkan atau sampling pada percobaan `blocked`.
9. **`formatRetryAfter` membulatkan ke atas** (841 detik → "15 menit"), sehingga pesan bisa terasa
   lebih lama dari `Retry-After` sebenarnya. Ini konservatif dan aman untuk pengguna.
10. **IP diambil dari `x-forwarded-for` / `x-real-ip`** (`getIp`). Tanpa reverse proxy, semua request
    jatuh ke bucket `unknown` sehingga kunci berlaku per email (bukan per perangkat) — masih aman,
    tetapi pengguna sah di perangkat lain ikut menunggu. Bila memakai proxy, pastikan proxy
    **menimpa** header tersebut; kalau hanya menambahkan, klien bisa memalsukan IP dan berputar
    untuk melewati throttle.
11. **`npm run lint` jangan dipakai di sesi non-interaktif.** `next lint` meminta konfigurasi ESLint
    (repo belum punya `.eslintrc`) dan menggantung menunggu input; hentikan prosesnya bila terjadi.
    Verifikasi yang dipakai proyek ini: `npm run typecheck`, `npm test`, `npm run build`.
12. **Hapus pesanan bersifat permanen dan tidak bisa di-undo.** Guard membatasi ke `CANCELLED` tanpa
    pembayaran/invoice, tetapi kalau tetap terjadi salah hapus, satu-satunya jalan adalah restore
    backup (lihat 5.4). Jalankan `npm run db:backup` sebelum operasi data besar.
13. **`Payment → Order` Cascade hanya jaring pengaman.** Menghapus pesanan lewat Prisma Studio atau
    skrip langsung akan ikut menghapus kuitansi tanpa melewati guard; selalu panggil `deleteOrder()`
    (`src/lib/order-delete.ts`) atau `DELETE /api/orders/[id]` agar aturan bisnis dijalankan.
14. **PDF memakai font standar Helvetica (WinAnsi).** Karakter di luar Latin-1 (emoji, aksara CJK)
    dibuang oleh `pdfSafeText`, jadi nama pelanggan dengan emoji akan tampil tanpa emoji tersebut.
    Bila perlu dukungan penuh, embed font TTF Unicode (mis. Noto Sans) — ukuran file akan naik.
15. **Backup ditulis ke folder proyek di OneDrive.** Untuk produksi, salin juga ke lokasi lain
    (mis. drive eksternal/NAS) dan uji restore berkala; `-RetentionDays` yang terlalu kecil bisa
    menghapus arsip lebih cepat dari kebutuhan. Script hanya menyentuh file `buna-*.dump`.
16. **`orders.delete` sengaja hanya untuk OWNER.** Jangan menambahkannya ke ADMIN/CASHIER tanpa
    keputusan bisnis; endpoint sudah memeriksa ulang seluruh guard di server.
17. **Build kadang gagal `EINVAL: readlink ...\.next\server\functions-config-manifest.json`.**
    Ini efek folder proyek berada di OneDrive (file `.next` sedang disinkronkan/terkunci), bukan
    error kode. Hapus folder `.next` lalu `npm run build` ulang; jangan menjalankan dua build
    bersamaan.
18. **Notifikasi invoice partner bergantung pada `Partner.phone`.** Bila nomor kosong/tidak valid,
    `sendWhatsapp` tetap mencatat baris `FAILED` dan invoice tetap terbit (notifikasi tidak
    membatalkan transaksi). Lengkapi nomor di `/partners` bila ingin pesan benar-benar terkirim.
19. ✅ **Selesai — PDF invoice partner kini memakai snapshot.** `PartnerInvoice.snapshot` (migrasi
    `20261021140000_partner_invoice_snapshot`) membekukan kop bisnis, identitas partner, nominal, dan
    baris pesanan saat terbit; `getPartnerInvoice` memakainya, sedangkan status & riwayat pembayaran
    tetap live. Invoice lama tanpa snapshot (kolom nullable) otomatis dirender dari relasi, jadi tidak
    perlu backfill. VOID juga aman karena baris pesanan tetap ada di snapshot walau
    `PartnerInvoiceOrder` dilepas. Sisa keterbatasan: item pesanan yang diubah **setelah** terbit
    tidak mengubah snapshot (memang tujuannya), dan pembayaran yang dihapus manual lewat Prisma
    Studio tetap memengaruhi status live.

## 10. Cara mendemonstrasikan Tahap 4b & 5.1–5.5

1. Login sebagai `operator@bunalaundry.id` → menu **Operasional Partner**: catat intake baru
   (pilih partner + item beserta berat/kondisi), tandai "Mulai proses", kirim sebagian item ke
   partner (lihat sisa per baris), lalu catat selisih (mis. 1 pcs hilang) di tab **Rekonsiliasi**.
2. Buka detail batch (`/partner-ops/[id]`) untuk melihat item, sisa, riwayat pengiriman,
   penyesuaian, dan pesanan terkait.
3. Login sebagai `admin@bunalaundry.id` → menu **Invoice Partner**: pilih partner + periode →
   pesanan yang belum tertagih muncul otomatis → centang pesanan, isi diskon bila perlu →
   terbitkan invoice → cetak/PDF → catat pembayaran → pesanan terkait menjadi lunas;
   coba VOID pada invoice lain yang belum dibayar.
4. (Tahap 5.2) Di halaman login, salahkan kata sandi 5× → pesan sisa percobaan menurun
   (4, 3, 2, 1, lalu "batas percobaan tercapai"); percobaan ke-6 langsung
   "Terlalu banyak percobaan login. Coba lagi dalam 15 menit." Jejaknya terlihat di `/audit`
   sebagai `LOGIN_FAILED` dan `LOGIN_LOCKED`. Login benar dari perangkat/IP lain tetap berhasil,
   dan setelah berhasil counter pasangan tersebut hilang.
5. (Tahap 5.1) Login sebagai Owner → buka pesanan yang sudah **dibatalkan** dan belum punya
   pembayaran/invoice → tombol **Hapus permanen** muncul → konfirmasi → pesanan hilang dari daftar.
   Pada pesanan yang sudah dibayar atau ber-invoice tombol tidak muncul, dan bila dipaksa lewat API
   hasilnya `409` beserta daftar alasan.
6. (Tahap 5.5) Buka detail invoice → **Unduh PDF** → file `BL-INV-....pdf` terunduh dan isinya sama
   dengan tampilan cetak (kop, item, total, status pembayaran, sisa tagihan).
7. (Tahap 5.4) Jalankan `npm run db:backup` → muncul `backups/buna-<tanggal>.dump` dan baris log di
   `backups/backup.log`; buka isi arsip dengan `pg_restore -l` atau restore ke database uji.
8. (Tahap 5.6) Buka detail invoice partner → **Unduh PDF** (file `BL-PINV-....pdf`); login sebagai
   akun portal partner → **Invoice Saya** → klik nomor invoice → dokumen read-only + **Unduh PDF**.
   Pesanan yang sudah ditagihkan menampilkan banner "terkunci" di detailnya, dan percobaan mengubah
   nominalnya lewat API ditolak dengan pesan agar invoice di-VOID lebih dulu.

## 11. Riwayat verifikasi (log singkat)

| Tanggal | Yang dijalankan | Hasil |
| --- | --- | --- |
| 21 Okt 2026 | `npm run typecheck` | bersih |
| 21 Okt 2026 | `npm test` | 91/91 lolos |
| 21 Okt 2026 | `npm run build` | `Compiled successfully` |
| 21 Okt 2026 | QA runtime produksi :3010 | 54 PASS / 0 FAIL, lalu data dibersihkan |
| 21 Okt 2026 | Cek path & isi `PROGRESS.md` | 41 path ada, 33 file modul partner tercatat |
| 21 Okt 2026 | Baseline DB pasca-restart cluster | 3 order / 2 payment / 0 batch / 0 invoice partner — sesuai bagian 5 |
| 21 Okt 2026 | Tahap 5.2: `prisma migrate deploy` (`login_throttle`) | diterapkan; SQL aditif (CREATE TABLE + INDEX saja) |
| 21 Okt 2026 | `npm run typecheck` (setelah 5.2) | bersih |
| 21 Okt 2026 | `npm test` (setelah 5.2) | 111/111 lolos (20 tes baru) |
| 21 Okt 2026 | `npm run build` (setelah 5.2) | sukses |
| 21 Okt 2026 | QA throttle login di :3010 | 401×5 → 429 (`Retry-After: 900`), lock tahan restart, pasangan lain aman, counter direset saat sukses |
| 21 Okt 2026 | Baseline DB setelah QA 5.2 | audit 17 / session 11 / `LoginAttempt` 0 (pulih seperti semula) |
| 21 Okt 2026 | Tahap 5.1: `prisma migrate deploy` (`payment_cascade_order`) | diterapkan; hanya DROP/ADD FK: `Payment` CASCADE, `Invoice` RESTRICT |
| 21 Okt 2026 | Skrip verifikasi hapus pesanan (tsx) | 12/12 PASS (cascade, SetNull notifikasi, guard 409, 404); data uji dibersihkan |
| 21 Okt 2026 | `npm test` (setelah 5.1) | 125/125 lolos (14 tes `order-delete`) |
| 21 Okt 2026 | `npm run build` (setelah 5.1) | `Compiled successfully` |
| 21 Okt 2026 | `npm test` (setelah 5.3) | 169/169 lolos (13 numbering + 23 invoices + 8 PDF) |
| 21 Okt 2026 | `npm run db:backup` (Tahap 5.4) | dump 0,08 MB, 200 entri `pg_restore -l`, retensi 7 hari menghapus dump lama |
| 21 Okt 2026 | Restore ke `buna_laundry_restore` | 3 order / 2 payment / 5 user / 3 migrasi, lalu DB uji dihapus |
| 21 Okt 2026 | `npm run build` (setelah 5.5) | `Compiled successfully` termasuk `/api/invoices/[id]/pdf` |
| 21 Okt 2026 | QA HTTP :3010 (PDF + hapus pesanan) | PDF `200 application/pdf` 2.988 byte (`401` tanpa sesi); DELETE `200` / `409` + blockers |
| 21 Okt 2026 | Baseline DB setelah QA 5.1/5.5 | 3 order / 2 payment / 0 invoice / 11 sesi / 17 audit / 0 attempt |
| 21 Okt 2026 | `npm run build` final (setelah hapus `.next`) | `Compiled successfully` (48 detik; kegagalan `EINVAL readlink` sebelumnya efek OneDrive) |
| 21 Okt 2026 | `npm run typecheck` + `npm test` final | bersih; 169/169 lolos (10 file) |
| 21 Okt 2026 | Tahap 5.6: `prisma migrate deploy` (`partner_query_indexes`) | 6 index komposit diterapkan; `migrate status` → up to date |
| 21 Okt 2026 | `npm run typecheck` (setelah 5.6) | bersih |
| 21 Okt 2026 | `npm test` (setelah 5.6) | 189/189 lolos (12 file; 6 PDF partner + 14 guard) |
| 21 Okt 2026 | `npm run build` (setelah hapus `.next`) | `Compiled successfully` termasuk 3 rute PDF & `/portal/invoices/[id]` |
| 21 Okt 2026 | QA HTTP :3010 (Tahap 5.6) | invoice `201` + notifikasi `SIMULATED`; PDF `200` 3.023 byte / `401` / `403`; PATCH `409` vs `200`; VOID `200` |
| 21 Okt 2026 | Baseline DB setelah QA 5.6 | 3 order / 2 payment / 0 invoice / 11 sesi / 17 audit / 0 notifikasi / 0 attempt |
| 21 Okt 2026 | Pasca-5.6: `prisma migrate deploy` (`partner_invoice_snapshot`) | kolom `PartnerInvoice.snapshot TEXT` (nullable) diterapkan; `migrate status` → up to date |
| 21 Okt 2026 | `npm run typecheck` + `npm test` + `npm run build` (snapshot) | bersih; **195/195** lolos (6 tes build/parse baru); `Compiled successfully` |
| 21 Okt 2026 | QA snapshot di :3010 | snapshot tersimpan; partner di-rename → dokumen tetap nama lama; VOID `200` dokumen tetap 1 baris; PDF `200` 2.995 byte (`%PDF-`); data QA dihapus |
| 21 Okt 2026 | Baseline DB setelah QA snapshot | 3 order / 2 payment / 0 invoice / 11 sesi / 17 audit / 0 notifikasi / 0 attempt (pulih) |
| 22 Okt 2026 | `npm test` (Tahap 5.7 landing) | 217/217 lolos (12 file; tidak ada tes baru) |
| 22 Okt 2026 | `npx tsc --noEmit` (Tahap 5.7) | `src/` bersih; error lama tetap di `prisma.config.ts` |
| 22 Okt 2026 | `npx next build` (Tahap 5.7, tanpa `prisma generate`) | `Compiled successfully`; `/` sebagai halaman, seluruh rute lama tetap ada |
| 22 Okt 2026 | QA HTTP :3011 (Tahap 5.7) | `/` `200` sebagai tamu dan saat login (tanpa redirect) + indexable; `/login` & `/dashboard` `noindex` ; tamu `/dashboard` `307` -> `/login` |
| 22 Okt 2026 | QA katalog landing | 6 kartu dari 12 layanan aktif; semua dinonaktifkan → empty state tanpa `#harga`; diaktifkan kembali 12/12 |
| 22 Okt 2026 | QA DB mati (`db:stop` → `db:start`) | `/` tetap `200` dengan empty state; guard normal; DB berjalan lagi |
| 22 Okt 2026 | Perbaikan `EBUSY`/`EINVAL` build | penyebab: `npm run dev` (port 3000) mengunci `.next`; proses dihentikan, `.next` dihapus
| 22 Okt 2026 | `prisma.config.ts` (bug lama) | `definePrismaConfig` tidak ada di Prisma 6.19.3 -> `defineConfig` + `dotenv/config` + `env("DATABASE_URL")`; `prisma validate` & `prisma generate` sukses
| 22 Okt 2026 | `npm run typecheck` + `npm test` + `npm run build:local` | bersih; 217/217; `Compiled successfully` (output `.next-local`)
| 22 Okt 2026 | QA navigasi landing | tamu `/` `200` + tombol "Masuk ke Dashboard" -> `/login`; owner & partner `/` `200` tanpa redirect + "Buka Dashboard" -> `/dashboard` / `/portal`; sidebar punya "Landing Page" dan brand -> `/`
| 22 Okt 2026 | Redesain landing (marketing) + lacak publik | `globals.css` blok `::selection` rusak diperbaiki; lacak publik baru (`/lacak` + `GET /api/track`) rate-limit per IP; `npx tsc --noEmit` bersih, `npm test` 217/217, `npm run build:local` sukses; QA HTTP: `/` `200` indexable + hero, `/lacak` `200` `noindex`, `/api/track` 400/404/200 (tanpa total/harga) |

## 12. Tahap 5.7 — landing page publik

### Cakupan

- **`/`** sekarang halaman publik untuk pemilik/operator laundry. Pengguna yang sudah login
  tetap di landing page (tidak ada redirect otomatis). Tombol navbar, hero, CTA, dan footer menjadi "Buka Dashboard" menuju `/dashboard` (staf) atau `/portal` (partner); tamu tetap melihat "Masuk ke Dashboard".
  Alamat lain tidak berubah (`(app)`, `/login`, `/i/[token]`, semua API).
- Konten **tanpa klaim palsu**: tidak ada booking publik, tracking pelanggan, pembayaran online,
  atau pickup. Semua yang ditampilkan (keunggulan, cara kerja, layanan, harga) sesuai modul nyata.
- **Layanan & harga dari database** lewat `publicServiceHighlights(limit = 6)` di
  `src/lib/services.ts` — hanya `active: true`, urut kategori lalu harga, kolom katalog saja
  (tanpa pesanan/pelanggan/pembayaran/partner). Tidak ada route API baru, tidak ada tulis DB.
- **Kontak dari `/settings`** dan hanya dirender bila diisi; tautan `wa.me` hanya dibuat bila nomor
  setelah dibersihkan menjadi 8–15 digit. Tidak ada gambar eksternal, ikon emoji, atau dependency baru.
- **SEO**: `robots` global di `src/app/layout.tsx` dihapus; `noindex, nofollow` dipindah ke
  `src/app/(app)/layout.tsx` (mewarisi semua halaman dashboard/portal) dan ditambahkan ke `/login`.
  `/` mengekspor metadata sendiri (title, description, canonical, OpenGraph/Twitter).
- **Tahan DB mati**: pembacaan pengaturan dan layanan dibungkus `try/catch`; landing tetap `200`
  dengan empty state "Katalog layanan belum tersedia" dan seksi Harga/tola `#harga` disembunyikan.
- Tema mengikuti token CSS yang ada, `ThemeToggle` dipakai ulang di navbar, `prefers-reduced-motion`
  global tetap berlaku.

### File baru

```
src/app/landing/brand-mark.tsx      # mark "B" (sama dengan layar login)
src/app/landing/landing-nav.tsx     # navbar client: anchor, hamburger aria-expanded, ThemeToggle, CTA
src/app/landing/hero.tsx            # hero + CTA (#beranda)
src/app/landing/hero-visual.tsx     # komposisi kartu status berbasis token (aria-hidden)
src/app/landing/advantages.tsx      # 4 keunggulan (#keunggulan)
src/app/landing/services.tsx        # grid layanan aktif + empty state (#layanan)
src/app/landing/how-it-works.tsx    # 3 langkah alur nyata (#cara-kerja)
src/app/landing/price-list.tsx      # daftar harga rupiah (#harga), hidden bila kosong
src/app/landing/cta.tsx             # CTA band (#mulai) + WhatsApp/telepon bila ada
src/app/landing/footer.tsx          # footer + kontak kondisional + tahun berjalan
```

### File yang diubah

```
src/app/page.tsx              # landing page untuk semua pengunjung + metadata + force-dynamic
src/app/layout.tsx            # robots global dihapus
src/app/(app)/layout.tsx      # metadata robots noindex, nofollow untuk seluruh area login
src/app/login/page.tsx        # robots noindex, nofollow
src/lib/services.ts           # publicServiceHighlights() (akses publik read-only)
src/app/globals.css           # kelas landing-only di dalam @layer components
README.md, PROGRESS.md        # status, struktur, catatan
```

### Verifikasi Tahap 5.7 (22 Okt 2026)

| Pemeriksaan | Hasil |
| --- | --- |
| `npx tsc --noEmit` (setara `npm run typecheck`) | tidak ada error di `src/`; **satu-satunya error berasal dari `prisma.config.ts` yang sudah ada sebelum pekerjaan ini** (`definePrismaConfig` tidak diekspor `prisma/config`) |
| `npm test` | **217/217 lolos** (12 file) |
| Build | `npm run build` berhenti di error `prisma.config.ts` di atas; `npx next build` (tanpa langkah `prisma generate`) → `Compiled successfully`, `/` terdaftar sebagai halaman `ƒ` bersama seluruh rute `(app)`, `/login`, `/i/[token]`, dan API |
| `GET /` tamu (server produksi :3011) | `200`, title "Buna Laundry \| Solusi Laundry Lebih Praktis", description/canonical/OG ada, **tanpa** `noindex` |
| `GET /dashboard`, `/services` tamu | `307` → `/login` (guard utuh) |
| `GET /login` | `200`, `noindex, nofollow`; `GET /dashboard` setelah login owner → `200` + `noindex, nofollow` |
| Login `owner@bunalaundry.id` lalu `GET /` | `200` landing tanpa redirect, tombol "Buka Dashboard" -> `/dashboard` ; partner -> `/portal` |
| Isi layanan | 6 kartu (Seprai Set, Selimut, Bed Cover, Cuci Kering, Cuci Setrika, Cuci Setrika Express) + seksi `#harga` dan tautan Harga tampil |
| Nonaktifkan 12 layanan via API lalu muat ulang | 0 kartu, empty state tampil, `#harga` + tautan Harga + CTA "Lihat Layanan" hilang, lalu semua diaktifkan kembali (12/12 `ON` terverifikasi) |
| PostgreSQL dihentikan (`npm run db:stop`) | `GET /` tetap `200` dengan empty state; guard `/dashboard` normal; DB dinyalakan lagi (`npm run db:start`) |
| CSS | `.landing-*`, `bg-brand-50`, `backdrop-blur` ada di bundle CSS produksi |
| Reponsif 320/768/1280 px, Tab/anchors, dark mode | **belum diuji manual di browser** (belum divalidasi secara visual pada sesi ini) |

### Catatan teknis

- `src/app/globals.css` memiliki blok `::selection` rusak (kurung tutup hilang) yang membuat nesting
  CSS tidak valid; kelas landing ditambahkan di **akhir** `@layer components` sehingga tetap
  ter-compile, dan blok rusak tersebut sengaja tidak diubah.
- Untuk build lokal, error `prisma.config.ts` harus diperbaiki dulu (mis. `defineConfig`) agar
  `npm run build`/`npm run typecheck` bisa dipakai apa adanya; file itu bukan bagian perubahan ini.
- Build kedua di folder OneDrive bisa gagal `EINVAL readlink`; hapus `.next` lalu build ulang
  (risiko 17).



Tambahkan baris baru setiap kali verifikasi dijalankan ulang, supaya sesi berikutnya tahu
kondisi terakhir tanpa harus mengulang semuanya.

---

*Dokumen ini boleh diperbarui setiap sesi. Bagian 7 adalah daftar pekerjaan berikutnya;
centang/hapus item yang sudah selesai dan pindahkan ringkasannya ke bagian 1.*
