# Menyiapkan pengujian staging

Alamat dikonfirmasi pengguna: https://staging.bunalaundry.com. Pada 2 November 2026 beranda memberi 200, GET /api/orders tanpa sesi memberi 401, GET /api/auth/me memberi 404.

Aplikasi menggunakan staging secara default. Untuk memulai uji autentikasi, terapkan hanya endpoint additive src/app/api/auth/me/route.ts ke checkout staging, build backend staging dengan prosedur hosting yang sudah digunakan, lalu restart aplikasi staging. Tidak ada migrasi atau perubahan variabel database yang diperlukan untuk endpoint ini. Perubahan belum dijalankan oleh agen; akses hosting belum tersedia.

Pengguna sudah mengonfirmasi database staging terpisah dan WhatsApp staging memakai simulasi. Konfigurasi hosting belum diverifikasi langsung oleh agen. Sediakan akun uji OWNER, ADMIN, CASHIER dan OPERATOR melalui cara aman; jangan commit atau kirim kata sandi di chat. PARTNER harus ditolak aplikasi internal dan tetap memakai portal.

Uji login valid/invalid, session expiry, logout/revocation, permission setiap role, transaksi retail dan pembayaran parsial, invoice/status, pencarian, jaringan putus saat submit. Bandingkan data dari website staging dan aplikasi. Jangan mengaktifkan produksi hanya karena build APK berhasil.

Rollback endpoint: hapus route tambahan atau kembali commit staging sebelumnya, build ulang dan restart staging. Tidak ada schema atau data yang perlu dihapus.

## Sudah diterapkan
Pada 3 November 2026 endpoint sesi telah terpasang melalui build/restart staging via SSH. Uji login owner, identitas, order read, logout dan revocation lulus. Akses hosting sudah tersedia; tidak perlu mengulang langkah upload/build di atas untuk endpoint ini. Database produksi tidak diubah.
