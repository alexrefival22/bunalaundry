# Hasil pengujian â€” 2 November 2026

- Backend: 25 suite, 346 tests lulus setelah prisma generate. Percobaan awal gagal 7 suite karena generated client belum tersedia; sesudah generate semua lulus. DATABASE_URL placeholder lokal port 1 digunakan hanya untuk generate, tidak menghubungi database.
- Mobile transport mocked: 6 tests lulus (capture cookie, 401/session clear, uncertain write fence, success fence clear, URL guard, halaman error HTML hosting).
- Kesetaraan snapshot bisnis: 3 tests lulus.
- TypeScript website dan mobile: lulus.
- Bundel Hermes Android: lulus, Expo Router 1152 modul, 2.5 MB.
- Expo prebuild Android: lulus. SDK 58, minSdk24, compileSdk37, targetSdk36.
- APK Gradle: percobaan lokal masih memerlukan pemasangan NDK/build tools. Belum ada APK terverifikasi pada saat laporan ini ditulis.
- Lint: dependensi telah dipasang; lint selesai tanpa error setelah perbaikan urutan import.
- npm audit: root 18 temuan (11 moderate, 5 high, 2 critical); mobile akhir 25 moderate (setelah test runner diperbarui; tidak ada high/critical pada audit mobile terakhir). Belum triage menyeluruh; tidak menjalankan upgrade force pada backend.

Belum diuji: login akun valid di staging, expiry/revocation di Android nyata, customer/order/payment/status E2E, duplicate submits lintas perangkat, UI 360/393/412 dp, font besar, keyboard/back/lifecycle, instalasi/update APK, thermal printer, jaringan terputus saat transaksi. Tidak ada perangkat terhubung (adb devices kosong). Tidak ada transaksi atau WhatsApp produksi dilakukan.

Status acceptance: implementasi sebagian, belum production-ready. Lihat FEATURE-INVENTORY untuk fitur yang belum selesai. Tes mocked tidak membuktikan integrasi produksi.

Staging dikonfirmasi pengguna: https://staging.bunalaundry.com. Pemeriksaan HTTP tanpa login: beranda 200, /api/orders 401, /api/auth/me 404. Tidak ada request mutasi dilakukan. /auth/me harus dipasang di staging sebelum uji login aplikasi.

Build lokal gagal: NDK tidak lengkap; perbaikan ekstraksi terhenti karena disk penuh. Pembersihan folder sementara sudah diizinkan pengguna tetapi tetap ditolak kebijakan alat. Workflow PR menyediakan build Linux tanpa bergantung disk lokal.

Validasi lanjutan: Expo Doctor 20/20 lulus setelah konfigurasi splash dipindahkan ke plugin SDK 58. Mobile TypeScript, lint, 6 tests pada Vitest 5.0.5 lulus. CI percobaan pertama gagal paket SDK tools yang sudah dihentikan; kedua gagal karena dependensi test sebelumnya hanya tersedia di root. Keduanya sudah diperbaiki; run berikutnya sedang berjalan.

Pemeriksaan akhir website: 26 suite / 349 tests lulus dan TypeScript lulus. Pengguna mengonfirmasi staging memakai database terpisah serta WhatsApp simulasi; akun/hosting belum diakses.

NDK lokal akhirnya dilengkapi (5.572 file), Android Build Tools 37 terpasang, bundel dan 28 aset masuk proses build. Build Windows arm64 kemudian gagal setelah 303 task pada Ninja/CMake: path objek native react-native-worklets dan react-native-screens terlalu panjang di workspace ini. Gunakan checkout berpath pendek atau workflow Linux; jangan mengubah kebijakan keamanan/registry Windows untuk mengatasinya.

Pencarian akses hosting terbatas: konfigurasi SSH ditemukan tetapi autentikasi kunci ditolak. Tidak ditemukan sesi staging yang cocok di WinSCP/FileZilla. Alat kontrol browser/aplikasi gagal inisialisasi. Tidak ada kredensial yang dibaca/dipublikasikan atau perubahan staging yang dijalankan.

3 November 2026: build Linux awal berstatus cancelled tanpa artefak. Workflow baru membatasi internal APK ke arm64-v8a dengan dua worker dan masih berjalan saat checkpoint ini. Percobaan Windows lewat drive sementara melewati prebuild, tetapi gagal codegen karena referensi M: dan C: bercampur; drive sementara sudah dilepas. Tidak ada APK yang berhasil diverifikasi.

## Hasil aktual 3 November 2026 — SSH, staging dan APK

- SSH bunalaun pada host yang diberikan pengguna berhasil menggunakan key yang telah diotorisasi pengguna.
- Konfigurasi selector diverifikasi: domain staging.bunalaundry.com dan identitas database berbeda dari aplikasi produksi. Nilai credential tidak ditampilkan.
- Endpoint src/app/api/auth/me/route.ts yang diunggah pengguna cocok dengan source branch.
- Backup hasil build lama: /home/bunalaun/buna-staging-backups/mobile-session-2026-11-03T11-33-12-527Z. Build npm run build lulus (Prisma generate + Next build), aset static/public disalin, lalu hanya restart staging melalui tmp/restart.txt. Tidak menjalankan migrasi/reset/seed.
- Uji HTTP dari server: unauthenticated identity 401; owner login 200; authenticated identity 200 dengan role OWNER dan 30 permissions; order read 200; logout 200; revoked session 401. Password, token dan data pesanan tidak dicetak. Uji ini memakai HTTP Node, belum membuktikan transport cookie di Android.
- GitHub Actions run 41625098312 sukses, source aplikasi commit b961aa8051fe66e37542fdf9da3a226b458174c4. Artifact 13225717721.
- APK: BUNA-Laundry-0.1.0-staging-arm64-debug.apk; package com.bunalaundry.operasional; version 0.1.0/code 1; minSdk 24, targetSdk 36; ABI arm64-v8a. Bundel 2.068.504 byte tertanam dan mengandung alamat staging. apksigner verify sukses, sertifikat CN=Android Debug.
- SHA256 APK: 448BBC12742027DC956E96473D6D5E996EA288B30ECEE50516ADCFEE45817B94.
- Belum diuji: instalasi dan UI pada HP, cookie native Android, semua role non-owner, transaksi/payment E2E, race condition dan semua paritas P1. APK ini internal debug, bukan rilis produksi.
