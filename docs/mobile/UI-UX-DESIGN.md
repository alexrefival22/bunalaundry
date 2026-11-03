# UI/UX

Biru cobalt #2459FF, putih, teks ink #111D34 dan teks sekunder #607184. Theme terpusat src/theme.ts. Komposisi editorial memakai headline besar, ringkasan angka, daftar pesanan dengan garis pemisah dan ilustrasi clay. Font scaling native tetap aktif, area aman dan keyboard avoidance.

Navigasi bawah: Beranda, Kasir, Pesanan, Menu. Kasir 3 langkah lalu detail/invoice hasil server. Konfirmasi sebelum transaksi/status/logout. Status memakai kata, bukan warna saja. Rupiah id-ID. Empty/error/loading tersedia. Screen native belum diuji visual pada 360/393/412 dp atau font besar; aksesibilitas tidak boleh dinyatakan lulus.

## Redesign 0.2.0 — 3 November 2026

Beranda: sapaan, aksi penerimaan cucian, ringkasan dari API, pesanan terbaru. Kartu pesanan menampilkan nomor, status berlabel, pelanggan, layanan, total dan status pembayaran, dengan seluruh kartu bisa ditekan. Kasir: indikator tiga langkah, pilihan layanan dan pembayaran memakai radio row, input jumlah/berat besar. Menu bawah menggunakan ikon SVG konsisten, penanda aktif serta label. Tombol utama biru dibatasi pada aksi lanjut/simpan/konfirmasi; aksi sekunder memakai surface putih. Menu manajemen memakai baris berikon, bukan tombol utama berulang. Pergantian tab/langkah mengembalikan scroll ke atas.

Implementasi reusable: apps/mobile/src/components/OperationalUI.tsx. Data nyata tetap berasal dari API existing; fixture desain hanya berada di work/ di luar APK. Tidak ada backend atau database yang diubah untuk redesign.

Verifikasi: TypeScript, lint dan enam tes transport lulus. Komponen dirender pada React Native Web dengan adapter SVG web khusus review; lebar 360/393/412 diperiksa dan tidak ditemukan overflow horizontal pada pratinjau pesanan. Pemilihan layanan dan perpindahan tab diuji pada pratinjau. Ini bukan bukti pengujian UI Android/native, font scaling dan keyboard HP masih perlu diuji. Pratinjau kasir memakai komponen QuantityInput yang sama dengan source aplikasi.

## Arah yang dipilih pengguna: bold, lalu diperhalus

Pengguna menolak arah kartu yang terlalu seragam dan memilih komposisi editorial yang lebih berani. Headline Masuk/Bersih/Beres, mesin cuci khas BUNA, ringkasan berupa strip dengan angka tegas, daftar pesanan tanpa bingkai kartu, navigasi ink navy. Setelah persetujuan arah, sudut/interaksi diperhalus dan ilustrasi clay biru-putih ditambahkan pada header, pintasan dan menu. Semua pilihan pelanggan/layanan/pembayaran tetap memakai label dan penanda aktif. Gambar bersifat dekoratif dan tidak menggantikan teks.

Assets: laundry-hero-v1.png dan laundry-menu-atlas-v1.png, masing-masing 1254x1254 dengan alpha. Atlas 3x3 diclip saat render tanpa mengubah file sumber, sehingga satu bitmap lokal dapat dipakai ulang. Hero menyesuaikan lebar layar serta fontScale. Set ilustrasi dibuat melalui built-in imagegen; prompt dan peta atlas disimpan pada assets/illustrations/ASSETS.md.

Touch feedback skala 0.985 selama 110 ms dan kembali 160 ms. Transisi isi layar opacity 170 ms tanpa perubahan layout. Keduanya dinonaktifkan saat Reduce Motion aktif dan listener dibersihkan saat unmount. State form berada pada parent; tidak diberi key yang menyebabkan reset. Scroll kembali ke atas pada pergantian tab/langkah/detail. Tidak ada perubahan API, kalkulasi transaksi, staging atau produksi untuk iterasi UI ini.

TypeScript dan lint lulus setelah penyesuaian stabilitas Animated.Value. Enam tes transport tetap lulus; bundel Android berhasil membawa kedua PNG (sekitar 2.5 MB total aset) dan JS 2.8 MB. Preview komponen React Native Web diperiksa pada 360/393/412; pilihan layanan dan navigasi tab diuji. Perilaku animasi native, keyboard dan font scaling perangkat belum diklaim lulus.
