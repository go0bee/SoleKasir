# Model keamanan dan batas MVP

Default deny. UID authenticated harus memiliki membership aktif dan role tepat di store path; anggota store lain tidak memberi akses. Pemilik usaha hanya dapat mengundang kasir dan mengubah `active` milik kasir tokonya (lihat Undangan kasir). Pengelola platform tepercaya hanya dapat membuat owner baru dengan permohonan approved dan pointer akun dalam transaksi yang sama; pengelola dibootstrap di Console. Master services/settings hanya owner dengan exact key/type/value validation. Customer tersedia staff, nomor unik melalui phone lock atomik. Tidak ada delete order/ledger/event/master/customer dari UI/rules (phone lock lama satu-satunya delete operasional saat ganti nomor).

Order create memvalidasi 1–4 item secara eksplisit, snapshot price/name dari layanan aktif, ID item, seluruh sum/discount/paid/balance, pelanggan snapshot dari doc asli, nomor/reservation, timestamp server, event immutable dan pembayaran awal bila ada. Pembaruan hanya tiga keluarga field (progres/pengambilan, batal, uang), tergantung kind audit, exact diff field dan version+1. Semua update membutuhkan event baru; event tidak dapat disisipkan tanpa order version berpasangan. Ledger global dan mirror per-order saling dibuktikan getAfter; ledger tanpa perubahan order atau order saldo tanpa ledger ditolak. Original payment dan void marker memastikan void sekali. Refund/void owner, reason wajib, paid tidak negatif. Cancel tidak mengubah paid. Pengambilan harus semua ready dan balance0. Kasir tidak dapat skip/back status; owner back wajib reason.

Validasi map sepatu dilakukan pada mirror item di subcollection, dengan kesetaraan getAfter terhadap list order. Parent tidak mengulang seluruh validasi tipe setiap item, sehingga ekspresi tidak melewati batas1000 per evaluasi. Perubahan item tanpa order version+1/audit ditolak. Snapshot harga palsu dan lompatan status melalui batch klien yang dimodifikasi diuji secara langsung, tidak hanya melalui validasi repository.

Trusted boundary: Firebase Auth dan Security Rules, jam server, Console/IAM operator. UI validasi memberi pesan mudah tetapi bukan trust boundary. `.env` berisi web config publik; semua akses tetap rules. Firebase Admin atau credentials admin tidak dibundle dalam aplikasi. Seed rules-disabled hanya project demo dan loopback, bukan prosedur production. Developer tools tidak membuat pengguna owner.

**Batas yang harus dipahami:**

1. Rules tidak membuktikan uang tunai diterima, transfer benar, QRIS diselesaikan atau refund dibayarkan. Staff dapat mencatat pembayaran bohong pada order yang dia akses. Verifikasi manual dan SOP pemeriksaan tetap perlu.
2. Idempotency menjamin satu ID hanya sekali. Dua ID berbeda untuk uang fisik sama tetap dua penerimaan bila tidak melampaui tagihan. Pembayaran bank terverifikasi membutuhkan gateway/backend/webhook yang tepercaya.
3. Kasir harus dapat membaca order dan uang per-order untuk menerima pembayaran/nota. Kasir dapat mengumpulkan informasi itu sendiri. Akses laporan keuangan global/expenses diblokir dan query ledger global kasir dibatasi hari Jakarta saat request; confidentiality seluruh keuangan terhadap kasir tidak dijamin dengan order data model ini. Pisahkan projection dokumen dan backend bila kebijakan meminta kerahasiaan lebih kuat.
4. Client-only tidak membuktikan kebenaran estimasi manual, informasi kondisi, catatan staf atau biaya operasional. Rules membatasi format, angka dan transisi. Owner/admin dipercaya; Firebase Console bisa mengubah/hapus data melewati rules. Audit immutable bagi client aplikasi, bukan immutable terhadap IAM admin atau penghapusan project.
5. Laporan historis piutang/as-of belum ada. Saldo tampil adalah saldo terkini cohort order pada periode, penerimaan/refund menurut tanggal event. Service snapshot immutable, pembatalan order memisahkan nilainya, void merevisi catatan cash receipt di tanggal koreksi tanpa mengubah event lama.
6. Firestore tidak menyediakan text search substring secara native di query ini. Prefix field normalisasi dan phone lock disediakan; search engine fuzzy terpisah perlu biaya/infrastruktur jika dibutuhkan.
7. Tidak ada transaksi offline. Browser dapat kehilangan draft/ID saat tab ditutup; retry selama form terbuka aman. Cek histori saat hasil jaringan tidak diketahui sebelum membuat transaksi baru. Refresh PWA baru menunggu pengguna agar tidak menghapus draft tanpa sengaja.
8. Batas evaluasi rules: maksimal 10 document access per operasi, 20 per transaction/batch, akses cached dapat tidak dihitung. Pembatasan4 item dan penggunaan path ulang penting. Uji ulang kasus4 layanan berbeda+DP ketika memperluas skema; emulator vs produksi berbeda contention/index/throughput, lakukan smoke test project produksi dengan data uji sebelum operasional.

Quota/security monitoring, App Check, backup/export administratif dan SOP rotasi akses perlu disiapkan untuk penggunaan nyata. Tidak mengklaim PCI, audit akuntansi, verifikasi gateway atau proteksi terhadap admin Firebase yang jahat.


## Langganan manual dan link publik
Role pengelola berasal dari platformAdmins Console, terpisah dari role owner usaha. Pending user hanya create/get permohonan sendiri. Approval membutuhkan app+account+member+subscription atomik. Pemilik usaha tidak bisa memperpanjang expiry; status/masa aktif diperiksa server di semua operasi kasir. Pengecualian legacy main tanpa sub eksplisit; semua toko signup wajib punya sub aktif.

InvoiceShares adalah proyeksi yang sengaja dibagikan, bukan dokumen order publik. Publik get-only enabled/unexpired, list denied; token acak32byte. Rules membandingkan proyeksi exact dengan dokumen asli, sehingga field tambahan/nominal palsu ditolak. Metadata IDs/UID pembuat tersedia pada payloadshare; bukan kredensial/profilstaff. Revokasi mencegah request berikutnya, tidak menghapus salinan penerima. Perubahan order tidak memperbarui snapshot otomatis. Linkpublik yang telah terbit tetap berlaku sampai expiry/revoke meski toko suspended; pencabutan administratif tersedia via Console. Referrer no-referrer dan noindex mencegah kebocoran biasa, bukan pengganti token rahasia.

## Undangan kasir

- Undangan, `members/{uid}`, dan `accounts/{uid}` hanya sah bila ditulis dalam satu transaksi oleh akun itu sendiri. Hasilnya selalu `kasir` dengan `active:false`; tidak ada data toko yang terbuka sebelum pemilik mengaktifkan.
- Undangan berlaku paling lama 24 jam menurut server, untuk satu orang, dan tidak bisa dibuka lagi setelah dipakai atau dicabut. Dua klaim bersamaan: satu berhasil.
- Kontak dan status verifikasinya diambil dari token masuk, bukan isian. Email yang didaftarkan dengan kata sandi belum tentu milik orangnya, jadi pemilik harus memastikan langsung.
- Ditolak: akun pengelola, pemilik toko mana pun, kasir yang masih aktif, pemohon usaha yang pending atau approved, anggota lama `main`, dan toko yang ditangguhkan atau habis masa.
- Menonaktifkan berlaku pada permintaan server berikutnya. Data yang sudah tampil di layar kasir tidak bisa ditarik.
- Token hanya ada di alamat saat tautan dibuka. Router memindahkannya ke `sessionStorage` tab itu sebelum skrip masuk Google atau reCAPTCHA dimuat. Halaman memakai `no-referrer`, `noindex`, dan `no-store`. Permintaan pertama tetap tercatat di log hosting. `/join` dan `/lacak` sengaja tidak ditulis di `robots.txt`, karena perayap yang dilarang membuka halaman tidak akan membaca `noindex`.
- Setelah masuk, tujuan selalu salah satu alamat tetap (`homePath`). Tidak ada parameter alamat kembali, jadi tidak ada pengalihan ke situs luar.
- Belum didukung: kembali ke toko lama setelah pindah toko. Mengaktifkan lagi anggota lama memberi akun itu akses data toko lama, tetapi aplikasinya tetap membuka toko yang baru.

## Tautan status pelanggan

- `/lacak/{token}` terbuka bagi siapa pun yang memegang tautannya. Isinya hanya nomor order, nama, telepon, dan outlet toko, tahap, estimasi, serta waktu pembaruan. Sisa tagihan sengaja tidak disimpan dan tidak ditampilkan. Dokumennya juga memuat ID toko dan ID order; keduanya tidak membuka data lain.
- Rules mencocokkan setiap nilai dengan order dan pengaturan toko. Kasir tidak bisa menulis tahap palsu, kolom tambahan, atau token milik toko lain. Token yang sudah dicabut tidak bisa dihidupkan lagi.
- Ubah status, ambil, batal, dan ubah estimasi memperbarui tautan dalam transaksi yang sama. Rules tidak memaksanya. PWA versi lama atau perubahan nama toko bisa membuat isinya tertinggal sampai petugas membuka order itu. Karena itu halaman menulis "Diperbarui pukul ...".
- Tautan berlaku paling lama 90 hari dan tetap bisa dibuka sampai habis masa walau toko ditangguhkan.
- Tautan yang dicabut, habis masa, atau salah memberi kalimat yang sama.

## Mengubah order

Rules hanya menerima event `edit` bila kolom yang berubah adalah dueAt, notes, dan deliveryAddress, `before`/`after` sama persis dengan dokumen order, estimasi baru belum lewat, dan order belum diambil atau batal. Kasir boleh melakukannya; pelakunya tercatat. Kolom lain tetap terkunci.

## Tanda stok dan petugas

`posFollowUps` hanya bisa dibuat bersama order baru; isi petugasnya tidak bisa diubah, dan `stock` hanya bisa berubah dari true ke false. Staf dapat menghapus tanda sebelum stok benar-benar dipotong, karena rules tidak bisa memeriksa semua mutasi stok sekaligus. Pemotongan ganda dicegah ID mutasi tetap `{order}-{barang}-pakai`, bukan oleh tanda ini. PWA versi lama membuat order tanpa tanda, jadi kegagalan stoknya tetap tidak terlihat sampai aplikasinya diperbarui.

## Ekspor pelanggan

Tombol ekspor hanya tampil untuk pemilik. Rules tetap mengizinkan kasir membaca data pelanggan karena dibutuhkan saat membuat order, jadi tombol yang disembunyikan bukan penghalang untuk menyalin data.

## Urutan pasang

Pasang rules dan indeks sebelum hosting. Aplikasi baru menulis `posFollowUps` bersama setiap order dari kasir dan `category` pada pengeluaran; rules lama menolak keduanya. Layar order juga membaca `posTrackLinks` setiap kali status berubah, jadi dengan rules lama ubah status, ambil, batal, dan ubah estimasi ikut gagal. Undangan kasir juga ditolak rules lama.

## Membership, gaji, dan poin

- Rules menolak order membership yang lebih lama atau masanya habis, dan menolak penghapusan membership. Catatan yang terlanjur dihapus versi lama tidak meninggalkan jejak: order lamanya masih bisa diaktifkan selama masa paketnya berjalan.
- Rules menolak mengunci gaji sebelum bulan berakhir menurut jam server.
- Rules memeriksa jumlah poin yang ditarik saat refund, tetapi tidak dapat memaksa penarikan itu ada. PWA versi lama masih bisa mencatat refund tanpa menarik poin.
- PWA versi lama tidak bisa mengakhiri membership (menghapus ditolak) dan tidak bisa mengunci gaji bulan berjalan sampai diperbarui.

Tidak ada resetpassword publik, billing/subscriptiongateway atau verifikasitransferotomatis. Login Google dan SMS OTP ditambahkan; lihat AUTH-METHODS.md. Batasi IAM/platformadmin, evaluasi AppCheck/rateabuse/kuota untuk produksi, dan ikuti prosedur Firebase setup README.


