# Build dan instalasi Android

Source: `apps/mobile`. Nama BunaLaundry App, package `com.bunalaundry.operasional`, versi terbaru 2.2.0/code 5. Ikon menggunakan logo SVG repo yang dirender PNG; tidak menggunakan ikon bawaan Expo.

## Pengujian lokal

Pasang Node 22+, JDK 17, Android SDK dan build tools yang diminta Gradle. Pada Windows gunakan checkout dengan path sangat pendek untuk menghindari batas path Ninja/CMake; build pada path Documents/Codex yang panjang sudah terbukti gagal pada modul native. Workflow Linux adalah jalur build yang disiapkan. Dari apps/mobile:

```powershell
npm ci
npx tsc --noEmit
npx expo prebuild --platform android --no-install
cd android
.\gradlew.bat assembleDebug --no-daemon
```

APK di `android/app/build/outputs/apk/debug/app-debug.apk`. Config plugin standalone menyertakan JS/assets agar tidak memerlukan server Metro. Debug key hanya untuk pengujian internal. Folder Android hasil prebuild tidak di-commit.

Workflow pull request dan manual `.github/workflows/native-mobile-apk.yml` menyediakan alternatif Linux. Pilih branch feature/buna-android-mobile-app, jalankan Native mobile internal APK. CI memasang dan menguji dependensi mobile secara mandiri. Workflow tidak men-deploy website dan tidak menjalankan migrasi database.

Untuk staging, isi EXPO_PUBLIC_API_URL dengan HTTPS staging sebelum prebuild/build. Nilai ini publik dan tidak boleh berisi secret. Backend staging memerlukan endpoint additive /api/auth/me dari branch ini; produksi belum diubah.

## Release signed

Belum ada keystore release. Jangan memakai debug key sebagai identitas rilis. Buat keystore sendiri melalui Android Studio atau keytool, simpan di password manager/secret storage, backup terenkripsi, jangan commit. Expo EAS dapat mengelola signing melalui login pengguna; `eas.json` sudah menyediakan profil preview/production APK. Tidak ada akun atau key yang dibuat tanpa pengguna.

## Instalasi dan pembaruan

Salin APK ke HP, izinkan pemasangan dari sumber aplikasi pengirim, lalu pasang. Atau gunakan `adb install app-debug.apk`. Pembaruan: naikkan versionCode/version, build dengan package dan signing key yang sama, pasang dengan `adb install -r`. Mengganti key memerlukan uninstall dan menghapus sesi lokal; jangan melakukannya saat ada hasil transaksi yang belum dipastikan.

File APK belum boleh disebut tersedia sampai build benar-benar menghasilkan file dan diverifikasi. Pengujian transaksi wajib staging dengan WhatsApp mock/simulasi.

## Artefak terbaru 2.1

Run 41639933963, source 0f772e1b69e7f8e151e671aca6baf0bbbb46b483.

APK BunaLaundry-App-2.1-staging-arm64-debug.apk: 85.008.724 byte; package com.bunalaundry.operasional; versionName 2.1.0 (tampilan 2.1), code 4; minSdk24/targetSdk36; arm64-v8a. apksigner verify lulus. Sertifikat SHA256 fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c sama dengan versi 0.1.0/0.2.0. Bundel 2.314.988 byte, alamat staging serta ilustrasi dan logo pembuka tertanam. SHA256 APK 0739A37D352E59936CF6FCB8447E6BCBCD15ECA31013190034EA08C9C49E1E78. Instalasi/update di HP belum diuji.

## Riwayat artefak
GitHub Actions run 41633242963 sukses dari source UI ee67546f938cdb5be29600618efbbce2c7183af5. APK terbaru BUNA-Laundry-0.2.0-staging-arm64-debug.apk berisi desain illustrated, animasi Reduce Motion-aware, JS bundle dan URL staging tertanam. Versi 0.2.0/code 3, arm64-v8a, minSdk24, targetSdk36. Signature debug terverifikasi dan sama dengan versi 0.1.0. SHA256 BCA856651AEACEE630DEE4E83787CF27E725954A49FF0C9E2B309375C965CE3D. Instalasi/update di HP belum diuji.

Riwayat versi sebelumnya:
GitHub Actions run 41625098312 sukses. APK debug internal 0.1.0/code 1 untuk Android arm64, min Android 7 (API 24), tersedia sebagai BUNA-Laundry-0.1.0-staging-arm64-debug.apk. Signature debug terverifikasi; JS bundle sudah tertanam; server bawaan staging.bunalaundry.com. Buka APK di HP untuk memasang, atau adb install; pengujian pemasangan belum dilakukan. Release keystore belum tersedia.

## APK terbaru 2.2

Run 41702656884 sukses, artifact 13265403200, source afae674b1779c137b1ec17de096a220490a23620.

APK BunaLaundry-App-2.2-staging-arm64-debug.apk, 85.221.862 byte. Package com.bunalaundry.operasional, BunaLaundry App, versionName 2.2.0/code 5, minSdk24/targetSdk36, arm64-v8a. apksigner verify lulus; fingerprint sertifikat SHA256 fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c sama dengan versi sebelumnya. Bundle tertanam 2.462.880 byte dan URL staging, logo asli assets_brand_android512.png tersedia. SHA256 APK F126F614089378D7CD6F6E59B130A99EF3D55720EE947D31F3F118844ED1F39E.

Instalasi/update, print/share sheet dan printer fisik belum diuji di HP.
