# Arsitektur mobile

React Native + Expo SDK 58 + TypeScript, komponen native. Dipilih karena tim/kode existing TypeScript, integrasi HTTPS API langsung, toolchain Android dan secure storage tersedia. Flutter/Kotlin menambah bahasa dan duplikasi kontrak tanpa kebutuhan perangkat khusus saat ini.

Android → HTTPS Next API → domain service → Prisma → PostgreSQL existing. Tidak ada database baru atau kredensial database di APK. EXPO_PUBLIC_API_URL adalah alamat publik build-time, default https://staging.bunalaundry.com; wajib HTTPS.

src/api.ts: timeout 20 detik, tanpa auto retry; session secure storage, 401 menghapus session. /auth/me mengembalikan identitas dan permissions dari server. src/domain.ts dan pricing.ts adalah snapshot kode existing (perlu dijaga sinkron); estimasi UI tidak menggantikan kalkulasi server. App.tsx memuat screen native awal; pemisahan screen lebih lanjut masih perlu sebelum parity penuh.

Write fence disimpan sebelum POST order/payment, dihapus hanya setelah respons sukses. Kegagalan ambigu menahan transaksi berikutnya bahkan setelah restart. Belum ada UI rekonsiliasi aman untuk menghapus fence, jangan bypass tanpa pemeriksaan server. Ini batasan versi awal, bukan solusi idempotensi produksi.

Draft saat pindah langkah/tab dipertahankan di memori, belum tahan process death. List pagination 20, pencarian debounce, generation guard menolak respons list lama. SecureStore: https://docs.expo.dev/versions/latest/sdk/securestore/ .
