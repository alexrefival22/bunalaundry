# Kesiapan produksi: BELUM SIAP

Tidak ada deployment, migrasi/reset database, modifikasi Passenger, transaksi produksi, atau pesan WhatsApp sungguhan dijalankan. Perubahan backend hanya additive /api/auth/me. Deployment endpoint ini memerlukan review dan persetujuan terpisah; rollback cukup kembali commit backend sebelumnya, tidak ada schema rollback.

Sebelum rollout: konfirmasi SHA produksi; siapkan staging dan akun tiap role; selesaikan P0/P1; implementasikan idempotensi server dan rekonsiliasi; uji cookie Android, logout/revocation, race/payment dan font scale; evaluasi npm audit; uji pemasangan/update; sediakan release keystore melalui secret manager.

Backup sebelum deployment: database dan runtime uploads menurut prosedur hosting yang berlaku. Jangan menjalankan perintah migrasi untuk perubahan ini karena tidak ada migration baru. Matikan notifikasi staging atau gunakan provider mock.

Temuan audit tambahan: API settings.view mengembalikan field token provider; addOrderPayment tidak mengunci order sebelum validasi sisa. Lihat REPOSITORY-AUDIT. Keduanya memerlukan review dan pengujian staging sebelum rollout.

## Pembaruan 3 November 2026
APK debug arm64 berhasil dibangun dan signature diverifikasi. Endpoint sesi telah terpasang hanya ke staging; login owner/identity/read orders/logout/revocation teruji melalui HTTP. Belum production-ready karena paritas, transport Android, perangkat, transaksi dan concurrency belum tervalidasi.
