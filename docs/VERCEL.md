# Firebase dan backend pada Vercel

Di Vercel → Project → Settings → Environment Variables, isi konfigurasi **Web App Firebase yang sama**:

| Nama yang disarankan | Nilai |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | `apiKey` dari Firebase Web App |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` dari Firebase Web App |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` dari Firebase Web App |
| `VITE_FIREBASE_APP_ID` | `appId` dari Firebase Web App |
| `VITE_USE_EMULATORS` | `false` |
| `VITE_API_URL` | Alamat HTTPS backend Solkas-BE, misalnya `https://api.contoh.id` |

`VITE_API_URL` wajib di Vercel karena Vercel hanya menyajikan berkas aplikasi. Tambahkan alamat aplikasi ke `HTTP_ALLOWED_ORIGINS` di backend, dan samakan `FIREBASE_PROJECT_ID` backend dengan `VITE_FIREBASE_PROJECT_ID`.

Pilih scope **Production** untuk domain produksi; pilih **Preview** juga jika memakai deployment preview. Empat variabel konfigurasi web juga menerima nama `FIREBASE_*` tanpa awalan `VITE_`, termasuk `FIREBASE_API_KEY` yang sudah dipakai sebelumnya. Bila keduanya terisi, nilai `VITE_*` diprioritaskan. Jangan memasukkan tanda kutip sebagai bagian nilai di dashboard Vercel.

Konfigurasi ditanam ke aplikasi **saat build**. Mengubah environment di dashboard tidak mengubah deployment yang sudah ada. Push kode perbaikan ke repository yang terhubung, lalu buat deployment Production baru. Jika hanya mengubah environment, lakukan **Redeploy** pada deployment Production. File `vercel.json` menetapkan preset Vite, build command `npm run build`, output directory `dist`, dan SPA rewrite ke `/index.html`.

Rewrite diperlukan agar membuka atau refresh URL seperti `/login`, `/signup`, dan `/admin/subscriptions` langsung dari browser tidak menghasilkan 404 Vercel. File aset yang tersedia tetap dilayani oleh Vercel. Sesudah deployment baru, uji `/login` dan `/signup` di tab privat agar pengujian tidak dipengaruhi versi PWA lama. Jika tab privat bekerja tetapi tab biasa masih menampilkan konfigurasi Firebase belum tersedia, hapus data situs **khusus domain aplikasi ini**, lalu buka ulang; tindakan ini dapat meminta login lagi. Header no-cache pada HTML dan script service worker membantu pemeriksaan versi terbaru, tetapi tidak menghapus cache PWA yang sudah terpasang.

Halaman utama `/` mengenalkan SoleKasir dan terbuka untuk pengunjung maupun pengguna yang sudah masuk. Dashboard operasional berada di `/app`; halaman itu tetap memerlukan akun dan akses usaha aktif. Metadata, `robots.txt`, dan `sitemap.xml` mengenalkan hanya halaman utama kepada mesin pencari, sementara URL akun dan ruang kerja memiliki pembatasan indeks. Ini bukan pengganti pemeriksaan akses di backend dan tidak menjamin kapan halaman muncul di pencarian.

Build berhenti dan menyebut nama variabel yang kurang jika salah satu dari empat konfigurasi web atau `VITE_API_URL` kosong. Nilainya tidak dicetak ke log. Emulator hanya aktif bila `VITE_USE_EMULATORS=true`; deployment Vercel menolak mode emulator karena alamat localhost tidak tersedia di perangkat pelanggan.

Tambahkan hostname aplikasi ke Firebase Authentication → Settings → Authorized domains. Setelah deployment sukses, buka kembali aplikasi dan muat pembaruan jika PWA masih menampilkan versi sebelumnya.

Konfigurasi Web App bersifat publik. Hanya empat field yang diizinkan di atas yang disalin oleh konfigurasi build; jangan simpan private key atau service account dengan awalan `VITE_` karena Vite mengekspos awalan tersebut ke browser.

Referensi: [Vite environment variables](https://vite.dev/guide/env-and-mode.html), [Vercel environment variables](https://vercel.com/docs/environment-variables), [Vercel SPA deep linking](https://vercel.com/docs/frameworks/frontend/vite#using-vite-to-make-spas).
