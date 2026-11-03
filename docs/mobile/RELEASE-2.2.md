# BunaLaundry App 2.2

Versi konfigurasi 2.2.0, versionCode 5. Nama aplikasi tetap BunaLaundry App; package tetap com.bunalaundry.operasional. Dokumen ini mencatat implementasi source. Hasil APK, staging dan pengujian perangkat dicatat terpisah setelah benar-benar dijalankan.

## Identitas dan tampilan

Header memakai android-512.png asli dari ZIP Buna Laundry Logo Master yang diberikan pengguna. File disalin tanpa ditrace atau dibuat ulang. Header menampilkan logo 36dp dan teks BunaLaundry App. Baris menu, pilihan, judul data serta input dibuat lebih rapat, dengan area sentuh minimal 48dp.

Beranda berfokus pada ringkasan pendapatan, menggantikan komposisi penerimaan/pesanan yang dominan sebelumnya. Endpoint /api/dashboard memakai fungsi dashboardStats yang sama dengan web: pembayaran diterima berdasarkan paidAt, refund terpisah, kalender WIB, piutang retail/mitra, antrean produksi dan jumlah pelanggan/mitra. Pengguna dengan reports.view mendapat grafik pendapatan bersih harian serta rincian pembayaran, refund, pengeluaran, laba dan metode bayar dari buildReport. Pengguna tanpa izin laporan tidak mendapatkan data laporan tambahan. Nilai order bukan dianggap sebagai uang yang sudah diterima.

## Pembayaran dan dokumen

Pilihan Bayar lunas mengisi seluruh sisa tagihan pada pembayaran pesanan, atau seluruh total pada checkout. Nominal mengikuti angka terkini, termasuk diskon dan biaya; perubahan manual mematikan mode otomatis. Pengisian tidak menyimpan pembayaran sebelum konfirmasi.

Invoice retail dan mitra menyediakan Print invoice melalui dialog cetak Android dengan PDF canonical dari server. Ekspor/bagikan PDF tetap tersedia. Dukungan printer fisik dan share/print sheet native harus diperiksa di perangkat; penambahan tombol bukan bukti bahwa semua jenis printer sudah diuji.

Invoice mitra mendukung pilihan pesanan dalam periode WIB, diskon, catatan, PDF, cetak, pembayaran parsial/lunas dan pembatalan VOID bila belum menerima pembayaran. Checklist WhatsApp penerbitan dan pembayaran terpisah. Pembayaran mitra tetap dialokasikan FIFO ke order seperti web. Satu operasi pembayaran memiliki referensi berupa kuitansi alokasi pertama dan menyertakan seluruh kuitansi alokasi dalam notifikasi. Event PARTNER_PAYMENT_RECEIVED dideduplikasi berdasarkan invoice dan referensi pembayaran. Gateway masuk antrean dalam transaksi; kegagalan notifikasi non-gateway setelah commit dilaporkan sebagai kegagalan notifikasi, bukan kegagalan pembayaran.

## Matriks pengelolaan Menu

Tindakan mengikuti endpoint serta izin web. Tidak semua jenis data memiliki operasi CRUD yang sama.

| Menu | Tindakan source mobile | Perlindungan/ketentuan web |
|---|---|---|
| Pelanggan | Daftar/cari/detail, tambah, ubah, aktif/nonaktif, hapus | Pelanggan dengan riwayat pesanan tidak dapat dihapus |
| Layanan & harga | Daftar/cari/detail, tambah, ubah harga/data, aktif/nonaktif, hapus | Layanan yang telah dipakai pada pesanan dilindungi |
| Treatment | Daftar/cari/detail, tambah, ubah, aktif/nonaktif, hapus | Treatment yang telah dipakai dilindungi |
| Mitra | Daftar/cari/detail, tambah, ubah kontak/tempo/kredit/siklus/status | Mitra dinonaktifkan; tidak tersedia aksi hapus permanen pada web |
| Pengeluaran | Daftar/filter/detail, tambah, hapus | Web tidak menyediakan aksi ubah entri pengeluaran |
| Target | Daftar/filter/detail, tambah, ubah nominal/catatan, hapus | Jenis dan kunci periode tidak diubah pada edit |
| Karyawan & akun | Daftar/cari/detail, tambah, ubah, aktif/nonaktif | Izin users.manage; perlindungan Owner/akun sendiri tetap diperiksa server; akun tidak dihapus permanen |
| Invoice retail | Daftar/cari, detail pesanan terkait, penerbitan, PDF/cetak, WhatsApp | Dokumen terbit bukan master data yang bebas diedit/dihapus |
| Invoice mitra | Daftar/filter/detail, penerbitan, pembayaran, VOID, PDF/cetak, WhatsApp | VOID hanya sebelum pembayaran; snapshot dokumen tetap dipertahankan |
| Riwayat pembayaran | Daftar/lihat; pencatatan melalui pesanan/invoice terkait | Catatan finansial tidak disediakan sebagai CRUD bebas |
| Audit aktivitas | Daftar/lihat | Catatan audit tidak dapat diubah/dihapus melalui menu |

## Intake dan operasional mitra

Modul mengikuti alur /partner-ops web dengan izin partner.ops:

- Intake: mitra aktif, waktu WIB, referensi, catatan batch, multi-item berisi nama, jumlah, satuan, berat, kondisi dan catatan item.
- Daftar/filter: pencarian, bulan, mitra, status dan pagination; ringkasan intake/pengiriman/penyesuaian.
- Detail: identitas batch/mitra, item masuk/terkirim/penyesuaian/sisa, berat tersisa, riwayat pengiriman/penyesuaian dan pesanan terkait.
- Aksi: mulai dikerjakan, pengiriman ke mitra dengan atau tanpa batch, prefill dari sisa intake, dan rekonsiliasi selisih beserta alasan.
- Export PDF intake memakai endpoint PDF batch yang sama dengan web.
- Pengguna orders.create dapat membuat draft pesanan mitra dari intake; kategori dan berat dibawa, lalu layanan perlu dicocokkan dan jumlah diperiksa sebelum disimpan. Harga mitra/default biaya berasal dari server.

Intake, pengiriman, rekonsiliasi dan dokumen/riwayat bukan entri master yang dihapus atau diedit bebas. Status, sisa stok dan hubungan transaksi tetap divalidasi server.

## Bukti yang tersedia saat penulisan

Tes unit baru untuk kontrak dashboard, grafik pendapatan dan notifikasi pembayaran mitra telah dijalankan tanpa akses server: otorisasi, penggunaan nilai canonical, net negatif ketika refund lebih tinggi, referensi antar-angsuran, antrean gateway dalam transaksi, opt-out dan kegagalan notifikasi setelah commit. Hasil seluruh suite, pengujian fixture, staging, APK serta instalasi/update HP harus mengacu pada TEST-REPORT/BUILD-APK terbaru. Tidak ada klaim pengujian remote atau printer fisik dalam dokumen ini.

## Hasil akhir 4 November 2026

381 tes backend,64 tes mobile,TypeScript, Expo lint dan lint langsung App lulus. Staging lulus 51 pemeriksaan API; dua notifikasi QA seluruhnya SIMULATED; tidak ada perubahan produksi.

APK BunaLaundry-App-2.2-staging-arm64-debug.apk, 85.221.862 byte. Package com.bunalaundry.operasional, BunaLaundry App, versionName 2.2.0/code 5, minSdk24/targetSdk36, arm64-v8a. apksigner verify lulus; fingerprint sertifikat SHA256 fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c sama dengan versi sebelumnya. Bundle tertanam 2.462.880 byte dan URL staging, logo asli assets_brand_android512.png tersedia. SHA256 APK F126F614089378D7CD6F6E59B130A99EF3D55720EE947D31F3F118844ED1F39E.

Lihat TEST-REPORT untuk batas pengujian perangkat dan backup staging.
