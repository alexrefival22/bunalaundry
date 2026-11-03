# Inventaris fitur BunaLaundry App 2.2

Implementasi bukan bukti pengujian Android nyata. Rincian pengujian ada di TEST-REPORT.md.

## Matriks pengelolaan Menu

Tindakan mengikuti endpoint serta izin web. Tidak semua jenis data memiliki operasi CRUD yang sama.

| Menu | Tindakan source mobile | Perlindungan/ketentuan web |
|---|---|---|
| Pelanggan | Daftar/cari/detail, tambah, ubah, aktif/nonaktif, hapus | Pelanggan dengan riwayat pesanan tidak dapat dihapus |
| Layanan & harga | Daftar/cari/detail, tambah, ubah harga/data, aktif/nonaktif, hapus | Layanan yang telah dipakai pada pesanan dilindungi |
| Treatment | Daftar/cari/detail, tambah, ubah, aktif/nonaktif, hapus | Treatment yang telah dipakai dilindungi |
| Mitra | Daftar/cari/detail, tambah, ubah kontak/tempo/kredit/siklus/status | Mitra dinonaktifkan; tidak tersedia aksi hapus permanen pada web |
| Pengeluaran | Daftar/filter/detail, tambah, hapus | Web tidak menyediakan aksi ubah entri pengeluaran |
| Target | Daftar/filter/detail, tambah, ubah nominal/catatan, hapus | Jenis dan kunci periode tidak diubah pada edit |
| Karyawan & akun | Daftar/cari/detail, tambah, ubah, aktif/nonaktif | Izin users.manage; perlindungan Owner/akun sendiri tetap diperiksa server; akun tidak dihapus permanen |
| Invoice retail | Daftar/cari, detail pesanan terkait, penerbitan, PDF/cetak, WhatsApp | Dokumen terbit bukan master data yang bebas diedit/dihapus |
| Invoice mitra | Daftar/filter/detail, penerbitan, pembayaran, VOID, PDF/cetak, WhatsApp | VOID hanya sebelum pembayaran; snapshot dokumen tetap dipertahankan |
| Riwayat pembayaran | Daftar/lihat; pencatatan melalui pesanan/invoice terkait | Catatan finansial tidak disediakan sebagai CRUD bebas |
| Audit aktivitas | Daftar/lihat | Catatan audit tidak dapat diubah/dihapus melalui menu |


Intake/pengiriman/rekonsiliasi, PDF, pesanan mitra dari intake, diskon, pembayaran lunas/parsial, edit pesanan dan dashboard pendapatan telah diimplementasikan. Pengujian API staging lulus. Printer fisik, scan, push dan E2E semua role di HP belum selesai. Harga khusus mitra dibaca dari server; repository tidak menyediakan endpoint pengelolaan harga khusus.
