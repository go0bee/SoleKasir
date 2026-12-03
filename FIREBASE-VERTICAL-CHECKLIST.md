# 🔥 CHECKLIST PRA-DEPLOY FIREBASE KE VERCEL

---

## ✅ 1. KONFIGURASI ENVIRONMENT DI DASHBOARD VERCEL (WAJIB SESUAI)

### Untuk Production Domain:

**Nama variable | Nilai yang diperlukan:**

1. `VITE_FIREBASE_API_KEY` → ambil dari Firebase Console (Project Settings > General > Your apps > Web App config =apiKey, BUKAN secretKey!)
2. `VITE_FIREBASE_AUTH_DOMAIN` → format seperti: your-project-id.firebaseapp.com (REQUIRED - tanpa tanda kutip)  
3. `VITE_FIREBASE_PROJECT_ID` → contoh project-123456789 (REQUIRED)
4. `VITE_FIREBASE_APP_ID` → contoh 1:xxxxxxx-yyyyy-zzzz:p web app (REQUIRED) 
5. **`VITE_USE_EMULATORS=false`** → untuk production deployment WAJIB! Jangan set true di server live atau customer

### Untuk Preview/PR Domains (jika ada preview deplyment):
- Gunakan environment variable yang sama SAMA, at settings terpisah pada Environment Variables dengan Select Target = "Preview" branch lalu tambahkan variabel khusus PR

**Perhatian Penting:**
1. ⚠️ **JANGAN masukkan `FIREBASE_CLIENT_SECRET`**, `privateKey`, atau serviceAccountKey - hanya 4 field publik Web App Firebase di client bundle!
2. ⚠️ **Jangan ada tanda kutip ('') di nilai environment variable!** Copy-paste langsung dari clipboard Firebase Console tanpa tambah manual `'`.

**3. 🔄 Perubahan env di Dashboard Vercel**: 
   - Tidak otomatis untuk deployment yang sudah deploy production sebelumnya (perlu build ulang)
   - Cara update: Push commit kode ke git repository Anda → CI/CD trigger redeploy Production atau manual "Redeploy" button pada deployment live via UI dashboard

---

## ✅ 2. KONFIGURASI FIREBASE AUTH - DOMAIN TERDAFTAR DI CONSOLE (WAJIB TAHU SEBELUM DEPLOY LIVE)

### Langkah WAJIB SETELAH PRODUCTION READY:
   
**Fokus ke Firebase Console:**
1. Buka https://console.firebase.google.com → pilih project Anda 
2. Menu **Authentication** tab di kiri panel sidebar atau Project Settings > General > Authentication settings 

3. Cari section **"Authorized domains"** untuk "Continue with Google" + daftar web apps yang sudah dibuat sebelumnya dari console

4. **Tambahkan production domain aplikasi**, contoh format Vercel:
   - Production app URL: `https://your-app.vercel.app` (tambahkan EXACT seperti tampil di browser Anda saat deploy live!)  
   - Domain preview deployment terstruktur perlu ditambahkan juga, contoh: `preview--repositoryname.vercel.app/*`, etc.  

5. Untuk Google OAuth credentials dan App check secret → setup di **Authentication > Settings** untuk provider email/SMS/Google yang dipilih sesuai kebijakan bisnis/platform!

### Test Setelah Setting:
   - Buka `/login` atau `/signup` baru di tab PRIVAT (private/incognito) browser lokal Anda setelah deploy production
     Jika error "Firebase not initialized" = variable env kurang / salah format nilai di dashboard  
   
   **Cek console DevTools untuk:** pesan merah `Uncaught FirebaseError: Missing application default credentials`, konfigurasi SDK loading gagal → ini biasanya dari cache app lama yang belum refresh

--- 

## ⚠️ 3. KONFIGURASI FIREBASE INDEXES - WAJIB DEPLOY DI FOCUS CONSOLE SEBELUM PRODUCTION!
