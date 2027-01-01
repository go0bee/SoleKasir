# SoleKasir

Kasir untuk usaha jasa dan produk: katalog layanan, paket, promosi, order, pembayaran manual, shift, stok, karyawan, gaji, dan laporan. Bahasa Indonesia, rupiah bulat, zona waktu Asia/Jakarta. Vue 3 + TypeScript + Vite, Pinia, dan PWA.

- **Akun** (daftar, masuk, Google, nomor telepon) memakai Firebase Auth.
- **Semua data usaha** dibaca dan disimpan lewat API backend Solkas-BE. Aplikasi tidak memakai Firestore.

Panduan: [pemakaian kasir](docs/GENERAL-POS.md), [metode masuk](docs/AUTH-METHODS.md), [Vercel](docs/VERCEL.md).

## Mulai lokal

Prasyarat: Node 22.20+, JDK 21 untuk emulator Auth, dan backend Solkas-BE beserta PostgreSQL.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run emulators
```

Emulator hanya menjalankan Firebase Auth (port 9099, UI di http://127.0.0.1:4000). Isinya hilang saat emulator ditutup.

Jalankan backend menurut README-nya, dengan `FIREBASE_PROJECT_ID=demo-solekasir` dan `FIREBASE_AUTH_EMULATOR_HOST=localhost:9099`. Lalu:

```powershell
npm run dev
```

Buka http://localhost:5173.

Aplikasi memanggil `/api` di alamatnya sendiri, dan Vite meneruskannya ke `http://127.0.0.1:8080`. Bila backend memakai port lain (misalnya karena 8080 sudah dipakai program lain), isi `API_PROXY_TARGET` di `.env.local`.

### Toko pertama

1. Buka `/signup` dan daftarkan usaha. Statusnya menunggu persetujuan.
2. Siapkan akun pengelola: buat akun lain di Firebase Auth, lalu tambahkan UID-nya ke tabel `users` dan `platform_admins` di database backend. Tidak ada endpoint untuk langkah ini.
3. Masuk sebagai pengelola, buka `/admin/subscriptions`, lalu setujui usaha dan tentukan masa aktifnya.
4. Masuk sebagai pemilik. Tambahkan outlet dan katalog, buka shift, lalu buat order.

## Konfigurasi

| Nama | Isi |
| --- | --- |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | Konfigurasi Web App Firebase. Project-nya harus sama dengan `FIREBASE_PROJECT_ID` di backend. |
| `VITE_USE_EMULATORS` | `true` untuk emulator Auth lokal, `false` untuk Firebase sungguhan |
| `VITE_API_URL` | Alamat backend, misalnya `https://api.contoh.id`. Kosong berarti satu alamat dengan aplikasi. |
| `API_PROXY_TARGET` | Tujuan proxy `/api` untuk `npm run dev` dan `npm run preview` |

Pembayaran langganan diatur di backend. Isi `FINTAR_RETURN_URL` di sana dengan alamat aplikasi ditambah `/plan`, misalnya `https://kasir.contoh.id/plan`.

Bila `VITE_API_URL` diisi, tambahkan alamat aplikasi ke `HTTP_ALLOWED_ORIGINS` di backend. Semua nilai `VITE_*` ikut terkirim ke browser, jadi jangan isi dengan kunci rahasia.

## Pengujian dan build

```powershell
npm test
npm run build
npm run preview
```

Tes tidak membutuhkan emulator atau backend. Aturan uang, akses, dan stok diuji di repo backend.

## Struktur

```text
src/
  lib/api.ts       klien HTTP: token, toko aktif, idempotensi, coba ulang, halaman
  lib/firebase.ts  Firebase Auth saja
  data/            panggilan endpoint dan pemetaan jawaban API ke tipe aplikasi
  domain/          tipe dan perhitungan untuk tampilan
  stores/          sesi: akun Firebase, toko, peran, langganan
  components/      komponen bersama
  features/        halaman
tests/
```

- Server menentukan harga, diskon, saldo, stok, komisi, dan hak akses. Perhitungan di aplikasi hanya untuk pratinjau.
- Pencatatan uang dan order membawa `Idempotency-Key`, jadi mengulang setelah koneksi putus tidak mencatat dua kali.
- Service worker hanya menyimpan aset aplikasi, tidak pernah jawaban API. Menyimpan data membutuhkan internet.

## Halaman tanpa login

- `/invoice/:token` menampilkan nota pelanggan dan `/lacak/:token` menampilkan tahap order. Tokennya dibuat dari detail order dan bisa diganti atau dicabut.
- `/join#token` dipakai kasir untuk menerima undangan. Token berada di bagian `#` supaya tidak terkirim ke server web, lalu langsung dipindah dari alamat.

Profil toko (nama, alamat, telepon, jam, ketentuan) disimpan di backend. Template WhatsApp dan pengaturan printer disimpan per perangkat.

## Deployment

`npm run build` menghasilkan `dist/`. Untuk Vercel lihat [docs/VERCEL.md](docs/VERCEL.md). Untuk Firebase Hosting, isi `VITE_API_URL` sebelum build, lalu:

```powershell
npx firebase deploy --only hosting --project PROJECT_ID_ANDA
```

Tambahkan domain aplikasi ke Firebase Console → Authentication → Settings → Authorized domains.
