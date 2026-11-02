# Audit repository — 2 November 2026

Sumber checkout main: 56b22274d3f07700c52a355a2a424bc8d4067f64. Checkout baru, status awal bersih, tidak ada pekerjaan lokal yang ditimpa. Branch kerja feature/buna-android-mobile-app.
Pengguna menyebut tiga update produksi: feature/qris-payment, feature/whatsapp-gateway, fix/tracking-anonim-ticker. Ketiganya ancestor main (git merge-base --is-ancestor exit 0). SHA yang benar-benar berjalan di cPanel belum diverifikasi; dokumen deployment hanya menyebut git pull tanpa branch eksplisit.

Next 15.5.28, React 19.2, Prisma 6.19.3, PostgreSQL. main terakhir berisi PWA/TWA; aplikasi baru tidak memakai WebView. Aplikasi berada apps/mobile dan tidak mengubah aturan harga/backend existing.

## Model aktual

User, Session, Customer, Partner, PartnerServicePrice, ItemCategory, Service, Treatment, Order, OrderItem, OrderItemTreatment, OrderStatusHistory, Payment, Invoice, PartnerInvoice, PartnerInvoiceOrder, Expense, RevenueTarget, IntakeBatch, IntakeItem, DispatchBatch, DispatchItem, ReconciliationAdjustment, NotificationLog, AuditLog, LoginAttempt, Setting, Counter, GatewayOutbox.

Constraint: User.email/Customer.code/Service.code/Order.orderNo unik. Session menyimpan SHA256 token, user FK cascade. Uang integer rupiah. PartnerServicePrice unik partnerId/serviceId; PartnerInvoiceOrder unik orderId mencegah tagihan ulang. NotificationLog.dedupeKey dan GatewayOutbox.idempotencyKey unik. Data relasi dan constraint lengkap ada prisma/schema.prisma; tidak ada migrasi baru.

## Alur operasional

Login memakai password verifier dan throttle berbasis email/IP di database, audit login, cookie httpOnly secure produksi. Server guards memeriksa permission. Order membuat snapshot harga, resolvePrices memilih katalog/harga partner dengan override tercatat audit; computeOrderTotals menghitung diskon, treatment, biaya, pajak dan pembulatan. Transaksi Prisma menyimpan order/item/advance payment; pembayaran menghitung ulang paid/due/status. Perubahan status memakai canTransition dan riwayat. Invoice retail dan mitra memiliki implementasi terpisah serta PDF. WhatsApp berada di backend/outbox, bukan Android.

## Temuan yang memerlukan penyelesaian

- Order/payment API belum memiliki idempotensi request keuangan umum. Fence perangkat mencegah retry lokal tetapi tidak menjamin exactly-once lintas perangkat.
- Login mobile memakai cookie existing; perlu uji Android untuk Set-Cookie dan expiry/revocation.
- GET /api/auth/me ditambahkan secara additive, belum dideploy. APK memerlukannya.
- Menu website lebih luas daripada kasir retail; seluruh kekurangan tercatat di FEATURE-INVENTORY.
- Ketergantungan npm memiliki temuan audit; jangan upgrade major backend tanpa analisis.
- Pengujian perangkat, staging DB, font scale dan koneksi produksi belum dilakukan.

## Route halaman aktual

- src/app/page.tsx
- src/app/lacak/page.tsx
- src/app/login/page.tsx
- src/app/(app)/audit/page.tsx
- src/app/(app)/customers/page.tsx
- src/app/(app)/dashboard/page.tsx
- src/app/(app)/expenses/page.tsx
- src/app/(app)/invoices/page.tsx
- src/app/(app)/orders/page.tsx
- src/app/(app)/partner-invoices/page.tsx
- src/app/(app)/partner-ops/page.tsx
- src/app/(app)/partners/page.tsx
- src/app/(app)/payments/page.tsx
- src/app/(app)/portal/page.tsx
- src/app/(app)/reports/page.tsx
- src/app/(app)/services/page.tsx
- src/app/(app)/settings/page.tsx
- src/app/(app)/targets/page.tsx
- src/app/(app)/users/page.tsx
- src/app/(app)/whatsapp/page.tsx
- src/app/(app)/invoices/[id]/page.tsx
- src/app/(app)/orders/new/page.tsx
- src/app/(app)/orders/[id]/page.tsx
- src/app/(app)/partner-invoices/[id]/page.tsx
- src/app/(app)/partner-ops/[id]/page.tsx
- src/app/(app)/portal/invoices/page.tsx
- src/app/(app)/portal/orders/page.tsx
- src/app/(app)/portal/profile/page.tsx
- src/app/(app)/portal/reports/page.tsx
- src/app/(app)/portal/invoices/[id]/page.tsx
- src/app/i/[token]/page.tsx
## Temuan keamanan lanjutan dari kode

1. GET /api/settings memerlukan settings.view lalu mengembalikan getSettings() utuh. AppSettings mencakup whatsappFonnteToken dan whatsappWablasToken. ADMIN memiliki settings.view tanpa settings.manage. Nilai token produksi tidak diambil dalam audit ini. Evaluasi pemisahan respons pengaturan yang aman dan status credential (bukan nilai credential) sebelum modul pengaturan dipasang di mobile.
2. addOrderPayment (src/lib/orders.ts, sekitar baris 717) membaca order beserta pembayaran di dalam transaksi lalu memeriksa sisa dan membuat pembayaran. Tidak ada SELECT FOR UPDATE/isolation Serializable pada jalur ini. Dua transaksi bisa membaca sisa yang sama sebelum salah satunya menulis. Counter nomor dokumen bukan pengganti lock sebelum validasi saldo. Ini temuan risiko dari inspeksi kode, belum direproduksi ke database. Siapkan serialisasi per pesanan, idempotensi, uji dua koneksi PostgreSQL, serta uji interaksi pembayaran/refund/edit/cancel di staging. Fence perangkat tidak melindungi dari dua perangkat berbeda.

Keduanya belum diubah di backend; tidak ada perubahan produksi. Pengujian dan review kontrak diperlukan agar integrasi website tetap kompatibel.
