# Inventaris fitur internal

Status implementasi bukan bukti lulus pengujian. Role aktual mengikuti src/lib/constants.ts; PARTNER adalah portal eksternal dan tidak dituju APK internal.

Pembaruan 2.1: nama aplikasi BunaLaundry App; versi konfigurasi 2.1.0/code 4. Perubahan di bawah sudah diimplementasikan dan diuji dengan fixture/mocks; instalasi dan integrasi Android nyata tetap perlu diuji. Backend notifikasi pembayaran telah dibangun dan dipasang hanya di staging; tes HTTP pelanggan, diskon, uang muka/pembayaran, status, invoice/PDF dan checklist aktif/nonaktif lulus. Rincian pada TEST-REPORT.

|ID|Fitur|Role|Sumber kode|Endpoint|Prioritas|Status|
|---|---|---|---|---|---|---|
|M01|Login/logout/session|Permission server sesuai modul|src/app/api/auth/route.ts; src/lib/constants.ts|/api/auth|P0|Implementasi, belum E2E perangkat|
|M02|Beranda|Permission server sesuai modul|src/app/api/orders/route.ts; src/lib/constants.ts|/api/orders|P0|Ringkasan API diimplementasi|
|M03|Kasir retail pelanggan baru/lama multi-item|Permission server sesuai modul|src/app/api/orders/route.ts; src/lib/constants.ts|/api/orders|P0|Mode pelanggan baru diperbaiki; picker pencarian 5 per halaman; diskon nominal/persen dan alasan diimplementasi memakai perhitungan canonical; treatment/biaya/estimasi belum|
|M04|Pembayaran parsial dan metode|Permission server sesuai modul|src/app/api/orders/[id]/payments/route.ts; src/lib/constants.ts|/api/orders/[id]/payments|P0|Implementasi; checklist WhatsApp uang muka/pembayaran terpisah dengan event bukti bayar dan dedupe per receipt; belum E2E perangkat; idempotensi pembayaran server tertunda|
|M05|Daftar/detail/filter/status pesanan|Permission server sesuai modul|src/app/api/orders/route.ts; src/lib/constants.ts|/api/orders|P0|Pilihan perubahan status berupa dropdown sesuai transisi/role, catatan dan checklist WhatsApp; belum E2E perangkat|
|M06|Invoice retail/PDF/penerbitan|Permission server sesuai modul|src/app/api/invoices/route.ts; src/lib/constants.ts|/api/invoices|P0|Penerbitan/checklist WhatsApp, kirim ulang dan ekspor PDF canonical server via cache privat/share sheet diimplementasi; belum diuji perangkat|
|M07|Edit/batal/hapus pesanan|Permission server sesuai modul|src/app/api/orders/[id]/route.ts; src/lib/constants.ts|/api/orders/[id]|P1|Belum|
|M08|Pelanggan CRUD/riwayat|Permission server sesuai modul|src/app/api/customers/route.ts; src/lib/constants.ts|/api/customers|P1|Daftar, tambah pelanggan aktif dari Menu dengan customers.manage, serta pelanggan walk-in; edit/detail/riwayat belum|
|M09|Layanan dan treatment CRUD|Permission server sesuai modul|src/app/api/services/route.ts; src/lib/constants.ts|/api/services|P1|Daftar layanan; CRUD/treatment belum|
|M10|Mitra/harga khusus|Permission server sesuai modul|src/app/api/partners/route.ts; src/lib/constants.ts|/api/partners|P1|Daftar; CRUD/harga khusus belum|
|M11|Intake/dispatch/rekonsiliasi|Permission server sesuai modul|src/app/api/partner-ops/route.ts; src/lib/constants.ts|/api/partner-ops|P1|Belum|
|M12|Invoice mitra/bayar/void/PDF|Permission server sesuai modul|src/app/api/partner-invoices/route.ts; src/lib/constants.ts|/api/partner-invoices|P1|Belum|
|M13|Pengeluaran|Permission server sesuai modul|src/app/api/expenses/route.ts; src/lib/constants.ts|/api/expenses|P1|Daftar; tambah/hapus belum|
|M14|Target pendapatan|Permission server sesuai modul|src/app/api/targets/route.ts; src/lib/constants.ts|/api/targets|P1|Daftar; tambah/edit belum|
|M15|Laporan/export|Permission server sesuai modul|src/app/api/reports/route.ts; src/lib/constants.ts|/api/reports|P1|Belum|
|M16|Karyawan/role|Permission server sesuai modul|src/app/api/users/route.ts; src/lib/constants.ts|/api/users|P1|Daftar; CRUD belum|
|M17|Pengaturan/logo/hero/QRIS|Permission server sesuai modul|src/app/api/settings/route.ts; src/lib/constants.ts|/api/settings|P1|Belum|
|M18|WhatsApp log/kirim/koneksi|Permission server sesuai modul|src/app/api/notifications/route.ts; src/lib/constants.ts|/api/notifications|P1|Checklist terpisah pada pesanan, uang muka, pembayaran, invoice dan status tersedia; UI log/koneksi belum; pengujian tidak mengirim pesan nyata|
|M19|Audit aktivitas|Permission server sesuai modul|src/app/api/audit/route.ts; src/lib/constants.ts|/api/audit|P1|Daftar dasar|
|M20|Printer Bluetooth/scan/push|Permission server sesuai modul|src/app/api/—/route.ts; src/lib/constants.ts|/api/—|P2|Belum; menunggu P0/P1|

## Tampilan dan verifikasi 2.1

Splash memakai adaptasi kode native dari aset logo/animasi pengguna, tampil maksimal 2,4 detik dan dapat dilewati; bukan pemutar video atau WebView. Mode kurangi gerakan menampilkan logo statis. Ukuran visual menu/tombol diringkas dengan sasaran sentuh minimal 48 dp.

Pemeriksaan otomatis: 360 tes backend dan 29 tes mobile lulus; bundel Android berhasil. App aktual diuji melalui fixture React Native Web: memilih Pelanggan baru dua kali tetap membuka mode baru, checkout diskon 10% dari Rp35.000 menjadi Rp31.500 dengan notifikasi pesanan false/uang muka true pada payload, dropdown status READY, penerbitan invoice dan unduhan PDF mock, serta POST tambah pelanggan dari Menu. Fixture browser dan mock ini tidak membuktikan UI, file sharing, cookie atau notifikasi di HP.
