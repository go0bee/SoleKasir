<script setup lang="ts">
import { ArrowRight, Boxes, ChartNoAxesCombined, Check, ChevronDown, Footprints, IdCard, Layers, MessageCircle, Printer, ReceiptText, ShieldCheck, Store, Users, Wallet } from 'lucide-vue-next'
import NotaPreview from '../components/NotaPreview.vue'

const questions = [
  { q: 'SoleKasir cocok untuk usaha apa?', a: 'SoleKasir membantu usaha jasa seperti perawatan sepatu, laundry, reparasi, dan usaha dengan penjualan produk tambahan. Kelola layanan, bundling, pelanggan, pembayaran manual, outlet, dan shift dalam satu ruang kerja.' },
  { q: 'Apakah langsung bisa digunakan setelah daftar?', a: 'Setelah membuat akun dan mengisi data usaha, permohonan Anda diperiksa pengelola SoleKasir. Akses toko dibuka setelah konfirmasi langganan dan persetujuan. Biaya serta masa langganan dikonfirmasi dengan pengelola.' },
  { q: 'Bagaimana cara mengirim invoice ke pelanggan?', a: 'Unduh nota sebagai PNG atau PDF untuk dikirim melalui chat, atau cetak melalui dialog printer perangkat. Pengiriman WhatsApp dilakukan secara manual.' },
  { q: 'Bisa dibuka dari HP dan laptop?', a: 'Bisa. Gunakan browser di HP, tablet, atau laptop. Koneksi internet diperlukan untuk menyimpan order, pembayaran, dan perubahan data.' },
  { q: 'Apakah pemilik dan kasir punya akses berbeda?', a: 'Ya. Kasir menangani kegiatan operasional toko, sementara pemilik dapat mengelola layanan, pengaturan toko, dan laporan. Akses mengikuti peran akun masing-masing.' },
]
const features = [
  { icon: Wallet, title: 'DP, pelunasan, dan sisa tagihan', text: 'Setiap pembayaran tercatat pada ordernya. Tim langsung tahu mana yang sudah lunas dan mana yang belum.' },
  { icon: ReceiptText, title: 'Nota digital', text: 'Simpan nota sebagai PNG atau PDF, lalu kirim ke pelanggan lewat chat.' },
  { icon: Printer, title: 'Cetak 58 mm, 80 mm, atau A4', text: 'Cetak dari dialog printer perangkat, dengan jumlah salinan yang Anda atur.' },
  { icon: Users, title: 'Pelanggan dan riwayatnya', text: 'Kontak, alamat, label khusus, dan semua order pelanggan dalam satu halaman.' },
  { icon: Store, title: 'Beberapa outlet', text: 'Pisahkan order, uang laci, dan laporan untuk setiap lokasi.' },
  { icon: Boxes, title: 'Stok bahan yang berkurang sendiri', text: 'Tentukan takaran tiap layanan. Sabun dan cat terpotong saat order disimpan.' },
  { icon: IdCard, title: 'Tugas, komisi, dan gaji', text: 'Bagikan barang ke teknisi. Komisinya terkumpul sampai slip gaji akhir bulan.' },
  { icon: ChartNoAxesCombined, title: 'Laporan dan ekspor CSV', text: 'Lihat penjualan, uang masuk, dan pengeluaran untuk periode yang Anda pilih.' },
  { icon: ShieldCheck, title: 'Akses pemilik dan kasir', text: 'Kasir mengurus transaksi. Laporan, katalog, dan pengaturan khusus pemilik.' },
]
const steps = [
  { title: 'Daftarkan usaha', text: 'Buat akun, lalu isi data pemilik, nama usaha, dan kontak yang bisa dihubungi.' },
  { title: 'Konfirmasi langganan', text: 'Pengelola memeriksa permohonan dan mengonfirmasi biaya serta masa langganan.' },
  { title: 'Mulai terima order', text: 'Setelah disetujui, isi katalog layanan dan buat nota pertama Anda.' },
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
            <h1 id="landing-title">Kasir untuk usaha cuci sepatu dan jasa perawatan.</h1>
            <p>Catat barang yang masuk, pantau pengerjaannya, dan terima pembayaran sampai lunas. Semuanya di satu nota.</p>
            <div class="landing-actions"><RouterLink to="/signup" class="button">Daftarkan usaha<ArrowRight :size="18" /></RouterLink><a href="#fitur" class="button secondary">Lihat fitur</a></div>
            <p class="landing-activation"><ShieldCheck :size="17" />Akses dibuka setelah langganan dikonfirmasi pengelola.</p>
          </div>
          <div class="landing-nota"><NotaPreview /></div>
        </div>
      </section>

      <section id="fitur" class="landing-section" aria-labelledby="landing-features-title">
        <div class="landing-width">
          <h2 id="landing-features-title">Yang dibutuhkan meja kasir Anda setiap hari.</h2>
          <div class="landing-leads">
            <article>
              <span class="landing-icon"><Layers :size="24" /></span>
              <h3>Satu barang, beberapa layanan</h3>
              <p>Pilih layanan dari katalog, pakai paket, atau tambahkan produk. Harga dihitung per unit dan masih bisa disesuaikan.</p>
              <ul class="landing-chips" aria-label="Contoh layanan">
                <li class="on"><Check :size="15" />Cuci mendalam</li><li class="on"><Check :size="15" />Perbaikan ringan</li><li>Cuci cepat</li><li>Putihkan sol</li>
              </ul>
            </article>
            <article>
              <span class="landing-icon"><MessageCircle :size="24" /></span>
              <h3>Kabari pelanggan lewat WhatsApp</h3>
              <p>Pesan berisi nomor order dan sisa tagihan sudah disiapkan. Anda tinggal memeriksa, lalu mengirimnya sendiri.</p>
              <p class="landing-bubble">Nota <b>SK-001</b><br />Total: Rp 100.000<br />Sisa: Rp 60.000<br />Status: Selesai</p>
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
          <div><h2 id="landing-final-title">Tutup buku nota. Buka toko lebih tenang.</h2><p>Sudah punya akun? <RouterLink to="/login">Masuk ke toko</RouterLink></p></div>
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
