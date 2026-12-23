# Skema Firestore

Operasi kasir berada pada `stores/{storeId}`; toko lama `main`, toko signup `business-{ownerUid}`. Metadata pendaftaran/pengelola dan invoice publik berada di koleksi global. Parent store doc tidak perlu ada. Timestamp memakai Firestore Timestamp; timestamp audit/pembayaran/masuk dari serverTimestamp dan rules request.time. Rupiah integer 0–100.000.000 per subtotal/order dan nilai pembayaran; semua item berjumlah maksimal subtotal tersebut.

| Path | Field utama / penggunaan |
| --- | --- |
| members/{authUid} | role owner/kasir, active bool, name, dan inviteId untuk kasir undangan. Owner dibuat pengelola saat approval; kasir dibuat sendiri lewat undangan dengan active false; owner hanya mengubah active milik kasir. Anggota lama tanpa inviteId tetap sah |
| posStaffInvites/{token64hex} | name,employeeId (boleh kosong),storeName,status open/claimed/approved/rejected/revoked,claimedBy,claimedContact,claimedVerified,claimedAt,createdAt,createdBy,expiresAt ≤24 jam. Tulis owner; satu klaim oleh pemegang tautan yang sudah masuk |
| settings/general | name≤160,address≤500,phone,hours≤160,terms≤3000,receivedTemplate≤2000,readyTemplate≤2000,prefix. Batas yang sama ada di `settingsLimits`. prefix (2–6 huruf besar atau angka) dipakai di nomor order baru |
| services/{id} | name,price,days1–90,description,active. Nonaktif tanpa delete |
| customers/{uuid} | name,nameLower,phone628…,notes,createdAt. Update identitas tanpa mengubah createdAt |
| phones/{normalizedPhone} | customerId. Phone lock dibuat/pindah atomik dengan customer |
| orders/{operationUUID} | number unik, customerId/Name/Phone snapshot; items; itemCount/readyCount/allReady/dueAt; subtotal/discount/total/paid/balance; cancelled/collected/active; notes; createdBy/At,updatedAt; version,lastEventId |
| orders/{orderId}/items/{slot1–4} | Mirror map sepatu pada posisi slot-1 dalam list order; validasi setiap map dan transisi oleh rules sendiri; write atomik bersama parent dan audit |
| orderNumbers/{number} | orderId,createdAt. Reservation immutable untuk keunikan nomor |
| payments/{operationId} | orderId,kind payment/refund/void,amount,method tunai/transfer/qris,tendered,change,reason,refId,createdBy/At,orderVersion. Owner histori; kasir hanya hari ini |
| orders/{orderId}/payments/{operationId} | Mirror identik global ledger, append-only; baca detail kasir per order |
| orders/{orderId}/events/{operationId} | kind create/status/collect/cancel/payment/refund/void,reason,actor,createdAt,beforeVersion,afterVersion,paymentId,itemsBefore,itemsAfter |
| voids/{originalPaymentId} | orderId,reversalId,createdAt. Menolak void berulang |
| expenses/{operationUUID} | description,amount,createdBy/At. Owner append-only |

`items` list 1–4, setiap pasang terpisah: id `{orderId}-{1-based}`,description,color,material,size,condition,accessories,serviceId,serviceName,price,notes,dueAt,status0–5,rack. Snapshot awal immutable; notes/rack/status dapat diperbarui bersama audit. Tidak ada gambar/upload.

Audit create menyimpan itemsBefore=[] dan itemsAfter=list awal. Audit status/collect menyimpan kedua list lengkap sebelum dan sesudah, dibandingkan exact terhadap parent oleh rules; sejarah kondisi/catatan/rak/status dapat direkonstruksi tanpa mengubah event sebelumnya. Audit payment/refund/void/cancel memakai kedua list kosong karena item tidak berubah. Ini menambah penyimpanan audit tetapi tetap dibatasi empat map berukuran kecil; pantau kuota. UI menampilkan hanya diff yang bermakna, detail teknis versi/UID tersedia bagi owner.

Status integer: 0 Diterima, 1 Dicuci, 2 Dikeringkan, 3 Quality Check, 4 Siap Diambil, 5 Sudah Diambil. readyCount menghitung status>=4. allReady = readyCount==itemCount. dueAt = estimasi terawal item belum siap; sentinel 2099-01-01 bila semua siap. Aktif = tidak batal dan tidak diambil. Pembayaran sah bersih paid = penerimaan dikurangi refund dan void; balance = total-paid. Tidak menyimpan satu status order independen dari item. Keunikan nomor/customer memakai reservation yang harus sesuai getAfter dokumen induk.

Index file mencakup kombinasi filter equality status/customer, createdAt descending dan range balance/dueAt; index aggregate dashboard active/dueAt serta kind/createdAt ledger. Items/notes tidak di-index untuk mengurangi index entry. Query SDK page25, recent8, layanan100; laporan pagination rentang tanggal bukan listener seluruh histori. Agregasi server tetap memiliki biaya baca index; pantau quota Spark.

Range tambahan pada list order memakai arah DESCENDING mengikuti orderBy(createdAt,desc) SDK, sedangkan aggregate tanpa orderBy memakai ASCENDING. Index juga mencakup active/itemCount/readyCount, active/balance dan kind/createdAt/amount untuk agregasi. Emulator tidak memverifikasi kebutuhan index produksi; deploy index lalu tunggu siap dan lakukan smoke test Firebase project sebenarnya.


## Order baru
`posOrders/{id}`: `number` berbentuk `{prefix}-{YYMMDD}-{8 huruf pertama id}` untuk id UUID, atau `POS-{id}` dari aplikasi lama. Rules memeriksa bentuk dan kecocokan kode dengan id, bukan awalan atau tanggalnya. Nomor tidak pernah berubah. Kode pendek dicari lewat rentang ID dokumen, jadi tidak perlu indeks.

`posOrders/{id}/events/{eventId}`: kind create/payment/refund/void/status/collect/cancel/edit, reason, paymentId, actor, createdAt, beforeVersion, afterVersion. Khusus kind `edit` ada `before` dan `after`, masing-masing berisi dueAt, notes, deliveryAddress. ID event = `operationId` dari klien, jadi pengiriman ulang tidak tercatat dua kali.

Order pengganti tidak punya field khusus. ID-nya diturunkan dari SHA-256 `ulang:{id order lama}`, jadi membuatnya dua kali menghasilkan dokumen yang sama. Alasan `cancel` memuat kode pengganti dan `notes` order baru memuat nomor lama. Syarat uang nol sebelum batal diperiksa aplikasi dalam transaksi pembatalan, belum oleh rules.

`posFollowUps/{orderId}`: stock (boolean, true = stok belum selesai dipotong), workers[] (ID karyawan per baris, kosong bila belum dipilih), createdAt, createdBy. Dibuat dalam transaksi yang sama dengan order dan dihapus setelah stok dan petugas tercatat. Tidak ada tanda berarti tidak ada yang perlu disusulkan.

`posExpenses/{operationId}`: description, amount, method, outletId, shiftId, createdAt, createdBy, dan category opsional (`bahan`, `gaji`, `sewa`, `utilitas`, `transport`, `perawatan`, `promosi`, `lainnya`; daftar yang sama ada di `expenseCategories`). Hanya owner.

Ringkasan pelanggan dihitung dengan agregat, tidak disimpan. Indeksnya `posOrders(customerId, cancelled, total)` dan `posOrders(customerId, cancelled, collected, balance)`, dibuat lewat `scripts/pos-indexes.mjs`. Emulator tidak memeriksa indeks, jadi pastikan di proyek uji.

## Tambahan pengelolaan toko
Semua di bawah `stores/{storeId}`. Implementasi: `src/data/backoffice.ts`; aturan: fungsi `bo*` di `firestore.rules`.

| Path | Isi / akses |
| --- | --- |
| posEmployees/{id} | name,phone,roles[],outletId,active. Baca staf, tulis owner |
| posSalaries/{employeeId} | base,perItem,percent. Hanya owner |
| posWork/{orderId}-{baris} | snapshot barang + karyawan, done, doneAt. Staf membagikan dan menyelesaikan; final setelah selesai. Owner menghapus yang belum selesai bila order batal |
| posPayroll/{YYYY-MM} | status draft→final→paid, slips[], total. Hanya owner. final ditolak sebelum bulannya berakhir (WIB) |
| posStock/{id} | kind,name,unit,quantity,minimum,active,lastMoveId. ID produk = ID katalog. quantity hanya berubah bersama posStockMoves |
| posStockMoves/{moveId} | delta,after,kind,reason,orderId. Append-only; ID deterministik per order supaya tidak ganda |
| posRecipes/{serviceId} | items[] ≤5 {stockId,quantity} |
| posMemberPlans/{id}, posMemberships/{customerId} | paket dan masa aktif; aktivasi terikat order lunas yang lebih baru dari catatan sekarang. Owner mengakhiri dengan endsAt = waktu server; tidak bisa dihapus |
| settings poin: posSettings/points | active,spend,value |
| posPoints/{customerId}, posPointMoves/{id} | saldo dan mutasi; penukaran atomik dengan pembuatan order. ID mutasi `{order}-dapat/-tukar/-kembali` dan `{refund}-tarik` (kind revoke, paymentId), ditulis bersama refund. earned = didapat dikurangi ditarik |

## Tambahan signup dan invoice
| Path global | Isi / akses |
| --- | --- |
| platformAdmins/{uid} | active boolean; get sendiri; seluruh write Console/IAM |
| applications/{uid} | name,email,phone,businessName,address,status,storeId,reason,createdAt,reviewedAt,reviewedBy; applicant create pending/get sendiri; admin get/list/review |
| accounts/{uid} | storeId; get sendiri/admin; create admin saat approval, atau oleh pemilik akun bersama klaim undangan; pindah toko hanya setelah keanggotaan lama kasir nonaktif |
| invoiceShares/{token64hex} | snapshot,storeId,orderId,enabled,createdAt,updatedAt,expiresAt,createdBy; public get enabled/unexpired; list selalu ditolak |
| orderTracks/{token64hex} | storeId,orderId,enabled,number,storeName,storePhone,outletName,stage processing/done/collected/cancelled,dueAt,createdAt,updatedAt,expiresAt ≤90 hari; tanpa data pelanggan, barang, catatan, atau uang; public get enabled/unexpired; list selalu ditolak |

Tambahan pada toko:
- `subscription/access`: status active/suspended, ownerUid,expiresAt,approvedBy,approvedAt,updatedAt,reason. Baca member/admin; tulis pengelola.
- `posTrackLinks/{orderId}`: token,updatedAt,updatedBy; satu tautan status hidup per order. Staff get dan write; menggantinya wajib mematikan token lama dalam transaksi yang sama.
- `invoiceLinks/{orderId}`: token; staff get dan write terikat share yang sama. Tidak list/delete.
- applications index status ASC + createdAt DESC untuk halaman admin25. snapshot invoice tidak di-index.

Approval atomik: application approved + account pointer + member owner + settings + subscription. Tidak membuat layanan/harga contoh di toko pelanggan.

