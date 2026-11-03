# UI/UX

Biru #1565C0, putih, latar #F7FAFF, teks #172B4D. Theme terpusat src/theme.ts. Card radius 20, input/tombol minimum 56 dp, font isi 16, label/tombol 18, judul 22. Font scaling native tetap aktif, area aman dan keyboard avoidance.

Navigasi bawah: Beranda, Kasir, Pesanan, Menu. Kasir 3 langkah lalu detail/invoice hasil server. Konfirmasi sebelum transaksi/status/logout. Status memakai kata, bukan warna saja. Rupiah id-ID. Empty/error/loading tersedia. Screen native belum diuji visual pada 360/393/412 dp atau font besar; aksesibilitas tidak boleh dinyatakan lulus.

## Redesign 0.2.0 — 3 November 2026

Beranda: sapaan, aksi penerimaan cucian, ringkasan dari API, pesanan terbaru. Kartu pesanan menampilkan nomor, status berlabel, pelanggan, layanan, total dan status pembayaran, dengan seluruh kartu bisa ditekan. Kasir: indikator tiga langkah, pilihan layanan dan pembayaran memakai radio row, input jumlah/berat besar. Menu bawah menggunakan ikon SVG konsisten, penanda aktif serta label. Tombol utama biru dibatasi pada aksi lanjut/simpan/konfirmasi; aksi sekunder memakai surface putih. Menu manajemen memakai baris berikon, bukan tombol utama berulang. Pergantian tab/langkah mengembalikan scroll ke atas.

Implementasi reusable: apps/mobile/src/components/OperationalUI.tsx. Data nyata tetap berasal dari API existing; fixture desain hanya berada di work/ di luar APK. Tidak ada backend atau database yang diubah untuk redesign.

Verifikasi: TypeScript, lint dan enam tes transport lulus. Komponen dirender pada React Native Web dengan adapter SVG web khusus review; lebar 360/393/412 diperiksa dan tidak ditemukan overflow horizontal pada pratinjau pesanan. Pemilihan layanan dan perpindahan tab diuji pada pratinjau. Ini bukan bukti pengujian UI Android/native, font scaling dan keyboard HP masih perlu diuji. Pratinjau kasir memakai komponen QuantityInput yang sama dengan source aplikasi.
