# Hasil pengujian BUNA Android — 3 November 2026

## Status saat ini

Source UI terbaru: ee67546f938cdb5be29600618efbbce2c7183af5. Aplikasi 0.2.0/code 3. Arah bold yang dipilih pengguna diperhalus dengan ilustrasi laundry lokal dan transisi singkat. GitHub Actions 41633242963 sukses; artifact 13230810546 telah diunduh dan diperiksa.

APK BUNA-Laundry-0.2.0-staging-arm64-debug.apk: package com.bunalaundry.operasional, code 3, minSdk24, targetSdk36, ABI arm64-v8a. apksigner verify lulus; fingerprint SHA256 sertifikat fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c sama dengan APK 0.1.0. Bundel tertanam 2.231.524 byte mengandung URL staging; kedua PNG hero/menu tersedia di resources. SHA256 APK BCA856651AEACEE630DEE4E83787CF27E725954A49FF0C9E2B309375C965CE3D. Instalasi/update pada perangkat belum diuji.

## Pemeriksaan yang lulus

- Website: 26 suite / 349 tests, termasuk tiga pemeriksaan kesetaraan snapshot bisnis mobile; TypeScript lulus.
- Mobile: enam tes transport mocked, TypeScript, lint dan Expo Doctor 20/20 lulus. Tes meliputi cookie login, 401/session clear, hasil transaksi tidak pasti, fence clear setelah sukses, HTTPS URL guard dan halaman error HTML hosting.
- Bundel Android UI terbaru berhasil: JS sekitar 2.8 MB dan 28 aset, termasuk dua PNG ilustrasi lokal. Ini belum membuktikan aplikasi berjalan di perangkat.
- Pratinjau komponen React Native Web pada lebar 360/393/412 tidak menunjukkan overflow horizontal. Pilihan layanan dan navigasi tab berfungsi di pratinjau. Data contoh dan adapter SVG web hanya berada di work/design-review di luar repo/APK.
- Animasi mengikuti Reduce Motion dan membersihkan listener saat unmount. Form tidak diberi key yang menghapus state. Perilaku native belum diuji di HP.

## Staging dan sesi

Pengguna mengonfirmasi database staging terpisah dan WhatsApp simulasi. Konfigurasi server menunjukkan identitas database berbeda dari produksi; credential tidak ditampilkan.

Endpoint /api/auth/me dipasang di staging. Backup: /home/bunalaun/buna-staging-backups/mobile-session-2026-11-03T11-33-12-527Z. Build website staging lulus; hanya staging direstart. Tidak ada migrasi, reset atau seed.

Uji HTTP Node dari server: identity tanpa login 401; login owner 200; identity setelah login 200 (OWNER, 30 permissions); baca orders 200; logout 200; cookie dicabut 401. Ini belum membuktikan cookie Android native. Beranda produksi dan staging tetap 200. Tidak ada transaksi atau WhatsApp produksi.

## Artefak sebelumnya

APK 0.1.0/code 1 dari run 41625098312 terverifikasi: package com.bunalaundry.operasional, minSdk24, targetSdk36, arm64-v8a, signature Android Debug, JS dan alamat staging tertanam. SHA256 448BBC12742027DC956E96473D6D5E996EA288B30ECEE50516ADCFEE45817B94. APK tersebut mendahului redesign terbaru.

## Belum diuji

Instalasi/pembaruan dan UI di HP, cookie native, sesi expiry/revocation native, semua role non-owner, font besar/keyboard/back/lifecycle, customer/order/payment/status E2E, transaksi terputus dan duplicate submit lintas perangkat, thermal printer serta seluruh paritas P1 pada FEATURE-INVENTORY. Tidak ada perangkat Android terhubung saat pemeriksaan.

Audit dependensi terakhir: root 18 (11 moderate, 5 high, 2 critical), mobile 25 moderate; belum triage menyeluruh. Temuan backend settings/provider credential exposure dan perlombaan pembayaran lintas perangkat masih dicatat pada audit; belum diperbaiki oleh iterasi visual.

Status acceptance: implementasi sebagian untuk pengujian internal staging, belum rilis produksi. Tes mocked dan pratinjau web tidak menggantikan pengujian perangkat.

## Catatan build

Build Windows gagal pada Ninja/CMake karena path panjang, kemudian referensi drive sementara bercampur. Drive sementara sudah dilepas. Workflow Linux menjadi jalur APK; masalah paket Android tools lama dan dependensi test CI sudah diperbaiki. APK versi pertama sukses melalui jalur ini.
