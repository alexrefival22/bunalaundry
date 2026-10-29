# BUNA WhatsApp Gateway — implementasi lokal

Tanggal: 30 Oktober 2026. Branch lokal: feature/whatsapp-gateway.
Baseline: main 362302079a669ad04e0d9abd61b63c2893ad127f, sama dengan origin/main saat diperiksa.

## Lokasi dan isolasi

Repository asal: C:\Users\ThinkPad\OneDrive\Documents\ClineProject\BunaLaundry
Worktree implementasi: C:\Users\ThinkPad\Documents\Codex\2026-10-30\referenced-chatgpt-conversation-this-is-an\work\buna-whatsapp-gateway

Branch feature/qris-payment dan perubahan lokalnya tidak dipindah, di-stash, atau dimasukkan ke branch ini. Fitur hardening QRIS yang belum masuk main tidak termasuk dalam baseline WhatsApp. Penggabungan kedua fitur nantinya memerlukan review tersendiri, terutama settings, invoice, dan tracking.

## Audit main

- src/lib/whatsapp.ts: Meta memakai Graph v21.0 dengan Bearer; Fonnte memakai api.fonnte.com/send dengan token tanpa Bearer; Wablas memakai URL konfigurasi + /api/send-message dengan token tanpa Bearer. Ketiga adaptor tetap dipertahankan.
- Konfigurasi: src/lib/settings.ts dan halaman Pengaturan. Template order, status, invoice retail dan invoice partner sudah tersedia.
- NotificationLog menyimpan pesan dan dedupeKey unik, tetapi pengiriman lama langsung dilakukan dalam request dan kesalahan dianggap FAILED. force menambahkan timestamp, sehingga bukan perlindungan yang tepat untuk hasil pengiriman ambigu.
- Notifikasi lama dibuat setelah transaksi bisnis; crash di antara keduanya dapat kehilangan notifikasi.
- Audit ini memeriksa source lokal, bukan membuktikan akun/provider lama masih bekerja secara live.

## Perubahan

1. Provider gateway ditambahkan ke settings, resolver, dan label UI. URL tetap https://wa-api.bunalaundry.com untuk membatasi tujuan token. Tidak memakai IP langsung, tidak menonaktifkan TLS, dan menolak redirect.
2. Token hanya dari environment server BUNA_SEND_TOKEN. Token tidak dikirim ke browser maupun dimasukkan ke laporan/error. UI tidak menyediakan token gateway dalam versi ini. Gunakan send token, bukan admin token.
3. POST /api/v1/messages mengirim kind=text, to, body, idempotencyKey. Batas waktu 70 detik. 202/queued tidak dianggap SENT. SENT berarti diterima server WhatsApp sesuai kontrak, bukan jaminan dibaca pelanggan.
4. 5xx, timeout, error jaringan, JSON/respons tidak valid menjadi UNKNOWN; uncertain menjadi UNCERTAIN. Tidak ada retry POST otomatis atau fallback ke provider lain.
5. GatewayOutbox adalah antrean database persisten yang terkait NotificationLog. Pesanan baru, perubahan status, invoice retail, dan invoice partner menyimpan antrean dalam transaksi bisnis yang sama. Kegagalan penyimpanan antrean membuat transaksi gateway gagal, bukan diam-diam kehilangan pesan. Provider lama tetap memakai alur lamanya.
6. Worker terpisah mengklaim PENDING secara atomik menjadi UNKNOWN sebelum jaringan. Crash sesudah claim tidak memicu kirim ulang. Log dan hasil antrean diperbarui dalam satu transaksi.
7. Kunci idempotensi gateway adalah hash deterministik dedupeKey bisnis. force tidak melewati deduplikasi gateway. Isi pesan tetap snapshot saat antrean dibuat. Pesan TEST identik dari pengguna/nomor yang sama juga dideduplikasi meskipun timestamp request berubah.
8. Worker memakai GET /api/v1/messages/:id untuk rekonsiliasi QUEUED/UNKNOWN/UNCERTAIN yang sudah mempunyai ID gateway. HTTP 404 tidak memicu pengiriman ulang. Polling memprioritaskan pesan yang belum pernah diperiksa.
9. GET /api/notifications/connection memerlukan permission settings.manage dan hanya mengembalikan state hasil GET /api/v1/connection, tanpa jid/token.
10. Riwayat dan respons UI membedakan antrean, hasil belum pasti, dan gagal. Worker dibatasi 10 submit dan 10 pemeriksaan per pemanggilan, maksimal konfigurasi internal 50.

## Konfigurasi dan operasi setelah staging disetujui

- Terapkan migrasi tambahan GatewayOutbox HANYA pada database staging terpisah terlebih dahulu. Migrasi disiapkan, belum dijalankan pada database apa pun dalam pekerjaan ini.
- Pilih provider gateway. Pertahankan whatsapp.simulate=true sampai tes kirim diizinkan.
- Set BUNA_SEND_TOKEN di environment server tanpa memasukkannya ke Git/chat. WHATSAPP_GATEWAY_SEND_ENABLED default false. Pengiriman memerlukan true, provider gateway, notifikasi aktif, simulasi nonaktif, dan token tersedia.
- Jalankan npm run whatsapp:worker dari root project dengan environment yang sudah diberikan oleh process manager/scheduler. Script worker tidak otomatis membaca file .env; injeksikan environment secara eksplisit melalui pengelola proses. Runtime worker memerlukan tsx dari devDependencies; instalasi web standalone saja belum mencukupi.
- Setiap pemanggilan hanya satu pass. Jadwalkan sebagai proses terpisah setelah persetujuan deployment. Tidak ada cron/service yang dipasang oleh implementasi ini. Batasi overlap operasional; klaim database juga melindungi dari worker ganda.
- Untuk menghentikan pengiriman, hentikan worker dan nonaktifkan flag. Perubahan setting diperiksa sebelum tiap claim, tetapi request yang sudah dikirim tidak bisa ditarik kembali.
- Jangan menyalin antrean produksi yang masih PENDING ke staging dengan token live; staging harus memakai data tes terpisah dan simulasi secara default.

## Penanganan UNKNOWN dan UNCERTAIN

- Ada gatewayMessageId: worker hanya memeriksa GET status. SENT/FAILED dapat ditampilkan saat gateway memberi hasil yang jelas.
- Tidak ada gatewayMessageId (misalnya POST timeout sebelum respons): tidak ada lookup-by-key pada tiga endpoint yang dipakai integrasi ini. Pesan ditahan untuk pemeriksaan operator di gateway berdasarkan idempotencyKey dan nomor penerima. Jangan reset menjadi PENDING atau membuat key baru untuk mencoba lagi.
- Crash setelah claim tetapi sebelum POST juga ditahan UNKNOWN. Ini sengaja memilih mencegah duplikasi, dengan konsekuensi pemeriksaan manual.
- Belum disediakan tombol untuk memaksa kirim ulang, mengaitkan ID yang ditemukan operator, atau menyelesaikan ketidakpastian. Verifikasi gateway/WhatsApp terlebih dahulu; tindak lanjut manual memerlukan prosedur dan persetujuan tersendiri.
- Simulasi dan pesan FAILED tetap memakai kunci bisnis semula. Mengaktifkan live tidak otomatis mengubah pesan simulasi menjadi pengiriman nyata. Gunakan data/event tes baru saat validasi live yang disetujui.

## Gerbang staging P0 (belum diuji)

Catat PASS/FAIL/NOT TESTED, waktu, nomor data uji, dan bukti tanpa token.

- Migrasi pada PostgreSQL staging terpisah; rollback transaksi bisnis saat insert outbox gagal.
- Dua request bisnis identik dan dua worker bersamaan: hanya satu POST untuk key yang sama.
- Restart worker sebelum/sesudah claim dan sesudah gateway menerima request tetapi sebelum hasil tersimpan: tidak ada blind retry.
- Mock/staging gateway: queued, sending, sent, uncertain, failed, dead, 400/401/413, 5xx, timeout 70 detik, respons rusak, serta GET 404.
- Backlog lebih dari 10 pesan: status semua pesan akhirnya diperiksa tanpa starvation.
- Semua trigger order/invoice/partner dan notifikasi dinonaktifkan/simulasi; UI tidak mengklaim queued sebagai terkirim.
- Token tidak muncul di browser, respons API, audit, atau error log; endpoint connection menolak pengguna tanpa izin.
- Sesudah izin eksplisit, satu pesan ke nomor uji yang disetujui; verifikasi status pada gateway dan ponsel. Tidak memakai pelanggan nyata sebagai data uji.
- Jalankan regresi ketiga provider lama menggunakan mock atau lingkungan tes yang disetujui.

## Batasan dan keputusan

Belum ada E2E PostgreSQL, penerapan migrasi, uji gateway live, atau validasi cPanel/scheduler. Unit tests dengan mock tidak membuktikan locking dan crash recovery pada database nyata. Tidak ada merge, push, deploy, perubahan DB production, maupun pesan live.

Verdict: siap untuk review kode dan persiapan staging; NO-GO production sampai P0 lulus.

## Hasil verifikasi lokal

- Test suite main + gateway: 285/285 PASS, 20 file (35 tes baru; baseline main 250 tes). Tes QRIS di branch terpisah tidak termasuk angka ini.
- TypeScript: PASS (npm run typecheck, exit 0).
- Prisma schema: PASS (prisma validate). Client berhasil dihasilkan tanpa menjalankan migrasi.
- Worker dinonaktifkan: PASS, submitted=0 dan checked=0 dengan alamat DB dummy yang tidak melayani koneksi.
- Build produksi: dua build PASS; build akhir sesudah pengaman lintas-provider dicatat pada bagian penutup.
- Build memakai DATABASE_URL dummy 127.0.0.1:1; log pembacaan setting/favicon menampilkan kegagalan koneksi yang ditangani aplikasi. Ini bukan hasil tes database.
- Lint standalone tidak dijalankan; repository belum menyediakan konfigurasi ESLint terpisah yang siap dipakai. Build/typecheck tidak dianggap audit lint menyeluruh.
- git diff --check: PASS.
- Pengaman lintas-provider: force tidak mengirim ulang PENDING/QUEUED/UNKNOWN/UNCERTAIN, termasuk ketika provider diganti ke Meta/Fonnte/Wablas.
- Validasi database nyata, locking dua worker, rollback nyata, restart proses, UI browser, dan gateway live: NOT TESTED. Checklist P0 tetap wajib.

Build akhir sesudah seluruh perubahan kode: PASS (npm run build, exit 0; 31/31 static pages).

Pembaruan validasi lokal 30 Oktober 2026: 12/12 skenario PostgreSQL nyata dan 6/6 pemeriksaan HTTP lokal PASS. Migrasi sudah diterapkan hanya pada cluster tes terisolasi. Lihat BUNA-WHATSAPP-GATEWAY-LOCAL-VALIDATION.md untuk bukti dan batasan terbaru; NOT TESTED database lokal di atas adalah status historis tahap implementasi.
