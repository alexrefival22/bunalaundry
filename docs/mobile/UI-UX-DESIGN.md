# UI/UX BunaLaundry App — 2.1

Nama aplikasi BunaLaundry App, versi konfigurasi 2.1.0/code 4. Navigasi bawah: Beranda, Kasir, Pesanan, Menu. Identitas visual memakai cobalt #2459FF, putih, teks ink #111D34 dan teks sekunder #607184, dengan theme terpusat di src/theme.ts.

## Arah visual dan ukuran

Arah bold yang dipilih pengguna dipertahankan: headline Masuk/Bersih/Beres, strip ringkasan angka, daftar pesanan bergaris pemisah dan ilustrasi clay laundry. Iterasi 2.1 mengecilkan ukuran visual menu/tombol, padding, judul, ikon dan navigasi agar lebih ringkas. Sasaran sentuh tetap minimal 48 dp; teks tetap mengikuti font scaling. Warna tidak menjadi satu-satunya penanda status atau pilihan.

Gambar laundry-hero-v1.png dan laundry-menu-atlas-v1.png bersifat dekoratif; label native tetap tersedia. Kedua PNG asli berukuran 1254x1254 dengan alpha, dan atlas 3x3 diclip saat render. Prompt/peta atlas ada di assets/illustrations/ASSETS.md. Komponen reusable berada di OperationalUI.tsx, Artwork.tsx dan Touch.tsx.

## Splash dari aset pengguna

OpeningSplash.tsx memakai logo yang disertakan dalam buna-splash.zip dan mengadaptasi arah animasi kode menjadi komponen native. Tidak menambahkan pemutar MP4 atau WebView. Splash tampil maksimal 2,4 detik, memiliki tombol lewati dan tidak menunggu login/network. Mode kurangi gerakan menampilkan logo statis. Native splash OS memakai logo yang sama dengan latar putih; setelahnya animasi pembuka berjalan di dalam aplikasi.

Respons tombol memakai skala singkat 0.985, kemudian kembali ke 1; perpindahan isi memakai opacity singkat. Keduanya mengikuti Reduce Motion, membersihkan listener/animasi saat unmount dan tidak menghapus state form. Scroll kembali ke atas saat tab, langkah atau detail berubah.

## Kasir dan pelanggan

Kasir terdiri dari tiga langkah: pelanggan, layanan, pembayaran. Mode Pelanggan baru adalah state eksplisit, sehingga mengetuk tombol yang sama dua kali tetap menampilkan field pelanggan baru. Mode pelanggan terdaftar memakai CustomerPicker dengan pencarian di server, maksimal lima opsi per halaman, navigasi halaman dan ringkasan pilihan setelah dipilih. Hasil lama disembunyikan ketika query/halaman berubah. Banyaknya pelanggan tidak lagi menentukan panjang seluruh form Kasir.

Menu > Pelanggan menyediakan Tambah pelanggan untuk role dengan customers.manage. CustomerForm memuat nama, nomor WhatsApp/telepon, email, alamat dan catatan internal sesuai batas web. Pembuatan pelanggan aktif memakai endpoint existing. Tidak ada checklist WhatsApp pada formulir master pelanggan karena web/API tidak mempunyai pemicu notifikasi untuk pembuatan pelanggan.

## Diskon, status, WhatsApp dan invoice

Checkout mendukung diskon nominal atau persen beserta alasan. Estimasi memakai computeOrderTotals yang disalin dari kode canonical; server tetap menetapkan nominal akhir dan validasi kebijakan role. Jenis diskon, nilai dan alasan ikut dikirim, sedangkan subtotal/diskon/total ditampilkan sebelum konfirmasi.

Ubah status memakai dropdown yang dibatasi transisi dan role, field catatan, checklist WhatsApp dan konfirmasi simpan. Status yang mempunyai template perubahan adalah READY, DELIVERING dan COMPLETED; aplikasi menjelaskan bila status terpilih tidak memiliki template. Pengaturan server tetap menentukan apakah pesan diproses.

Checklist WhatsApp terpisah tersedia untuk pesanan baru, konfirmasi uang muka, pembayaran lanjutan, penerbitan/kirim ulang invoice dan perubahan status. Opsi pesanan dan uang muka tidak saling memaksa. Umpan balik membedakan terkirim, simulasi tercatat, antrean, tidak dikirim, gagal dan hasil belum pasti. Aplikasi tidak mengklaim pesan terkirim hanya karena data transaksi tersimpan.

Invoice dapat diekspor sebagai PDF canonical dari endpoint web yang sama. Mobile mengunduh biner dengan sesi autentik, memeriksa tipe/header file, menyimpan di cache privat, lalu membuka share sheet untuk menyimpan atau membagikan PDF. Tidak ada perhitungan ulang invoice di client.

## Verifikasi dan batas bukti

360 tes backend dan 29 mobile lulus; bundel Android berhasil. App aktual dirender dalam fixture React Native Web dengan mock API, bukan layar mockup terpisah. Diuji: Pelanggan baru tetap aktif setelah ketukan kedua; checkout diskon 10% Rp35.000 menjadi Rp31.500 dengan payload notifikasi pesanan false/uang muka true; pilihan status READY; penerbitan invoice dan unduhan PDF mock; serta POST tambah pelanggan dari Menu. Data fixture dan adapter review berada di work/ di luar APK.

Pratinjau browser tidak membuktikan perilaku Android native. Instalasi/update, animasi nyata, tombol back, keyboard, font besar, safe area, cookie sesi, unduhan/share sheet PDF, role lain dan transaksi E2E masih perlu dicoba di perangkat. Backend staging dan tes transaksi HTTP 2.1 lulus; hasil deployment dan APK dicatat pada TEST-REPORT/BUILD-APK. Tidak ada klaim produksi siap.

## Pembaruan 2.2

Header memakai logo android512 asli dari ZIP pengguna dan teks BunaLaundry App. Beranda diganti menjadi statistik pendapatan berbasis pembayaran, refund, piutang, grafik dan rincian canonical dashboard web. Semua contoh browser berlabel Data contoh.

Form/master data memakai baris ringkas, font isi14 dan kontrol minimal48dp. Menu menyediakan create/edit/delete atau deactivate sesuai endpoint/izin web; data keuangan/audit tidak dibuat CRUD bebas. Intake memiliki3tab, picker/filter/pagination, detail collapsible, PDF dan prefill Kasir yang mempertahankan jumlah, kategori dan berat. Checkbox lunas mengisi due/total dan nonaktif ketika nominal diedit manual.

Pratinjau App asli sudah menguji tambah mitra, intake, PDFmock, prefill dan autofill lunas. Server staging lulus51 pemeriksaan integrasi. Ini belum membuktikan instalasi, keyboard, font besar, print/share sheet atau printer fisik pada perangkat Android.
