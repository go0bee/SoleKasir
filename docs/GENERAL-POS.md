# SoleKasir untuk usaha jasa dan produk

Alur operasional baru memakai istilah barang/item, layanan, bundling, dan produk. Nama merek SoleKasir tetap dipertahankan. Pembayaran seluruhnya manual: aplikasi mencatat uang yang sudah diterima atau dikembalikan, tidak memproses pembayaran bank atau kartu.

## Mulai menggunakan

1. Buka **Lainnya → Outlet & drop point**, buat minimal satu outlet aktif. Tambahkan drop point bila ada; drop point dipilih saat membuat order.
2. Buka **Katalog & promosi**. Tambahkan layanan beserta kategori, harga, dan harga pokok.
3. Buat bundling dari layanan yang ada dan tentukan harga paket. Harga paket dihitung sekali. Tambahkan produk di tab Produk; stok produk dan bahan dikelola di halaman Stok (lihat Pengelolaan toko).
4. Buat promosi nominal atau persentase dengan kode, minimum belanja, tanggal mulai/akhir, dan status aktif. Diskon persentase dibulatkan ke bawah ke rupiah bulat. Satu order memakai satu potongan: promo, diskon manual, member, atau poin.
5. Buka **Shift kasir**, pilih outlet, masukkan saldo awal laci. Satu outlet memiliki satu shift terbuka di seluruh perangkat. Pencatatan uang tunai membutuhkan shift terbuka.
6. Buat transaksi: pilih pelanggan, outlet, dan satu estimasi selesai untuk seluruh order, lalu item dan layanan/paket/produk. Isi nama, jumlah, dan catatan bila perlu. Harga mengikuti katalog dan hanya pemilik yang bisa mengubahnya per barang; harga katalognya tetap tercatat di order. Pilih jalur penerimaan: datang ke outlet, drop point, atau antar jemput dengan alamat dan ongkos. Pilih pembayaran awal bila ada, periksa ringkasan, lalu simpan.
7. Pengerjaan cukup **Diproses → Selesai**. Pengambilan dicatat terpisah setelah selesai dan lunas. Mengembalikan status ke Diproses memerlukan owner dan alasan. Estimasi, catatan, dan alamat antar jemput bisa diubah setelah order tersimpan, dan perubahannya tercatat di aktivitas order. Barang dan harganya tidak bisa diubah.
8. Tutup shift dengan menghitung uang fisik. Aplikasi menyimpan jumlah seharusnya, hasil hitung, dan selisih. Pembuka shift atau owner dapat menutup shift.

## Pelanggan dan pembayaran

Profil pelanggan berisi nama, nomor WhatsApp, alamat opsional, catatan, dan maksimal 10 label khusus. Nomor pelanggan tetap unik per usaha. Detail pelanggan menampilkan jumlah order, nilai order, dan sisa tagihan dari order yang tidak dibatalkan; nilai order bukan uang yang sudah diterima. Pemilik dapat mengekspor semua pelanggan ke CSV.

Metode pencatatan: tunai, transfer bank, QRIS, e-wallet, kartu debit, kartu kredit, dan lainnya. DP dan pembayaran lanjutan mengurangi sisa tagihan. Penerimaan tunai menghitung kembalian dari uang diserahkan. Hanya nominal yang diterapkan ke pembayaran masuk saldo shift, bukan seluruh uang diserahkan.

Refund mencatat dana yang dikembalikan. Refund dicatat terhadap satu pembayaran asal dan tidak bisa melebihi sisanya. Koreksi membalik pembayaran keliru sepenuhnya satu kali dengan alasan, selama barang belum diambil dan pembayaran itu belum direfund. Kedua aksi hanya untuk owner. Riwayat asli tetap tersimpan. Refund/koreksi tunai dan pengeluaran tunai memengaruhi shift yang sedang terbuka pada outlet order. Semua metode lain tidak memengaruhi uang laci.

## Dashboard dan laporan

Dashboard menyediakan ringkasan hari ini, 7 hari terakhir, bulan ini, pemilihan outlet, penjualan, pengeluaran, surplus kas, estimasi laba kotor, antrean, tunggakan, dan shift aktif. Keuangan keseluruhan hanya untuk owner; kasir melihat operasional dan shift.

Laporan memiliki tab Penjualan, Keuangan, Operasional, grafik harian, kalender, layanan/produk populer, metode pembayaran, dan CSV. Nilai penjualan/harga pokok mengikuti tanggal order masuk; penerimaan/refund/koreksi/pengeluaran mengikuti tanggal pencatatannya. Estimasi laba kotor = nilai order setelah diskon dikurangi harga pokok tersimpan, belum laba bersih akuntansi. Surplus kas = penerimaan − refund − koreksi − pengeluaran seluruh metode. Tagihan periode adalah saldo terkini order pada periode yang belum batal/diambil.

## Printer dan nota

Menu **Printer & nota** mengatur, untuk perangkat yang sedang dipakai, format thermal 58 mm, 80 mm, atau A4; syarat pada nota; 1–3 salinan; dan uji cetak. Printer dipilih melalui dialog cetak sistem perangkat. Pada printer thermal pilih ukuran kertas yang sesuai, skala 100%, nonaktifkan header/footer browser. Salinan sudah disusun aplikasi; gunakan 1 salinan pada dialog sistem agar tidak tercetak berulang ganda.

Detail order menyediakan nota, cetak, PNG, PDF, salin teks, dan dua tombol WhatsApp: **Kabari** memakai template dari Pengaturan toko (order diterima atau siap diambil), **Kirim nota lengkap** memakai teks nota. Keduanya diperiksa dan dikirim sendiri. PNG/PDF memakai layout dokumen tersendiri; format thermal berlaku untuk cetak browser. Printer fisik/Bluetooth langsung tidak diklaim terhubung.

Detail order juga membuat dua link untuk pelanggan, tanpa login:

- **Link nota** menampilkan nota dan sisa tagihan terbaru, berlaku 3 hari sejak terakhir dibagikan.
- **Link status** menampilkan tahap dan estimasi tanpa nama pelanggan, barang, atau tagihan, berlaku 90 hari. Variabel `{link}` pada template WhatsApp mengisi link ini.

Mengganti atau mencabut link langsung mematikan link lama.

Nama, alamat, telepon, jam, dan ketentuan toko tersimpan di server dan sama di semua perangkat. Template WhatsApp tersimpan per perangkat.

## Pengelolaan toko

- **Karyawan** (pemilik): nama, peran, penempatan, gaji pokok, komisi per pekerjaan dan persen. Ini daftar kerja, terpisah dari akun masuk.
- **Akses masuk** (pemilik, di halaman Karyawan): undang kasir lewat link, periksa kontaknya, lalu aktifkan. Akses bisa dimatikan kapan saja.
- **Member & poin** (pemilik): paket member dengan potongan persen atau rupiah, dan aturan poin. Membership dijual dari detail pelanggan. Poin masuk saat barang yang sudah lunas diambil dan kembali bila order yang memakainya dibatalkan.
- **Pekerjaan** (semua staf): satu barang dikerjakan satu petugas untuk semua layanannya, dipilih di kasir atau di detail order. Menandai order selesai ikut menyelesaikan pekerjaannya. Pekerjaan yang selesai tidak dapat dibuka lagi supaya komisi tidak terhitung dua kali.
- **Gaji** (pemilik): pokok + komisi + tambahan − absen − kerusakan − kasbon. Komisi rupiah dihitung per layanan atau per barang, dipilih pemilik di halaman Gaji. Per layanan: sepatu dengan dua layanan dihitung dua kali. Per barang: dihitung sekali untuk petugasnya. Pilihan ini berlaku untuk semua gaji yang belum dikunci. Draf → terkunci → dibayar. Hanya pemilik yang bisa mengunci, dan bulannya harus sudah berakhir. Menandai dibayar mencatat satu pengeluaran berkategori Gaji.
- **Stok** (pemilik): bahan, produk jual, takaran per layanan, dan riwayat. Server memotong stok bersamaan dengan tersimpannya order dan mengembalikannya bila order dibatalkan. Stok boleh minus. Paket memotong bahan dari semua layanan di dalamnya.
- **Pengeluaran** (pemilik): setiap catatan memakai satu kategori. Total per kategori ada di Laporan, tab Keuangan, dan di CSV.
- **Langganan** (pemilik): paket, masa aktif, pembayaran lewat Fintar, dan riwayat tagihan. Status bayar selalu ditanyakan ke backend, bukan dibaca dari alamat kembali.
  - Setelah masa tenggang habis, data toko hanya bisa dilihat dan kasir ditutup sampai pemilik membayar.
  - Fitur di luar paket (gaji, member dan poin, antar jemput) diberi keterangan di halamannya. Toko tanpa paket memakai semua fitur.
- **Pengelola SoleKasir** (admin platform): permohonan di `/admin/subscriptions`, harga dan isi paket, masa coba, masa tenggang, dan metode bayar di `/admin/plans`, tagihan semua toko di `/admin/invoices`.
- Kasir dapat menyimpan satu draf keranjang per akun di perangkat, serta mencetak nota dan label otomatis.

Belum ada: foto barang, akun teknisi/kurir, absensi, kuota promo, dan pindai QR.

## Batas

- Data toko dimulai kosong di backend. Data dari versi Firestore tidak dipindahkan.
- Satu order maksimal 20 baris. Barang dengan beberapa layanan memakai satu baris per layanan. Nota menampilkan tiap layanan sebagai baris sendiri, dengan nama barang di catatannya.
- Snapshot nama, layanan, harga, biaya, pelanggan, dan outlet pada order tidak berubah ketika katalog diperbarui.
- Menyimpan data memerlukan internet. Tidak ada verifikasi pembayaran otomatis, gateway, pengiriman WhatsApp otomatis, atau routing kurir.
- Laporan paling panjang 366 hari.
