# Hasil pengujian BunaLaundry App 2.2 — 4 November 2026

Source aplikasi: afae674b1779c137b1ec17de096a220490a23620. Versi 2.2.0/code 5, package com.bunalaundry.operasional. GitHub Actions 41702656884 sukses; artifact 13265403200 dari source afae674b1779c137b1ec17de096a220490a23620.

APK BunaLaundry-App-2.2-staging-arm64-debug.apk, 85.221.862 byte. Package com.bunalaundry.operasional, BunaLaundry App, versionName 2.2.0/code 5, minSdk24/targetSdk36, arm64-v8a. apksigner verify lulus; fingerprint sertifikat SHA256 fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c sama dengan versi sebelumnya. Bundle tertanam 2.462.880 byte dan URL staging, logo asli assets_brand_android512.png tersedia. SHA256 APK F126F614089378D7CD6F6E59B130A99EF3D55720EE947D31F3F118844ED1F39E.

- Backend: 381 tes / 31 suite lulus; TypeScript lulus.
- Mobile: 64 tes / 9 suite lulus; TypeScript, Expo lint, lint langsung App.tsx tanpa warning dan diff-check lulus.
- Bundel Hermes Android 2.2 berhasil sebelum penyempurnaan lifecycle daftar; build akhir CI memeriksa source terbaru. Dependency lokal dipulihkan setelah sesi terputus, lalu pemeriksaan dijalankan ulang.
- Bootstrap sesi memakai cleanup; respons daftar lama ditolak berdasarkan generation dan kunci endpoint/query/page/filter/role. Aksi finansial tidak diubah oleh perbaikan lifecycle.
- Fixture App asli di React Native Web: logo/header, dashboard pendapatan, tambah mitra, intake dengan jumlah10 dan berat6.25kg, aksi PDF, prefill intake ke Kasir dan bayar lunas40000 diuji. Mengubah nominal menjadi10000 mematikan pilihan lunas. Fixture tidak menghubungi API nyata; ini bukan pengujian perangkat Android.

## Staging

Sepuluh file backend dipasang hanya ke /home/bunalaun/buna-staging setelah verifikasi baseline LF/CRLF, database terpisah dan backup seluruh source/build. Backup: /home/bunalaun/buna-staging-backups/mobile-2.2-2026-11-03T19-15-03-211Z-D8j1Rf. Build Next/Prisma generate dan aset standalone lulus; hanya staging direstart. Tidak ada migrasi/reset/seed atau perubahan produksi.

QA HTTP staging lulus: katalog tanpa login401 dan respons hanya berisi default harga/biaya yang aman; tambah/ubah/nonaktif/aktif layanan dan mitra; hapus hanya layanan QA yang belum dipakai; perlindungan hapus layanan bersejarah; intake lengkap, filter/pagination, mulai diproses, pengiriman parsial, rekonsiliasi beserta berat sisa, PDF asli, prefill pesanan dan edit yang mempertahankan berat/kategori; invoice mitra, PDF, pembayaran penuh dan alokasi saldo pesanan; checklist notifikasi aktif/nonaktif; statistik dashboard cocok dengan agregat pembayaran/refund di database.

Dua log notifikasi yang diminta seluruhnya SIMULATED: PARTNER_PAYMENT_RECEIVED dan PARTNER_INVOICE. Data QA MOBILE2.2 dipertahankan untuk review; ID/checkpoint ada pada laporan staging lokal. Beranda staging dan produksi tetap HTTP200.

## Batas bukti

Pemasangan/update di HP, cookie native, dialog simpan/cetak, printer fisik, keyboard/back/font scaling serta E2E semua role belum diuji di perangkat. Operasi master mengikuti izin dan batas web: mitra/karyawan dinonaktifkan, pengeluaran hanya tambah/hapus, audit dan jejak finansial tidak diedit/dihapus bebas. Fitur khusus printer Bluetooth/scan/push dan temuan keamanan/paritas lain pada audit lama tetap perlu ditangani sebelum produksi. APK untuk pengujian staging internal.
