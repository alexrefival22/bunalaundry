# Update fitur partner — 9 November 2026

## Penggunaan

1. Buka **Partner → Barang & kategori** pada partner yang dituju.
2. Tambahkan **Jenis barang** (nama saja) dan **Kategori layanan** (misalnya Hotel dan Restaurant). Daftar masing-masing partner terpisah. Nama dapat diubah atau dinonaktifkan; dokumen yang sudah dibuat tetap memakai nama saat transaksi.
3. Pada **Operasional partner → Intake baru**, pilih partner lalu nama barang dari dropdown. Jumlah, satuan, berat, dan catatan tetap seperti sebelumnya.
4. Dari detail batch, pilih **Buat pesanan**. Pilih kategori layanan, isi satu atau lebih layanan beserta jumlah/harganya, lalu centang **List barang**. Setiap baris barang diambil seluruh jumlahnya; barang tidak otomatis menjadi baris tagihan.
5. Buat pesanan berikutnya dari batch yang sama untuk barang yang masih belum dipilih. Barang yang sudah terhubung ke pesanan tidak bisa dipilih lagi, termasuk saat dua pengguna menyimpan bersamaan. Pembatalan pesanan tidak otomatis melepas hubungan barang; penghapusan permanen pesanan batal mengikuti aturan Owner yang sudah ada dan melepas hubungan tersebut.
6. Pada **Invoice Partner**, pilih partner dan periode, filter batch intake, lalu kategori. Centang pesanan atau gunakan **Pilih semua** untuk hasil filter. Pilihan tetap tersimpan ketika berpindah kategori, sehingga satu invoice dapat berisi satu atau beberapa kategori/batch.
7. Dokumen web/cetak dan PDF menampilkan layanan, qty, berat, harga, serta jumlah, dikelompokkan berdasarkan kategori dengan subtotal. Rincian barang fisik tetap melalui PDF batch intake.

Periode invoice mengikuti **tanggal penerimaan batch intake**. Pesanan tanpa batch mengikuti tanggal pesanan. Harga tetap dihitung ulang di server dan mengikuti harga khusus partner.

## Kompatibilitas data lama

- Migrasi hanya menambahkan tabel/kolom; pesanan, pembayaran, dan snapshot invoice lama tidak ditulis ulang.
- Nama barang dari riwayat intake diisikan ke master masing-masing partner, dengan duplikasi huruf besar/kecil digabungkan.
- Batch lama yang sudah memiliki pesanan nonbatal diberi `legacyReserved` pada barangnya. Sistem lama tidak mencatat alokasi barang per pesanan, sehingga migrasi tidak menebak pembagiannya atau membiarkan barang yang mungkin sudah ditagihkan dipilih kembali.
- Batch lama tanpa pesanan nonbatal masih dapat dipakai pada alur baru.
- Pesanan/invoice lama tanpa kategori ditampilkan sebagai **Tanpa kategori**. Kategori baru tidak dipaksakan pada dokumen lama.
- Snapshot invoice baru membekukan nama kategori sehingga perubahan nama master tidak mengubah dokumen yang sudah terbit.

## Validasi

- `npm run typecheck`
- `npm test` — 348 tes, termasuk pengelompokan kategori dan snapshot kategori.
- `npm run build` — build produksi berhasil; pada Windows/OneDrive gunakan output `.next-local` melalui `BUNA_NEXT_DIST_DIR`.
- `npx tsx scripts/partner-feature-validation.ts` — database PostgreSQL lokal sementara bernama `buna_partner_update`, mencakup pemisahan partner, alokasi seluruh baris, duplikasi/concurrency, rollback, harga server, berat, periode intake, invoice satu/multi kategori, snapshot, dan PDF.
- `npx tsx scripts/partner-http-validation.ts` — hasil build berjalan di `127.0.0.1:3063`, mencakup halaman, autentikasi, validasi, duplikasi nama, origin, dan izin per role.
- Migrasi diuji pada database kosong dan contoh data lama. Hasil migrasi cocok dengan schema Prisma (`No difference detected`).

Kedua skrip integrasi hanya mau berjalan terhadap database lokal sementara tersebut. Jangan arahkan ke database produksi.

## Deploy nanti

Belum ada deploy atau perubahan database hosting. Saat deploy dijadwalkan: backup database, jalankan `npm ci`, `npx prisma migrate deploy`, build, restart aplikasi, lalu periksa alur partner. Migrasi yang disertakan: `20261109143000_partner_catalog_categories`.
