# SoleKasir untuk usaha jasa dan produk

Alur operasional baru memakai istilah barang/item, layanan, bundling, dan produk. Nama merek SoleKasir tetap dipertahankan. Pembayaran seluruhnya manual: aplikasi mencatat uang yang sudah diterima atau dikembalikan, tidak memproses pembayaran bank atau kartu.

## Mulai menggunakan

1. Buka **Lainnya → Outlet & drop point**, buat minimal satu outlet aktif. Tambahkan outlet cabang dan titik titip jika diperlukan.
2. Buka **Katalog & promosi**. Tambahkan layanan beserta kategori, harga, dan harga pokok. Tombol **Salin layanan lama** menyalin katalog lama dengan ID tetap tanpa menimpa entri yang sudah disalin; lengkapi harga pokok setelah impor.
3. Buat bundling dari layanan yang ada dan tentukan harga paket. Harga paket dihitung sekali. Tambahkan produk di tab Produk; stok produk dan bahan dikelola di halaman Stok (lihat Pengelolaan toko).
4. Buat promosi nominal atau persentase dengan kode, minimum belanja, tanggal mulai/akhir, dan status aktif. Promo berlaku pada subtotal item, sebelum ongkos antar-jemput. Diskon persentase dibulatkan ke bawah ke rupiah bulat. Satu promo atau satu diskon manual per order.
5. Buka **Shift kasir**, pilih outlet, masukkan saldo awal laci. Satu outlet memiliki satu shift terbuka di seluruh perangkat. Pencatatan uang tunai membutuhkan shift terbuka.
6. Buat transaksi: pilih pelanggan, outlet/jalur penerimaan, satu estimasi selesai untuk seluruh order, lalu item dan layanan/paket/produk. Isi nama, jumlah, dan catatan bila perlu. Pilih pembayaran awal bila ada, periksa ringkasan, lalu simpan.
7. Pengerjaan cukup **Diproses → Selesai**. Pengambilan dicatat terpisah setelah selesai dan lunas. Mengembalikan status ke Diproses memerlukan owner dan alasan. Sebelum diambil atau dibatalkan, semua staf dapat mengubah estimasi selesai, catatan, dan alamat antar jemput; nilai lama dan baru tercatat di aktivitas order. Bila order berubah di perangkat lain, perubahan ditolak dan isi terbaru harus dimuat dulu. Barang, harga, dan pembayaran tidak bisa diubah.

   Bila barang atau harganya salah, pemilik memakai **Batalkan dan buat ulang** di detail order. Uang yang sudah tercatat harus direfund atau dikoreksi dulu, lalu dicatat lagi di order pengganti. Order lama dibatalkan, stok dan poinnya kembali, dan isinya dibuka di layar kasir dengan harga dan promo hari ini; setiap perbedaan ditulis di sana. Bila berhenti di tengah, tombol **Buat ulang order ini** di order batal melanjutkannya. Satu order batal hanya bisa punya satu pengganti, dan keduanya saling menyebut nomor. Order berisi paket member tidak bisa dibuat ulang dari sini.
8. Tutup shift dengan menghitung uang fisik. Aplikasi menyimpan jumlah seharusnya, hasil hitung, dan selisih. Pembuka shift atau owner dapat menutup shift.

## Pelanggan dan pembayaran

Profil pelanggan berisi nama, nomor WhatsApp, alamat opsional, catatan, dan maksimal 10 label khusus. Nomor pelanggan tetap unik per usaha. Detail pelanggan menampilkan jumlah order, nilai order, dan sisa tagihan dari order yang tidak dibatalkan; nilai order bukan uang yang sudah diterima. Pemilik dapat mengekspor semua pelanggan ke CSV.

Metode pencatatan: tunai, transfer bank, QRIS, e-wallet, kartu debit, kartu kredit, dan lainnya. DP dan pembayaran lanjutan mengurangi sisa tagihan. Penerimaan tunai menghitung kembalian dari uang diserahkan. Hanya nominal yang diterapkan ke pembayaran masuk saldo shift, bukan seluruh uang diserahkan.

Refund mencatat dana yang dikembalikan. Koreksi membalik pembayaran keliru sepenuhnya satu kali dengan alasan. Kedua aksi hanya untuk owner. Riwayat asli tetap tersimpan. Refund/koreksi tunai dan pengeluaran tunai memengaruhi shift yang sedang terbuka pada outlet order. Semua metode lain tidak memengaruhi uang laci.

## Dashboard dan laporan

Dashboard menyediakan ringkasan hari ini, 7 hari terakhir, bulan ini, pemilihan outlet, penjualan, pengeluaran, surplus kas, estimasi laba kotor, antrean, tunggakan, dan shift aktif. Keuangan keseluruhan hanya untuk owner; kasir melihat operasional dan shift.

Laporan memiliki tab Penjualan, Keuangan, Operasional, grafik harian, kalender, layanan/produk populer, pembagian jalur pesanan, metode pembayaran, dan CSV. Nilai penjualan/harga pokok mengikuti tanggal order masuk; penerimaan/refund/koreksi/pengeluaran mengikuti tanggal pencatatannya. Estimasi laba kotor = nilai order setelah diskon dan ongkir dikurangi harga pokok tersimpan, belum laba bersih akuntansi. Surplus kas = penerimaan − refund − koreksi − pengeluaran seluruh metode. Tagihan periode adalah saldo terkini order pada periode yang belum batal/diambil.

## Printer dan nota

Menu **Printer & nota** mengatur format thermal 58 mm, 72 mm, 80 mm, atau A4; syarat pada nota; 1–3 salinan; dan uji cetak. Pilih 72 mm bila sisi nota 80 mm terpotong. Printer dipilih melalui dialog cetak sistem perangkat. Pada printer thermal pilih ukuran kertas yang sesuai, skala 100%, nonaktifkan header/footer browser. Salinan sudah disusun aplikasi; gunakan 1 salinan pada dialog sistem agar tidak tercetak berulang ganda.

Detail order menyediakan nota, cetak, PNG, PDF, salin teks, dan dua tombol WhatsApp: **Kabari** memakai template dari Pengaturan toko (order diterima atau siap diambil), **Kirim nota lengkap** memakai teks nota. Keduanya diperiksa dan dikirim sendiri. Order antar jemput punya tombol **Cetak resi**: nomor, nama, telepon, alamat antar, jumlah barang, sisa tagihan, dan catatan, tanpa rincian harga. Tombolnya mati bila alamat kosong atau order batal. PNG/PDF memakai layout dokumen tersendiri; format thermal berlaku untuk cetak browser. Printer fisik/Bluetooth langsung tidak diklaim terhubung. Tautan invoice publik bisa dibuat dari detail order; isinya beku dan berlaku 3 hari.

**Tautan status pelanggan** di detail order menampilkan tahap dan estimasi terbaru di `/lacak/{token}` selama 90 hari, tanpa nama pelanggan, barang, atau tagihan. Bisa diganti atau dicabut. Template WhatsApp mengenal `{link}`: tombol Kabari membuat tautannya bila belum ada. Toko yang sudah berjalan perlu menambahkan `Cek status: {link}` sendiri di Pengaturan.

**Nomor order** berbentuk `AWALAN-TTBBHH-KODE`, misalnya `SK-261224-4F8A1C2E`. Awalannya diatur di Pengaturan toko dan hanya berlaku untuk order baru; order lama tetap memakai `POS-`. Delapan huruf terakhir adalah kode uniknya. Kotak cari di daftar order menerima nomor dengan awalan apa pun, awal nomornya, atau kodenya saja. Label barang selalu memuat kode itu.

## Pengelolaan toko

- **Karyawan** (pemilik): nama, peran, penempatan, gaji pokok, komisi per barang dan persen. Ini daftar kerja. Akun kasir diundang di bagian **Akses masuk** pada layar yang sama.
- **Pekerjaan** (semua staf): petugas dipilih per barang di kasir atau detail order. Menandai order selesai ikut menyelesaikan pekerjaannya. Pekerjaan yang selesai tidak dapat dibuka lagi supaya komisi tidak terhitung dua kali.
- **Gaji** (pemilik): pokok + komisi + tambahan − absen − kerusakan − kasbon. Draf → terkunci → dibayar. Bulan hanya bisa dikunci setelah berakhir (pukul 00.00 WIB tanggal 1 berikutnya), jadi pekerjaan akhir bulan tidak tertinggal. Slip yang terkunci sebelum aturan ini ada dan kurang hitung ditampilkan sebagai peringatan; slipnya tidak diubah. Menandai dibayar mencatat satu pengeluaran dengan ID `gaji-YYYY-MM`.
- **Stok** (pemilik): bahan, produk jual, takaran per layanan, dan riwayat. Setelah order tersimpan, nota langsung terbuka; stok dan petugas dicatat di belakang layar, satu transaksi per barang. Bila belum selesai, detail order menampilkan peringatan dengan **Coba lagi**, dan daftar order menampilkan saringan **Stok/petugas belum tercatat**. Tandanya tersimpan di server, jadi tetap ada setelah halaman ditutup. Mengulang tidak memotong dua kali. Potongan memakai takaran yang berlaku saat dijalankan. Order dari versi lama tidak punya tanda ini. Stok boleh minus. Paket (bundling) memotong bahan dari semua layanan di dalamnya.
- **Member & poin** (pemilik): paket member dijual dari profil pelanggan sebagai order lunas. Poin masuk saat barang lunas diambil dan ditukar sebagai potongan di kasir. Satu order memakai satu jenis potongan. Poin tidak kedaluwarsa. Refund setelah barang diambil menarik poin yang didapat sebanding dengan uangnya, paling banyak sebesar saldo; poin yang pernah ditukar tidak kembali. Refund sebelum aturan ini tidak dikoreksi otomatis. Membership hanya bisa diganti order yang lebih baru; mengakhirinya mengubah tanggal akhir, tidak menghapus catatannya.
- **Pengeluaran** (pemilik): setiap catatan baru memakai satu kategori. Catatan lama tampil sebagai Tanpa kategori. Pembayaran gaji otomatis masuk kategori Gaji. Total per kategori ada di Laporan, tab Keuangan, dan di CSV.
- **Langganan** (pemilik): masa aktif toko.
- Kasir dapat menyimpan satu draf keranjang per akun di perangkat, serta mencetak nota dan label otomatis.

Belum ada: foto barang, akun teknisi/kurir, absensi, kedaluwarsa poin, kuota promo, pindai QR, dan halaman publik member.

## Data lama dan batas

- Koleksi order, layanan, pembayaran, dan invoice lama tetap dipertahankan. Layar untuk membukanya sudah tidak ada. Tidak ada penghapusan atau migrasi transaksi otomatis.
- Laporan baru menghitung transaksi format baru. Pelanggan digunakan bersama agar tidak perlu didaftarkan ulang.
- Satu order maksimal 20 baris, masing-masing hingga 999 unit dan 10 layanan. Banyak barang serupa memakai jumlah, tanpa detail per pasang. Maksimal nominal per order/subtotal/harga pokok Rp100.000.000.
- Harga per unit bisa disepakati manual. Snapshot nama, layanan, harga, biaya, pelanggan, dan outlet pada order tidak berubah ketika katalog diperbarui.
- Penyimpanan tetap memerlukan internet. Tidak ada verifikasi pembayaran otomatis, gateway, pengiriman WhatsApp otomatis, atau routing kurir.
- Pembacaan laporan dibatasi agar tidak menampilkan total parsial; jika periode terlalu besar, aplikasi meminta periode/outlet lebih kecil.

## Penyimpanan dan penerapan

Koleksi baru pada `stores/{storeId}`: `posOrders`, `posCatalog`, `posLocations`, `posPromotions`, `posPayments`, `posExpenses`, `posShifts`, `posActiveShifts`, dan `posSettings/printer`. Pelanggan lama mendapat field opsional `address` dan `labels`. Order baru menyimpan satu `dueAt` dan status `processing`/`done`; pengambilan/pembatalan tetap terpisah.

Untuk menjaga batas evaluasi Firestore, item dibagi menjadi grup immutable maksimal tiga baris dalam `posOrders/{id}/lineGroups/{0–6}`. Order header, grup item, audit, pembayaran, dan saldo shift disimpan atomik. Rules memvalidasi bentuk item, kuantitas, subtotal, diskon, harga pokok, saldo, dan hubungan antar dokumen. Global ledger owner memiliki mirror per order untuk akses kasir.

Jalankan build dan pengujian sebelum penerapan. Rilis perlu menyertakan **Firestore Rules dan indeks baru** bersama aplikasi; tunggu indeks selesai dibangun. File indeks mempertahankan indeks lama. `node scripts/pos-indexes.mjs` menghasilkan tambahan indeks POS secara idempotent. Pengujian emulator tidak membuktikan indeks produksi atau printer fisik.

Untuk pratinjau demo: jalankan emulator lokal, `npm run seed`, kemudian `npm run seed:pos`. Kedua seed hanya memakai emulator loopback `demo-solekasir`, tidak menyentuh produksi. Jangan menjalankan seed selama pengujian rules karena fixture pengujian mengosongkan data emulator.
