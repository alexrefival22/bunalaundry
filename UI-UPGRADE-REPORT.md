# Laporan upgrade UI publik BUNA Laundry

Branch: `codex/public-ui-upgrade`.

## Fitur

- Carousel layanan: dua baris, tiga kolom desktop, dua kolom tablet, satu kolom ponsel; native horizontal swipe/scroll, panah, indikator, Home/End dan tombol arah. Menghormati reduced motion. Seluruh katalog aktif tersedia; batas 24 layanan sebelumnya dilepas.
- Kalkulator menggunakan katalog yang sama dengan daftar harga dan `priceItem` existing. Mendukung KG/METER desimal, PCS/PAIR/SET bulat, input manual dan slider. Batas UI 100 satuan bukan batas bisnis. Estimasi harga dasar retail tidak memasukkan treatment, harga partner, diskon, pajak atau biaya antar/jemput; semuanya dinyatakan di UI. Tidak ditemukan minimum layanan pada schema/aturan harga existing.
- Aktivitas lacak berupa kelompok anonim, bukan order individual. Setiap kombinasi kategori publik, rentang jumlah dan status wajib memiliki minimal lima customer berbeda. Nama/nomor order/invoice tidak ditampilkan, bahkan dalam payload browser. Kategori dibatasi ke daftar kategori existing; nama layanan snapshot bebas tidak dipublikasikan. Quantity berupa rentang per kategori/satuan, bukan berat persis atau total campuran satuan. Ini mengurangi risiko identifikasi ulang; bukan jaminan anonimitas terhadap seluruh informasi eksternal.
- Query aktivitas hanya retail dalam tujuh hari terakhir, maksimal 100 order dan 21 item/order; order di atas 20 item disembunyikan agar tidak menghasilkan kuantitas parsial. Data publik maksimum 12 kelompok. Cache hasil anonim 15 menit, tanpa endpoint publik tambahan atau polling browser. Status: QUEUED/DRYING/IRONING/QC → diproses, WASHING → dicuci, READY → siap diambil, COMPLETED → selesai. Kelompok kecil tidak dipublikasikan.
- Ticker bergerak kanan ke kiri jika terdapat minimal tiga kelompok, memiliki tombol jeda, berhenti saat hover/fokus, dan statis pada reduced motion. Kondisi data kosong ditangani tanpa membocorkan volume order.
- Favicon: root metadata sebelumnya tidak mendeklarasikan ikon; upload logo hanya memperbarui pengaturan branding. Sekarang metadata global menunjuk PNG 64×64 dari logo terkini, padding persegi tanpa memotong logo, fallback huruf B, pembatasan byte/pixel, validasi path lokal dan MIME PNG. URL berversi hash logo; cache lima menit. Upload existing sudah menghasilkan nama file unik, sehingga logo baru menghasilkan URL favicon baru saat halaman dimuat ulang.

## File dibuat

- `src/app/landing/service-carousel.tsx`
- `src/app/landing/price-calculator.tsx`
- `src/app/lacak/activity-ticker.tsx`
- `src/app/api/favicon/route.ts`
- `src/lib/public-price.ts` dan `public-price.test.ts`
- `src/lib/public-activity.ts` dan `public-activity.test.ts`
- `src/lib/public-activity-data.ts` dan `public-activity-data.test.ts`
- `src/lib/favicon.ts`, `favicon-data.ts`, dan `favicon.test.ts`
- `UI-UPGRADE-REPORT.md`

## File dimodifikasi

- `src/app/landing/services.tsx`, `price-list.tsx`
- `src/app/page.tsx`, `layout.tsx`, `globals.css`
- `src/app/lacak/page.tsx`: perubahan lokal toleransi parameter `orderno` tetap dipertahankan.
- `src/lib/services.ts`: hanya query katalog publik.
- `package.json`, `package-lock.json`: sharp 0.35.5 yang telah tersedia transitif sekarang menjadi dependency langsung untuk pemrosesan ikon.

## Validasi

- Suite awal: 17 file / 249 tes lulus (termasuk sepuluh tes baru).
- Setelah menambah tes query dan memperbaiki penyaringan: seluruh empat file tes baru / 11 tes lulus. Total cakupan 250 tes; suite existing tidak berubah.
- TypeScript final: `npx tsc --noEmit --incremental false` lulus.
- `git diff --check` lulus (peringatan normal konversi CRLF Windows).
- ESLint tidak dikonfigurasi pada repo: tidak ada konfigurasi/dependency ESLint; tidak membuat konfigurasi lint baru. Tahap build memeriksa tipe.
- Build produksi pada salinan sementara tanpa `.env`, menggunakan database dummy loopback: kompilasi dan generasi halaman sukses, exit 0. Ada peringatan EPERM saat menyalin symlink node_modules untuk output standalone Windows; paket standalone belum tervalidasi. Pesan database tidak tersedia memang diharapkan karena endpoint dummy.
- Browser preview terisolasi menggunakan 13 layanan sintetis: desktop 1280px, tablet 768px, ponsel 390px; ukuran kartu sesuai 3/2/1 kolom. Perhitungan halaman semula salah karena nilai CSS persentase; diperbaiki memakai lebar kartu aktual, lalu diuji ulang (3 halaman desktop, 7 ponsel).
- Panah, Home/End dan status disabled di batas akhir diverifikasi. Input 2,5 kg × Rp7.000 → Rp17.500; ganti PCS mereset ke 1; 1,5 PCS ditolak. Tombol jeda ticker diverifikasi. Swipe perangkat sentuh fisik dan preferensi reduced motion OS belum diuji langsung.
- HTTP fallback favicon: 200, image/png, cache lima menit. Tes unit menguji padding nonpersegi, input rusak, serta penolakan path/URL asing. Alur upload logo melalui dashboard belum diuji dengan database nyata.

## Preview dan sebelum produksi

Preview QA dibuat hanya dalam direktori temporary dengan data sintetis, tidak ditambahkan sebagai route aplikasi sebenarnya. Server QA dihentikan setelah pengujian. Untuk preview dengan data nyata: gunakan database pengembangan/staging yang sudah disiapkan, jalankan `npm run dev`, lalu buka `/#layanan`, `/#harga`, dan `/lacak?orderno=...`.

Sebelum deployment:

1. Review perubahan dan kebijakan publikasi kelompok aktivitas anonim. Jika volume terlalu kecil, empty state adalah perilaku yang disengaja.
2. Instal dependency dari lockfile di staging dan ulangi production build pada lingkungan deployment (disarankan Linux); pastikan output standalone dan native sharp tersedia.
3. Uji katalog aktual, login/dashboard existing, query aktivitas PostgreSQL, link tracking dengan kedua bentuk parameter, serta kondisi database tidak tersedia.
4. Uji upload PNG/JPEG/WebP/nonpersegi, ganti/hapus logo, reload halaman publik/internal dan cache browser/CDN. Pastikan volume uploads tetap terpasang.
5. Uji swipe Android/iOS, keyboard, reduced motion, dan kategori/quantity campuran. Deploy hanya melalui prosedur rilis terpisah setelah review.

Tidak ada perubahan schema, migrasi, autentikasi, API tracking existing, dashboard, atau logika transaksi. Tidak ada `.env` dibaca/diubah, deploy, push, atau commit.
