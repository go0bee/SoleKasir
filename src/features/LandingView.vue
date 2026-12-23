<script setup lang="ts">
import { ArrowRight, Boxes, Check, ChevronDown, Clock, Footprints, Gift, IdCard, Layers, MessageCircle, Printer, ReceiptText, RefreshCw, ShieldCheck, Store, Users, Wallet } from 'lucide-vue-next'
import NotaPreview from '../components/NotaPreview.vue'

const questions = [
  { q: 'SoleKasir cocok untuk usaha apa?', a: 'Usaha yang menerima barang, mengerjakannya, lalu menyerahkannya kembali: cuci sepatu, laundry, reparasi, dan sejenisnya. Produk tambahan juga bisa dijual di nota yang sama.' },
  { q: 'Apakah langsung bisa digunakan setelah daftar?', a: 'Setelah membuat akun dan mengisi data usaha, permohonan Anda diperiksa pengelola SoleKasir. Akses toko dibuka setelah konfirmasi langganan dan persetujuan. Biaya serta masa langganan dikonfirmasi dengan pengelola.' },
  { q: 'Bagaimana cara mengirim invoice ke pelanggan?', a: 'Unduh nota sebagai PNG atau PDF, atau buat tautan yang berlaku 3 hari. Untuk status pengerjaan ada tautan lain, yang bisa dibuka pelanggan selama 90 hari. Pesan WhatsApp sudah disiapkan, tetapi Anda yang mengirimnya.' },
  { q: 'Bisa dibuka dari HP dan laptop?', a: 'Bisa, lewat browser. Order dan pembayaran hanya tersimpan saat ada internet.' },
  { q: 'Apakah pemilik dan kasir punya akses berbeda?', a: 'Ya. Kasir mengurus transaksi; laporan, katalog, dan pengaturan khusus pemilik. Pemilik mengundang kasir lewat tautan, lalu menyetujuinya sebelum akses terbuka.' },
  { q: 'Apa yang terjadi saat aplikasinya diperbarui?', a: 'Muncul tombol Perbarui dan Anda memilih waktunya. Keranjang disimpan sebagai draf. Jadwal, pengantaran, diskon, dan pembayaran perlu diisi ulang.' },
  { q: 'Bagaimana kalau order terlanjur salah?', a: 'Jadwal, alamat, dan catatan bisa langsung diubah. Kalau barang atau harganya yang salah, pemilik membatalkan order itu dan membuatnya ulang dari isi yang sama. Uang yang sudah masuk dikembalikan dulu di catatan, jadi tidak terhitung dua kali.' },
  { q: 'Apakah SoleKasir memproses pembayaran?', a: 'Tidak. SoleKasir mencatat uang yang Anda terima. Periksa sendiri transfer atau QRIS yang masuk.' },
  { q: 'Bisa pindah dari aplikasi lain?', a: 'Belum ada fitur impor. Layanan dan pelanggan diisi di SoleKasir.' },
  { q: 'Bisakah saya mengambil data saya?', a: 'Bisa. Pemilik dapat mengunduh order, laporan, pengeluaran, dan pelanggan sebagai CSV selama langganan aktif.' },
]
const features = [
  { icon: Layers, title: 'Satu barang, beberapa layanan', text: 'Pilih layanan, paket, atau produk dari katalog. Harganya masih bisa disesuaikan.' },
  { icon: MessageCircle, title: 'Kabari pelanggan lewat WhatsApp', text: 'Pesan sudah disiapkan, lengkap dengan tautan untuk melihat ordernya masih dikerjakan atau sudah selesai. Anda periksa, lalu kirim sendiri.' },
  { icon: Clock, title: 'Shift dan uang laci', text: 'Isi saldo awal, hitung uang saat tutup, dan lihat selisihnya.' },
  { icon: Wallet, title: 'DP, pelunasan, dan sisa tagihan', text: 'Setiap pembayaran tercatat pada ordernya. Koreksi dan refund dicatat terpisah dengan alasan.' },
  { icon: ReceiptText, title: 'Nota digital', text: 'Simpan nota sebagai PNG atau PDF, atau bagikan tautan yang berlaku 3 hari. Nomor ordernya pendek dan mudah dicari.' },
  { icon: Printer, title: 'Cetak 58 mm, 72 mm, 80 mm, atau A4', text: 'Cetak nota, label barang, dan resi antar lewat dialog printer perangkat. Ada uji cetak untuk mencoba printer Anda dulu.' },
  { icon: Users, title: 'Pelanggan dan riwayatnya', text: 'Kontak, alamat, label, riwayat order, dan sisa tagihan setiap pelanggan.' },
  { icon: Store, title: 'Banyak outlet dan drop point', text: 'Pisahkan order, uang laci, dan laporan untuk setiap outlet.' },
  { icon: Boxes, title: 'Stok bahan yang berkurang sendiri', text: 'Tentukan takaran tiap layanan. Sabun dan cat terpotong setelah order disimpan.' },
  { icon: IdCard, title: 'Tugas, komisi, dan gaji', text: 'Bagikan barang ke teknisi. Komisinya terkumpul sampai slip gaji akhir bulan.' },
  { icon: Gift, title: 'Member dan poin', text: 'Jual paket member dengan potongan, atau beri poin yang bisa ditukar.' },
  { icon: ShieldCheck, title: 'Akses pemilik dan kasir', text: 'Undang kasir dari aplikasi dan setujui sebelum aksesnya terbuka. Laporan, katalog, dan pengaturan tetap khusus pemilik.' },
]
const steps = [
  { title: 'Daftarkan usaha', text: 'Buat akun, lalu isi data pemilik, nama usaha, dan kontak yang bisa dihubungi.' },
  { title: 'Konfirmasi langganan', text: 'Pengelola memeriksa permohonan dan mengonfirmasi biaya serta masa langganan.' },
  { title: 'Mulai terima order', text: 'Setelah disetujui, tambah outlet dan layanan, buka shift, lalu buat nota pertama Anda.' },
]
</script>

<template>
  <div class="landing">
    <a class="landing-skip" href="#landing-main">Langsung ke konten</a>
    <header class="landing-header">
      <div class="landing-width">
        <RouterLink to="/" class="brand" aria-label="SoleKasir, halaman utama"><span class="brand-mark"><Footprints :size="22" /></span>SoleKasir</RouterLink>
        <nav class="landing-sections" aria-label="Jelajahi SoleKasir"><a href="#fitur">Fitur</a><a href="#cara-mulai">Cara mulai</a><a href="#pertanyaan">Pertanyaan</a></nav>
        <nav class="landing-account" aria-label="Akun"><RouterLink to="/login" class="landing-login">Masuk</RouterLink><RouterLink to="/signup" class="button">Daftar<span class="landing-wide">&nbsp;usaha</span></RouterLink></nav>
      </div>
    </header>

    <main id="landing-main">
      <section class="landing-hero on-brand" aria-labelledby="landing-title">
        <div class="landing-width">
          <div class="landing-hero-copy">
            <h1 id="landing-title">Kasir yang alurnya tetap pendek.</h1>
            <p>Untuk cuci sepatu, laundry, dan reparasi. Terima barang, kerjakan, terima sisa bayarnya, lalu serahkan.</p>
            <div class="landing-actions"><RouterLink to="/signup" class="button">Daftarkan usaha<ArrowRight :size="18" /></RouterLink><a href="#fitur" class="button secondary">Lihat fitur</a></div>
            <p class="landing-activation"><ShieldCheck :size="17" />Akses dibuka setelah langganan dikonfirmasi pengelola.</p>
          </div>
          <div class="landing-nota"><NotaPreview /></div>
        </div>
      </section>

      <section class="landing-section landing-problem" aria-labelledby="landing-problem-title">
        <div class="landing-width">
          <h2 id="landing-problem-title">Saat toko ramai, tidak ada waktu belajar ulang.</h2>
          <p>Aplikasi kasir sering bertambah menu sampai membuat satu nota butuh banyak langkah. Lalu tampilannya berubah tepat ketika antrean panjang. SoleKasir menjaga satu jalur kerja yang sama, dan pembaruan tidak memotong order yang sedang Anda ketik.</p>
        </div>
      </section>

      <section id="fitur" class="landing-section" aria-labelledby="landing-features-title">
        <div class="landing-width">
          <h2 id="landing-features-title">Satu jalur kerja, dari terima sampai serah.</h2>
          <div class="landing-leads">
            <article>
              <span class="landing-icon"><ReceiptText :size="24" /></span>
              <h3>Nota langsung terbuka</h3>
              <p>Simpan order, dan notanya langsung tampil. Stok dan pembagian tugas dicatat sesudahnya. Kalau ada yang belum tercatat, ordernya ditandai supaya bisa dicoba lagi.</p>
              <ul class="landing-chips" aria-label="Tahap order">
                <li class="on"><Check :size="15" />Diproses</li><li>Selesai</li><li>Diambil</li>
              </ul>
            </article>
            <article>
              <span class="landing-icon"><RefreshCw :size="24" /></span>
              <h3>Pembaruan menunggu Anda</h3>
              <p>Saat versi baru siap, muncul tombol Perbarui. Halaman tidak memuat ulang sendiri. Isi keranjang disimpan dulu sebagai draf, lalu dibuka lagi.</p>
              <p class="landing-bubble"><b>Versi baru sudah siap.</b> Halaman akan dimuat ulang, jadi simpan dulu isian Anda.</p>
            </article>
          </div>
          <ul class="landing-features">
            <li v-for="feature in features" :key="feature.title"><component :is="feature.icon" :size="22" /><h3>{{ feature.title }}</h3><p>{{ feature.text }}</p></li>
          </ul>
        </div>
      </section>

      <section id="cara-mulai" class="landing-section landing-start" aria-labelledby="landing-start-title">
        <div class="landing-width">
          <h2 id="landing-start-title">Tiga langkah sampai nota pertama.</h2>
          <ol><li v-for="(step, index) in steps" :key="step.title"><span>{{ index + 1 }}</span><h3>{{ step.title }}</h3><p>{{ step.text }}</p></li></ol>
        </div>
      </section>

      <section id="pertanyaan" class="landing-section" aria-labelledby="landing-faq-title">
        <div class="landing-width landing-faq">
          <h2 id="landing-faq-title">Pertanyaan yang sering muncul</h2>
          <div><details v-for="question in questions" :key="question.q"><summary>{{ question.q }}<ChevronDown :size="19" /></summary><p>{{ question.a }}</p></details></div>
        </div>
      </section>

      <section class="landing-width" aria-labelledby="landing-final-title">
        <div class="landing-final on-brand">
          <div><h2 id="landing-final-title">Mulai dari satu nota.</h2><p>Sudah punya akun? <RouterLink to="/login">Masuk ke toko</RouterLink></p></div>
          <RouterLink to="/signup" class="button">Daftarkan usaha<ArrowRight :size="18" /></RouterLink>
        </div>
      </section>
    </main>

    <footer class="landing-footer landing-width"><RouterLink to="/" class="brand"><span class="brand-mark"><Footprints :size="22" /></span>SoleKasir</RouterLink><nav aria-label="Navigasi footer"><a href="#fitur">Fitur</a><RouterLink to="/login">Masuk</RouterLink><RouterLink to="/signup">Daftar usaha</RouterLink></nav></footer>
  </div>
</template>

<style scoped>
.landing { background: var(--card); font-size: 16px; }
.landing-width { width: min(1160px, calc(100% - 48px)); margin-inline: auto; }
.landing p { color: var(--muted-foreground); line-height: 1.7; text-wrap: pretty; }
.landing h2 { font-size: clamp(26px, 3vw, 36px); line-height: 1.15; letter-spacing: -0.03em; font-weight: 600; max-width: 18em; text-wrap: balance; }
.landing h3 { font-size: 16px; letter-spacing: -0.01em; font-weight: 600; }
.landing .button { min-height: 44px; padding-inline: 20px; }
.landing section[id] { scroll-margin-top: 72px; }
.landing-skip { position: absolute; top: -100px; left: 20px; z-index: 20; padding: 12px 20px; background: var(--card); border: 1px solid var(--border); }
.landing-skip:focus { top: 12px; }

.landing-header { position: sticky; top: 0; z-index: 10; background: var(--card); border-bottom: 1px solid var(--border); }
.landing-header > div { display: flex; align-items: center; justify-content: space-between; gap: 20px; min-height: 64px; }
.landing-sections, .landing-account { display: flex; align-items: center; gap: 28px; font-size: 14px; font-weight: 500; }
.landing-sections a, .landing-login { display: inline-flex; align-items: center; justify-content: center; }
.landing-sections a { color: var(--muted-foreground); }
.landing-sections a:hover, .landing-login:hover { color: var(--foreground); }
.landing-account { gap: 18px; }
.landing-account .button { min-height: 40px; padding-inline: 16px; gap: 0; }

.landing-hero { background: var(--background); border-bottom: 1px solid var(--border); overflow: hidden; }
.landing-hero > div { display: grid; grid-template-columns: 1.2fr 0.9fr; gap: 72px; align-items: center; padding-block: 76px 84px; }
.landing-hero h1 { font-size: clamp(36px, 4.6vw, 54px); line-height: 1.08; letter-spacing: -0.045em; font-weight: 500; }
.landing-hero-copy > p { max-width: 32em; margin-top: 22px; font-size: 18px; }
.landing-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
.landing-hero-copy > .landing-activation { display: flex; align-items: center; gap: 8px; margin-top: 20px; font-size: 14px; }
.landing-nota { filter: drop-shadow(0 0 1px #00000059) drop-shadow(0 12px 20px #00000014); }

.landing-section { padding-block: 92px; }
.landing-problem { padding-bottom: 0; }
.landing-problem p { max-width: 42em; margin-top: 18px; font-size: 17px; }
.landing-leads { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 40px; }
.landing-leads article { padding: 28px; border: 1px solid var(--border); border-radius: var(--radius-xl); background: var(--card); box-shadow: var(--shadow); }
.landing-leads h3 { margin: 22px 0 8px; font-size: 20px; letter-spacing: -0.02em; }
.landing-icon { display: grid; place-items: center; width: 40px; height: 40px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--card); color: var(--foreground); }
.landing-chips { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; margin: 26px 0 0; padding: 0; font-size: 14px; font-weight: 500; }
.landing-chips li { display: flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: var(--radius-sm); background: var(--card); border: 1px solid var(--line); color: var(--muted-foreground); }
.landing-chips .on { background: var(--primary); border-color: var(--primary); color: var(--primary-foreground); }
.landing .landing-bubble { width: fit-content; margin-top: 24px; padding: 12px 14px; border-radius: var(--radius); background: var(--muted); color: var(--foreground); font-size: 14px; }
.landing-features { list-style: none; margin: 56px 0 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 40px 36px; }
.landing-features svg { color: var(--primary); }
.landing-features h3 { margin: 12px 0 6px; }
.landing-features p, .landing-start p { font-size: 15px; }

.landing-start { background: var(--sidebar); border-block: 1px solid var(--border); }
.landing-start ol { list-style: none; margin: 44px 0 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 36px; }
.landing-start li { position: relative; }
.landing-start li:not(:last-child)::after { content: ""; position: absolute; top: 19px; left: 54px; right: -22px; height: 2px; background: var(--line); }
.landing-start li > span { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: var(--primary); color: var(--primary-foreground); font-weight: 600; }
.landing-start h3 { margin: 20px 0 6px; }

.landing-faq { display: grid; grid-template-columns: 1fr 1.6fr; gap: 64px; }
.landing-faq details { border-bottom: 1px solid var(--border); }
.landing-faq summary { display: flex; align-items: center; justify-content: space-between; gap: 20px; min-height: 64px; padding-block: 16px; font-weight: 500; cursor: pointer; list-style: none; }
.landing-faq summary::-webkit-details-marker { display: none; }
.landing-faq summary:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; border-radius: var(--radius-sm); }
.landing-faq summary svg { color: var(--muted-foreground); transition: rotate 0.2s; }
.landing-faq [open] summary svg { rotate: 180deg; }
.landing-faq details p { padding: 0 36px 22px 0; font-size: 15px; }

.landing-final { display: flex; align-items: center; justify-content: space-between; gap: 32px; padding: 44px; border: 1px solid var(--border); border-radius: var(--radius-xl); background: var(--background); }
.landing-final p { margin-top: 10px; }
.landing-final a:not(.button) { color: var(--foreground); font-weight: 500; text-decoration: underline; text-underline-offset: 4px; display: inline-block; padding-block: 12px; margin-block: -12px; }
.landing-final .button { flex-shrink: 0; }
.landing-footer { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding-block: 40px; }
.landing-footer nav { display: flex; gap: 24px; font-size: 14px; color: var(--muted-foreground); }
.landing-footer nav a { display: inline-flex; align-items: center; }

@media (max-width: 900px) {
  .landing-sections { display: none; }
  .landing-hero > div { grid-template-columns: 1fr; gap: 48px; padding-block: 48px 60px; }
  .landing-nota { width: min(100%, 420px); margin-inline: auto; }
  .landing-section { padding-block: 64px; }
  .landing-leads, .landing-faq { grid-template-columns: 1fr; }
  .landing-faq { gap: 24px; }
  .landing-features { grid-template-columns: 1fr 1fr; gap: 32px 24px; }
}
@media (max-width: 640px) {
  .landing-width { width: calc(100% - 36px); }
  .landing-wide { display: none; }
  .landing-hero-copy > p { font-size: 16px; }
  .landing-actions .button { flex: 1 1 100%; }
  .landing-leads article { padding: 24px; }
  .landing-features, .landing-start ol { grid-template-columns: 1fr; }
  .landing-start ol { gap: 24px; margin-top: 32px; }
  .landing-start li { padding-left: 58px; }
  .landing-start li > span { position: absolute; left: 0; top: 0; }
  .landing-start li:not(:last-child)::after { top: 46px; bottom: -18px; left: 19px; right: auto; width: 2px; height: auto; }
  .landing-start h3 { margin-top: 6px; }
  .landing-final { flex-direction: column; align-items: stretch; padding: 30px 24px; }
  .landing-footer { flex-direction: column; align-items: flex-start; gap: 12px; }
}
</style>
