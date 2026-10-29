# Validasi lokal WhatsApp Gateway

Tanggal: 30 Oktober 2026. Branch: feature/whatsapp-gateway.

**Hasil: PASS validasi lokal; NO-GO produksi sampai staging server dan gateway nyata diverifikasi.**

Validasi ini memperbarui status NOT TESTED database lokal pada laporan implementasi sebelumnya. Tidak ada perubahan pada kode aplikasi dalam tahap ini; yang ditambahkan adalah skrip pengujian integrasi yang dapat dijalankan ulang, perintah npm, dan laporan.

## Lingkungan yang digunakan

- PostgreSQL 17.11: cluster tes baru di work/pg-whatsapp-validation, terpisah dari C:\pgsql\data yang sudah ada.
- Bind hanya 127.0.0.1:55439, database buna_wa_validation. Tidak membaca atau memakai kredensial .env aplikasi asli.
- Tujuh migrasi, termasuk GatewayOutbox, berhasil diterapkan ke database tes kosong ini.
- Data pelanggan, akun, nomor telepon, token, dan kunci tanda tangan semuanya sintetis.
- Tes database mengganti seluruh fetch dengan respons tiruan di setiap proses. Tes HTTP memblokir fetch keluar pada server dan memakai mode simulasi. Tidak ada request ke gateway nyata atau pesan WhatsApp live.
- Build produksi yang sudah diverifikasi dijalankan sementara pada 127.0.0.1:3309.
- Server aplikasi tes dan cluster PostgreSQL tes sudah dihentikan setelah validasi. Data serta bukti tes tetap disimpan di folder work untuk pemeriksaan ulang; port 3309 dan 55439 tidak lagi mendengarkan.

## PostgreSQL: 12/12 PASS

| Skenario | Hasil |
|---|---|
| Transaksi dibatalkan: data bisnis, log, dan outbox ikut rollback | PASS |
| Insert outbox sengaja ditolak PostgreSQL: pembuatan pesanan ikut rollback | PASS |
| Pesanan, READY, invoice retail, invoice partner: empat notifikasi tersimpan tanpa HTTP | PASS |
| Delapan permintaan identik bersamaan menghasilkan satu pesan persisten | PASS |
| Dua proses worker bersamaan memproses 20 kunci, tepat satu POST tiruan per kunci | PASS |
| Proses mati sesudah claim sebelum penerimaan tiruan: restart tidak POST | PASS |
| Proses mati sesudah penerimaan tiruan: restart tidak mengulang POST | PASS |
| Respons tiruan hilang: restart mempertahankan UNKNOWN tanpa retry | PASS |
| Update hasil sengaja gagal di PostgreSQL setelah penerimaan: restart tidak mengulang POST | PASS |
| UNCERTAIN dan lookup 404 tetap ditahan; status SENT dapat direkonsiliasi melalui GET | PASS |
| Backlog 25 pesan dengan batch 10 akhirnya seluruhnya diperiksa | PASS |
| Simulasi dan force setelah mengganti provider tidak melewati pengaman | PASS |

Kesalahan PostgreSQL yang sengaja dimunculkan dalam log (injected outbox/result failure dan unique constraint) adalah bagian dari pengujian, bukan kegagalan suite. Dua percobaan awal memperbaiki fixture pengujian: kunci tanda tangan dummy yang belum disetel dan format ID respons tiruan. Run akhir lulus seluruh skenario.

## HTTP pada build produksi lokal: 6/6 PASS

- GET connection tanpa sesi: 401.
- GET connection sebagai kasir: 403.
- GET connection sebagai owner: 200, hanya state unknown ketika token tidak tersedia; tidak mengekspos jid/token.
- POST pesan uji dengan sesi owner dan mode simulasi: SIMULATED.
- Mengulang request uji identik: ID pesan tetap sama.
- POST dengan Origin lintas situs: 403.

## Pemeriksaan tambahan

- TypeScript setelah penambahan skrip integrasi: PASS.
- Kedua skrip menolak DATABASE_URL selain database validasi lokal yang ditentukan: PASS.
- git diff --check: PASS.
- Baseline aplikasi tetap commit implementasi e4f30a4: 285/285 unit tests dan build produksi PASS dari tahap sebelumnya. Kode aplikasi tidak berubah pada tahap validasi ini; suite unit/build tidak diulang tanpa alasan.

## Menjalankan ulang

Jalankan dari worktree WhatsApp. Siapkan/start cluster tes terisolasi pada port 55439 dan database buna_wa_validation. Jangan arahkan perintah ke database aplikasi lain.

```powershell
$env:DATABASE_URL='postgresql://postgres@127.0.0.1:55439/buna_wa_validation'
$env:BUNA_WA_DB_TEST='1'
npx.cmd prisma migrate deploy
npm.cmd run test:whatsapp:db
npm.cmd run test:whatsapp:http
```

Skrip database membersihkan NotificationLog dan GatewayOutbox hanya dalam database validasi yang lolos pengaman. Skrip HTTP memerlukan build .next/standalone yang sudah ada dan port 3309 kosong. Jangan menjalankan dua suite validasi secara bersamaan karena keduanya memakai database tes yang sama. Token dummy dan simulasi dipaksakan oleh skrip; tidak perlu token gateway nyata.

## Yang masih belum terbukti

- Keberadaan dan akses staging server: belum teridentifikasi. Pengguna belum mengetahui apakah staging sudah tersedia; tidak disimpulkan bahwa staging pasti tidak ada.
- Jaringan cPanel ke gateway AWS, Bearer send token nyata, koneksi WhatsApp, dan status pesan pada gateway sebenarnya.
- Perilaku deployment, restart server hosting, jadwal worker, backup/restore, dan pengujian browser visual.
- Pembuktian penerimaan pesan pada nomor uji yang disetujui. Memerlukan izin pesan live yang spesifik dan token melalui konfigurasi aman, bukan chat.
- Operator tetap perlu memeriksa UNKNOWN tanpa ID gateway; tidak ada lookup-by-key atau tombol paksa kirim ulang dalam implementasi ini.

Tidak ada merge, push, deploy, perubahan database production, pengiriman pesan live, atau perubahan pada revisi QRIS di folder asli. Langkah berikutnya adalah menemukan/menyiapkan staging server terpisah, lalu menjalankan pemeriksaan gateway nyata dengan izin yang jelas.
