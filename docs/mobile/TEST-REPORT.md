# Hasil pengujian BunaLaundry App 2.1 — 3 November 2026

Source aplikasi: 0f772e1b69e7f8e151e671aca6baf0bbbb46b483. Build APK: GitHub Actions 41639933963 sukses; artifact 13232213921.

APK BunaLaundry-App-2.1-staging-arm64-debug.apk: 85.008.724 byte; package com.bunalaundry.operasional; versionName 2.1.0 (tampilan 2.1), code 4; minSdk24/targetSdk36; arm64-v8a. apksigner verify lulus. Sertifikat SHA256 fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c sama dengan versi 0.1.0/0.2.0. Bundel 2.314.988 byte, alamat staging serta ilustrasi dan logo pembuka tertanam. SHA256 APK 0739A37D352E59936CF6FCB8447E6BCBCD15ECA31013190034EA08C9C49E1E78. Instalasi/update di HP belum diuji.

## Bukti validasi

360 tes backend dan 29 mobile lulus; TypeScript backend/mobile dan lint mobile lulus. Bundel Hermes Android berhasil memuat 29 aset. App asli diuji melalui fixture React Native Web tanpa jaringan eksternal: form pelanggan, tambah pelanggan Menu, diskon, payload checklist terpisah, dropdown status dan aksi PDF. Ini bukan pengujian HP.

Hanya staging yang diperbarui. Backup terakhir: /home/bunalaun/buna-staging-backups/mobile-2.1-2026-11-03T12-55-55-592Z. Lima source backend diperiksa hash-nya sebelum diganti. Percobaan build pertama menemukan salinan file sementara ikut diperiksa TypeScript; source/build dipulihkan, paket dipindahkan keluar root aplikasi, lalu build ulang lulus. Tidak ada migrasi/reset/seed atau perubahan produksi.

Guard QA menemukan whatsapp.simulate staging belum aktif; diaktifkan hanya pada database staging sebelum membuat data QA. Lima log notifikasi dari pengujian semuanya SIMULATED: uang muka, pesanan, pembayaran, READY dan invoice. Pengujian checkbox nonaktif untuk pesanan/pembayaran/status/invoice menghasilkan notification null. Tes pelanggan, pencarian lima baris, diskon persen/nominal, validasi diskon salah dan PDF asli lulus. Dua pesanan QA beserta pelanggan/invoice ditandai QA MOBILE 2.1 dan dipertahankan untuk review; ID ada pada laporan staging lokal. Beranda staging dan produksi tetap HTTP 200.

## Batas pengujian

Instalasi/update di HP, cookie native, animasi/keyboard/back/font besar, share sheet PDF, semua role non-owner dan rekonsiliasi transaksi tidak pasti belum diuji pada perangkat. Ini APK internal staging. Paritas fitur lain serta temuan backend lama pada audit masih perlu diselesaikan sebelum rilis produksi.
