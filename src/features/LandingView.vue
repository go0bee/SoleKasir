<script setup lang="ts">
import { ArrowRight, ArrowUpRight, ArrowDown, Check, ChevronDown, Footprints, Layers, ReceiptText, ShieldCheck, Users, Wallet } from 'lucide-vue-next'

const questions = [
  { q: 'SoleKasir cocok untuk usaha apa?', a: 'SoleKasir membantu usaha jasa seperti perawatan sepatu, laundry, reparasi, dan usaha dengan penjualan produk tambahan. Kelola layanan, bundling, pelanggan, pembayaran manual, outlet, dan shift dalam satu ruang kerja.' },
  { q: 'Apakah langsung bisa digunakan setelah daftar?', a: 'Setelah membuat akun dan mengisi data usaha, permohonan Anda diperiksa pengelola SoleKasir. Akses toko dibuka setelah konfirmasi langganan dan persetujuan. Biaya serta masa langganan dikonfirmasi dengan pengelola.' },
  { q: 'Bagaimana cara mengirim invoice ke pelanggan?', a: 'Unduh nota sebagai PNG atau PDF untuk dikirim melalui chat, atau cetak melalui dialog printer perangkat. Pengiriman WhatsApp dilakukan secara manual.' },
  { q: 'Bisa dibuka dari HP dan laptop?', a: 'Bisa. Gunakan browser di HP, tablet, atau laptop. Koneksi internet diperlukan untuk menyimpan order, pembayaran, dan perubahan data.' },
  { q: 'Apakah pemilik dan kasir punya akses berbeda?', a: 'Ya. Kasir menangani kegiatan operasional toko, sementara pemilik dapat mengelola layanan, pengaturan toko, dan laporan. Akses mengikuti peran akun masing-masing.' },
]
</script>

<template>
  <div class="landing">
    <a class="landing-skip" href="#landing-main">Langsung ke konten</a>
    <header class="landing-header landing-width">
      <RouterLink to="/" class="landing-brand" aria-label="SoleKasir, halaman utama"><span class="landing-mark"><Footprints :size="25" /></span><span>SoleKasir<small>Jasa, barang, dan usaha.</small></span></RouterLink>
      <nav class="landing-sections" aria-label="Jelajahi SoleKasir"><a href="#fitur">Fitur</a><a href="#cara-mulai">Cara mulai</a><a href="#pertanyaan">Pertanyaan</a></nav>
      <nav class="landing-account" aria-label="Akun"><RouterLink to="/login" class="landing-login">Masuk</RouterLink><RouterLink to="/signup" class="landing-button landing-header-cta">Daftarkan usaha<ArrowUpRight :size="16" /></RouterLink></nav>
    </header>

    <main id="landing-main">
      <section class="landing-hero landing-width" aria-labelledby="landing-title">
        <div class="landing-hero-copy">
          <span class="landing-kicker"><span /> UNTUK USAHA JASA & PRODUK</span>
          <h1 id="landing-title">Kasir usaha jasa<br class="landing-desktop-break" /> yang bikin usaha <em>lebih tertata.</em></h1>
          <p>Layanan, bundling, produk, pembayaran, hingga shift kasir. Urus kebutuhan usaha Anda dalam satu tempat.</p>
          <div class="landing-hero-actions"><RouterLink to="/signup" class="landing-button">Daftarkan usaha<ArrowRight :size="19" /></RouterLink><a href="#fitur" class="landing-feature-link">Lihat fiturnya<ArrowDown :size="17" /></a></div>
          <span class="landing-activation"><ShieldCheck :size="17" /> Akses dibuka setelah konfirmasi langganan.</span>
        </div>

        <div class="landing-preview" aria-label="Ilustrasi order dan invoice dengan data contoh">
          <div class="landing-preview-heading"><span><Footprints :size="19" /> RUANG KERJA TOKO</span><span class="landing-example-label">Data contoh</span></div>
          <div class="landing-order-sheet">
            <div class="landing-order-top"><div><span class="landing-sheet-label">ORDER / SK-001</span><h2>Satu order.<br />Banyak kebutuhan.</h2></div><span class="landing-order-count">02<small>item</small></span></div>
            <div class="landing-shoe-row"><span class="landing-shoe-number">01</span><div><strong>Sneakers putih</strong><small>Deep cleaning</small></div><span class="landing-progress-tag"><span /> Proses</span></div>
            <div class="landing-shoe-row"><span class="landing-shoe-number">02</span><div><strong>Canvas hitam</strong><small>Cleaning + perbaikan</small></div><span class="landing-progress-tag"><span /> Proses</span></div>
            <div class="landing-order-payment"><span><small>Total order</small><strong>Rp100.000</strong></span><span><small>DP diterima</small><strong>Rp40.000</strong></span></div>
            <div class="landing-order-balance"><span>Sisa pembayaran</span><strong>Rp60.000</strong></div>
          </div>
          <div class="landing-invoice-note"><span class="landing-invoice-symbol"><ReceiptText :size="25" /></span><div><strong>Nota siap dibagikan.</strong><span>PNG · PDF · Cetak</span></div><ArrowUpRight :size="24" /></div>
          <div class="landing-preview-footer"><span /> Dari diterima sampai kembali ke pemiliknya.</div>
        </div>
      </section>

      <div class="landing-workflow-strip"><div class="landing-width"><span>TERIMA ORDER</span><ArrowRight :size="16" /><span>PANTAU PROGRES</span><ArrowRight :size="16" /><span>CATAT PEMBAYARAN</span><ArrowRight :size="16" /><span>BAGIKAN INVOICE</span></div></div>

      <section id="fitur" class="landing-features landing-width" aria-labelledby="landing-features-title">
        <div class="landing-section-intro"><span class="landing-kicker">LEBIH RAPI, DARI AWAL SAMPAI SELESAI</span><h2 id="landing-features-title">Kerjaan toko banyak.<br />Pencatatannya bisa simpel.</h2><p>Dari penerimaan barang dan penjualan produk sampai laporan per outlet.</p></div>
        <div class="landing-feature-layout">
          <article class="landing-feature-lead"><span class="landing-feature-icon"><Layers :size="27" /></span><span class="landing-feature-index">01 / ORDER & KATALOG</span><h3>Banyak layanan.<br />Tetap simpel.</h3><p>Pilih beberapa layanan untuk satu barang, gunakan paket bundling, dan tambahkan produk. Cukup catat nama, jumlah, serta catatan jika diperlukan.</p><div class="landing-process-line"><span>Diproses</span><i /><strong>Selesai</strong></div></article>
          <div class="landing-feature-list">
            <article><span class="landing-feature-icon"><Wallet :size="23" /></span><div><span class="landing-feature-index">02 / PEMBAYARAN</span><h3>DP, pelunasan, dan sisa tagihan jelas.</h3><p>Catat pembayaran pada order agar tim toko tahu berapa yang sudah diterima dan berapa yang masih perlu dilunasi.</p></div></article>
            <article><span class="landing-feature-icon"><ReceiptText :size="23" /></span><div><span class="landing-feature-index">03 / NOTA & PRINTER</span><h3>Lebih mudah dikirim lewat chat.</h3><p>Unduh gambar PNG atau simpan PDF. Atur nota 58 mm, 80 mm, atau A4 untuk dicetak melalui printer perangkat.</p></div></article>
            <article><span class="landing-feature-icon"><Users :size="23" /></span><div><span class="landing-feature-index">04 / PELANGGAN & TIM</span><h3>Kenali pelanggan. Atur akses tim.</h3><p>Simpan profil pelanggan, gunakan akses pemilik dan kasir, lalu pantau usaha melalui laporan khusus pemilik.</p></div></article>
          </div>
        </div>
      </section>

      <section id="cara-mulai" class="landing-start" aria-labelledby="landing-start-title"><div class="landing-width">
        <div class="landing-start-heading"><div><span class="landing-kicker">LANGKAH PERTAMA UNTUK TOKO ANDA</span><h2 id="landing-start-title">Mulai dengan kenalan<br />dulu sama usaha Anda.</h2></div><p>Pendaftaran untuk pemilik usaha.<br />Aktivasi dilakukan bersama pengelola SoleKasir.</p></div>
        <ol class="landing-start-steps">
          <li><span>01</span><h3>Daftarkan usaha</h3><p>Buat akun dan isi data pemilik, nama usaha, serta kontak yang bisa dihubungi.</p></li>
          <li><span>02</span><h3>Konfirmasi langganan</h3><p>Pengelola memeriksa permohonan dan mengonfirmasi biaya serta masa langganan Anda.</p></li>
          <li><span>03</span><h3>Ruang kerja dibuka</h3><p>Setelah disetujui, masuk ke toko dan mulai kelola order, layanan, serta pelanggan.</p></li>
        </ol>
        <RouterLink to="/signup" class="landing-button">Mulai pendaftaran<ArrowRight :size="19" /></RouterLink>
      </div></section>

      <section id="pertanyaan" class="landing-faq landing-width" aria-labelledby="landing-faq-title">
        <div><span class="landing-kicker">SEBELUM MULAI</span><h2 id="landing-faq-title">Ada yang<br /> ingin Anda tahu?</h2><p>Beberapa hal tentang SoleKasir dan cara memulai langganan.</p></div>
        <div class="landing-faq-list"><details v-for="question in questions" :key="question.q"><summary>{{ question.q }}<ChevronDown :size="19" /></summary><p>{{ question.a }}</p></details></div>
      </section>

      <section class="landing-final landing-width" aria-labelledby="landing-final-title"><div><span class="landing-kicker">LAYANAN RAPI, USAHA TERTATA.</span><h2 id="landing-final-title">Beri usaha Anda<br />ruang untuk lebih tertata.</h2></div><div><RouterLink to="/signup" class="landing-button">Daftarkan usaha<ArrowRight :size="19" /></RouterLink><p>Sudah punya akun? <RouterLink to="/login">Masuk ke toko<ArrowUpRight :size="14" /></RouterLink></p></div></section>
    </main>

    <footer class="landing-footer landing-width"><RouterLink to="/" class="landing-brand"><Footprints :size="24" /><span>SoleKasir<small>Dibuat untuk langkah yang lebih baik.</small></span></RouterLink><nav aria-label="Navigasi footer"><a href="#fitur">Fitur</a><RouterLink to="/login">Masuk</RouterLink><RouterLink to="/signup">Daftar usaha</RouterLink></nav><span>Untuk usaha jasa Anda.</span></footer>
  </div>
</template>

<style scoped>
.landing { background:#f6f7f4; color:#20382e; font-size:16px; }
.landing-width { width:min(1220px,calc(100% - 112px)); margin-inline:auto; }
.landing a { transition:background .18s,color .18s,transform .18s; }
.landing a:focus-visible,.landing summary:focus-visible { outline:3px solid #7f9d30; outline-offset:5px; }
.landing-skip { position:absolute; top:-100px; left:20px; padding:12px 20px; background:#d6e88b; z-index:20; }
.landing-skip:focus { top:12px; }
.landing-header { min-height:112px; display:flex; align-items:center; justify-content:space-between; gap:24px; }
.landing-brand { display:flex; align-items:center; gap:11px; font-size:25px; font-weight:700; letter-spacing:-.8px; min-height:44px; }
.landing-brand small { display:block; font-size:10px; font-weight:400; letter-spacing:.1px; color:#586d5f; margin-top:1px; }
.landing-mark { display:flex; align-items:center; justify-content:center; width:42px; height:46px; background:#e7ecdd; color:#155b48; border-radius:13px; }
.landing-sections,.landing-account { display:flex; align-items:center; gap:27px; }
.landing-sections a,.landing-login { display:inline-flex; align-items:center; min-height:44px; font-size:13px; font-weight:550; }
.landing-sections a:hover,.landing-login:hover { color:#155b48; text-decoration:underline; text-underline-offset:6px; }
.landing-account { gap:23px; }
.landing-button { display:inline-flex; align-items:center; justify-content:center; gap:22px; padding:16px 23px; min-height:54px; background:#155b48; color:white; border-radius:7px; font-size:14px; font-weight:600; }
.landing-button:hover { background:#104936; transform:translateY(-2px); }
.landing-header-cta { min-height:44px; padding:11px 17px; font-size:12px; gap:13px; }
.landing-hero { display:grid; grid-template-columns:1.08fr 1fr; gap:70px; align-items:center; padding:60px 0 87px; }
.landing-kicker { display:flex; align-items:center; gap:9px; font-size:10px; font-weight:700; line-height:1.6; letter-spacing:1.6px; color:#4d6655; }
.landing-kicker > span { width:7px; height:7px; background:#6d8d41; border-radius:50%; }
.landing h1 { font-size:clamp(42px,4.15vw,64px); font-weight:650; line-height:1.09; letter-spacing:-2.8px; margin:24px 0; }
.landing h1 em { font-style:normal; color:#155b48; text-decoration:underline; text-decoration-color:#d6e88b; text-decoration-thickness:8px; text-underline-offset:7px; }
.landing-hero-copy > p { color:#5d6f62; font-size:16px; line-height:1.85; max-width:440px; margin-top:30px; }
.landing-hero-actions { display:flex; gap:27px; align-items:center; margin-top:31px; flex-wrap:wrap; }
.landing-feature-link { display:inline-flex; align-items:center; gap:13px; min-height:48px; font-size:13px; font-weight:600; }
.landing-feature-link:hover { text-decoration:underline; text-underline-offset:4px; }
.landing-activation { margin-top:23px; display:flex; align-items:center; gap:8px; font-size:11px; color:#5d6f62; }
.landing-preview { background:#155b48; padding:29px 29px 24px; border-radius:15px; position:relative; box-shadow:0 25px 50px -30px #155b4866; transform:rotate(1.2deg); }
.landing-preview-heading { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:21px; color:#e1edce; }
.landing-preview-heading > span:first-child { display:flex; align-items:center; gap:9px; font-size:9px; font-weight:600; letter-spacing:1.2px; }
.landing-example-label { color:#d6e88b; border:1px solid #ffffff42; border-radius:4px; font-size:9px; padding:4px 7px; }
.landing-order-sheet { background:#fcfdf8; padding:25px; border-radius:7px; box-shadow:0 5px 8px #103f341f; }
.landing-order-top { display:flex; justify-content:space-between; gap:12px; margin-bottom:23px; }
.landing-sheet-label { font-size:8px; font-weight:650; letter-spacing:1.3px; color:#647761; }
.landing .landing-order-top h2 { font-size:23px; letter-spacing:-.6px; line-height:1.26; margin-top:9px; }
.landing-order-count { font-size:39px; line-height:1; color:#9bac87; padding-top:22px; font-weight:500; }
.landing-order-count small { display:block; font-size:9px; color:#5d6f62; text-align:center; margin-top:7px; }
.landing-shoe-row { display:flex; align-items:center; gap:11px; padding:16px 0; border-top:1px solid #e3e8df; }
.landing-shoe-number { width:29px; height:33px; display:grid; place-items:center; background:#eef1e7; border-radius:5px; font-size:10px; color:#66745f; }
.landing-shoe-row > div { flex:1; min-width:0; }
.landing-shoe-row strong { display:block; font-size:12px; font-weight:600; }
.landing-shoe-row small { display:block; font-size:9px; color:#6c786a; margin-top:2px; }
.landing-progress-tag { display:inline-flex; align-items:center; gap:5px; padding:5px 7px; border-radius:4px; background:#f8efdc; color:#7b5821; font-size:8px; white-space:nowrap; }
.landing-progress-tag > span { width:4px; height:4px; border-radius:50%; background:#af863e; }
.landing-progress-tag.ready { color:#3c622f; background:#eaf1de; }
.landing-order-payment { display:flex; justify-content:space-between; border-top:1px solid #e3e8df; padding-top:19px; margin-top:3px; }
.landing-order-payment span:last-child { text-align:right; }
.landing-order-payment small { display:block; font-size:9px; color:#667360; margin-bottom:4px; }
.landing-order-payment strong { font-size:15px; font-variant-numeric:tabular-nums; }
.landing-order-balance { background:#eef3e4; display:flex; justify-content:space-between; align-items:center; gap:10px; padding:12px; border-radius:5px; margin-top:17px; font-size:10px; }
.landing-order-balance strong { font-size:14px; }
.landing-invoice-note { position:relative; width:calc(100% - 20px); margin:14px 0 0 30px; display:flex; align-items:center; gap:14px; padding:18px 19px; background:#d6e88b; border:1px solid #c7db79; border-radius:7px; transform:rotate(-3deg); box-shadow:0 9px 20px #0d372822; }
.landing-invoice-symbol { display:grid; place-items:center; width:38px; height:43px; background:#e7f0bd; border-radius:6px; }
.landing-invoice-note > div { flex:1; }
.landing-invoice-note strong { font-size:13px; display:block; }
.landing-invoice-note span:not(.landing-invoice-symbol) { display:block; font-size:10px; margin-top:3px; color:#4d6239; }
.landing-preview-footer { display:flex; align-items:center; gap:7px; font-size:8px; letter-spacing:.15px; color:#cfdec8; margin-top:24px; }
.landing-preview-footer > span { width:4px; height:4px; background:#d6e88b; border-radius:50%; }
.landing-workflow-strip { border-block:1px solid #dde5d8; }
.landing-workflow-strip > div { min-height:70px; display:flex; justify-content:space-between; align-items:center; gap:15px; }
.landing-workflow-strip span { font-size:10px; letter-spacing:1.2px; color:#5d705e; font-weight:600; }
.landing-workflow-strip svg { color:#91a17c; }
.landing-features { padding-block:94px; }
.landing h2 { font-size:clamp(30px,3vw,43px); line-height:1.15; letter-spacing:-1.5px; font-weight:650; }
.landing-section-intro { display:grid; grid-template-columns:1.2fr 1fr; column-gap:80px; align-items:end; }
.landing-section-intro .landing-kicker { grid-column:1/-1; margin-bottom:20px; }
.landing-section-intro > p { color:#617064; line-height:1.8; max-width:390px; font-size:14px; padding-bottom:2px; }
.landing-feature-layout { display:grid; grid-template-columns:1fr 1.08fr; gap:54px; margin-top:45px; }
.landing-feature-lead { padding:34px; background:#e8eddd; border-radius:10px; border:1px solid #e0e7d4; display:flex; flex-direction:column; align-items:flex-start; }
.landing-feature-icon { display:inline-flex; align-items:center; justify-content:center; width:47px; height:47px; border:1px solid #cbd7bd; border-radius:10px; color:#315c3c; flex-shrink:0; }
.landing-feature-index { display:block; font-size:9px; font-weight:650; letter-spacing:1.2px; color:#647859; }
.landing-feature-lead .landing-feature-index { margin-top:31px; }
.landing h3 { font-size:19px; line-height:1.3; letter-spacing:-.5px; font-weight:650; }
.landing .landing-feature-lead h3 { font-size:29px; margin:13px 0; line-height:1.2; letter-spacing:-1px; }
.landing-feature-layout p { font-size:13px; color:#586b56; line-height:1.8; }
.landing-process-line { width:100%; margin-top:auto; padding-top:35px; display:flex; align-items:center; gap:8px; font-size:9px; color:#63725a; }
.landing-process-line i { flex:1; height:1px; background:#a7b899; }
.landing-process-line strong { color:#315c3c; font-size:9px; }
.landing-feature-list article { display:flex; align-items:flex-start; gap:21px; padding:28px 0; border-top:1px solid #dde5d8; }
.landing-feature-list article:first-child { padding-top:0; border-top:0; }
.landing-feature-list article:last-child { padding-bottom:0; }
.landing-feature-list .landing-feature-icon { border-color:#dce5d3; width:41px; height:41px; }
.landing-feature-list h3 { margin:9px 0 9px; }
.landing-start { background:#edf0e7; border-block:1px solid #dce4d3; padding-block:77px; }
.landing-start-heading { display:flex; align-items:flex-end; justify-content:space-between; gap:40px; }
.landing-start h2 { margin-top:18px; }
.landing-start-heading > p { font-size:13px; color:#60705c; line-height:1.8; padding-bottom:3px; }
.landing-start-steps { list-style:none; margin:42px 0 35px; padding:0; display:grid; grid-template-columns:repeat(3,1fr); gap:48px; }
.landing-start-steps li { border-top:1px solid #bfceb4; padding-top:21px; }
.landing-start-steps li > span { display:block; color:#73865f; font-size:12px; margin-bottom:20px; font-variant-numeric:tabular-nums; }
.landing .landing-start-steps h3 { font-size:21px; margin-bottom:12px; }
.landing-start-steps p { font-size:13px; color:#586b56; line-height:1.85; max-width:305px; }
.landing-faq { display:grid; grid-template-columns:1fr 1.5fr; gap:85px; padding-block:91px; }
.landing-faq h2 { margin:20px 0; }
.landing-faq > div:first-child > p { max-width:250px; font-size:13px; color:#637060; line-height:1.8; }
.landing-faq details { border-bottom:1px solid #dce4d4; }
.landing-faq details:first-child { border-top:1px solid #dce4d4; }
.landing-faq summary { list-style:none; display:flex; justify-content:space-between; align-items:center; gap:20px; padding:23px 0; font-size:14px; font-weight:600; cursor:pointer; min-height:60px; }
.landing-faq summary::-webkit-details-marker { display:none; }
.landing-faq summary svg { color:#6b7e60; transition:transform .2s; }
.landing-faq details[open] summary svg { transform:rotate(180deg); }
.landing-faq details p { padding:0 28px 24px 0; font-size:13px; color:#5e6c59; line-height:1.85; }
.landing-final { background:#155b48; border-radius:11px; color:#fcfdf5; padding:46px 47px; display:flex; align-items:center; justify-content:space-between; gap:30px; }
.landing-final .landing-kicker { color:#d6e88b; }
.landing-final h2 { margin-top:16px; font-size:34px; }
.landing-final .landing-button { background:#d6e88b; color:#20382e; width:100%; }
.landing-final .landing-button:hover { background:#e3efb4; }
.landing-final > div:last-child { min-width:231px; }
.landing-final p { font-size:10px; text-align:center; color:#d4e0cf; margin-top:17px; }
.landing-final p a { display:inline-flex; align-items:center; gap:3px; color:#f7fbeb; font-weight:600; min-height:44px; margin-block:-11px; }
.landing-footer { display:flex; align-items:center; justify-content:space-between; gap:25px; padding-block:45px; }
.landing-footer .landing-brand { font-size:20px; gap:10px; }
.landing-footer .landing-brand small { font-size:9px; }
.landing-footer nav { display:flex; gap:26px; }
.landing-footer nav a { display:flex; align-items:center; min-height:44px; font-size:12px; color:#59705b; }
.landing-footer > span { font-size:10px; color:#637460; }
.landing section[id] { scroll-margin-top:24px; }
@media (prefers-reduced-motion:no-preference) { .landing-hero-copy,.landing-preview { animation:landing-enter .65s both; }.landing-preview { animation-delay:.12s; } @keyframes landing-enter { from { opacity:0; translate:0 15px; } to { opacity:1; translate:0 0; } } }
@media (max-width:1100px) { .landing-width { width:calc(100% - 64px); }.landing-sections { gap:18px; }.landing-hero { gap:36px; }.landing h1 { font-size:48px; letter-spacing:-2.2px; }.landing-preview { padding:23px; }.landing-order-sheet { padding:20px; }.landing-feature-layout { gap:35px; }.landing-faq { gap:45px; }.landing-footer > span { display:none; } }
@media (max-width:850px) { .landing-sections { display:none; }.landing-header { min-height:96px; }.landing-hero { grid-template-columns:1fr 1fr; gap:28px; padding:38px 0 61px; }.landing h1 { font-size:39px; letter-spacing:-1.8px; }.landing-desktop-break { display:none; }.landing-hero-copy > p { font-size:14px; }.landing-hero-actions { gap:13px; }.landing-hero-actions .landing-button { padding:14px 16px; gap:14px; font-size:12px; }.landing-feature-link { font-size:12px; }.landing-activation { font-size:10px; align-items:flex-start; }.landing-preview { padding:20px 16px; }.landing-preview-heading > span:first-child { font-size:7px; gap:5px; letter-spacing:.7px; }.landing-order-sheet { padding:17px; }.landing .landing-order-top h2 { font-size:19px; }.landing-order-count { font-size:31px; }.landing-shoe-row { gap:7px; }.landing-shoe-number { width:22px; }.landing-shoe-row strong { font-size:10px; }.landing-progress-tag { font-size:7px; padding:4px; gap:3px; }.landing-invoice-note { padding:12px; gap:8px; margin-left:16px; width:calc(100% - 6px); }.landing-invoice-note strong { font-size:11px; }.landing-invoice-symbol { width:30px; height:36px; }.landing-preview-footer { font-size:7px; }.landing-workflow-strip span { font-size:8px; letter-spacing:.7px; }.landing-workflow-strip > div { gap:10px; }.landing-features { padding-block:65px; }.landing-section-intro { column-gap:34px; }.landing-section-intro > p { font-size:12px; }.landing h2 { font-size:32px; }.landing-feature-layout { gap:28px; }.landing-feature-lead { padding:25px; }.landing .landing-feature-lead h3 { font-size:25px; }.landing-feature-list article { gap:14px; }.landing h3 { font-size:17px; }.landing-feature-layout p { font-size:12px; }.landing-start { padding-block:60px; }.landing-start-steps { gap:25px; }.landing-start-heading { gap:25px; }.landing-start-heading > p { max-width:230px; font-size:12px; }.landing-faq { padding-block:65px; gap:35px; }.landing-faq summary { font-size:13px; }.landing-final { padding:33px; }.landing-final h2 { font-size:28px; }.landing-final > div:last-child { min-width:204px; } }
@media (max-width:650px) { .landing-width { width:calc(100% - 40px); }.landing-header { min-height:86px; gap:10px; }.landing-brand { font-size:23px; gap:8px; }.landing-mark { width:35px; height:40px; border-radius:10px; }.landing-brand small { font-size:8px; }.landing-account { gap:13px; }.landing-account .landing-header-cta { display:none; }.landing-login { border:1px solid #d4dfcc; border-radius:6px; padding:0 15px; font-size:12px; }.landing-hero { grid-template-columns:1fr; padding:32px 0 45px; gap:42px; }.landing h1 { font-size:47px; letter-spacing:-2px; max-width:420px; margin-block:21px; }.landing h1 em { text-decoration-thickness:6px; text-underline-offset:5px; }.landing-kicker { font-size:9px; letter-spacing:1.2px; }.landing-hero-copy > p { font-size:14px; line-height:1.8; margin-top:26px; max-width:410px; }.landing-hero-actions { gap:22px; margin-top:25px; }.landing-hero-actions .landing-button { font-size:13px; padding:14px 18px; min-height:51px; }.landing-activation { font-size:10px; margin-top:18px; }.landing-preview { padding:25px 24px 21px; margin-inline:3px; transform:rotate(.7deg); max-width:430px; }.landing-preview-heading > span:first-child { font-size:8px; letter-spacing:1px; gap:8px; }.landing-order-sheet { padding:23px; }.landing .landing-order-top h2 { font-size:23px; }.landing-order-count { font-size:39px; }.landing-shoe-row { gap:10px; }.landing-shoe-row strong { font-size:12px; }.landing-shoe-number { width:28px; }.landing-progress-tag { font-size:8px; padding:5px 7px; gap:4px; }.landing-invoice-note { padding:16px; margin-left:20px; width:calc(100% - 10px); gap:12px; }.landing-invoice-note strong { font-size:12px; }.landing-invoice-symbol { width:35px; height:39px; }.landing-preview-footer { font-size:8px; margin-top:21px; }.landing-workflow-strip > div { display:grid; grid-template-columns:1fr 20px 1fr; gap:14px; padding-block:20px; }.landing-workflow-strip span { font-size:8px; letter-spacing:.8px; }.landing-workflow-strip svg:nth-of-type(2) { display:none; }.landing-workflow-strip span:nth-of-type(even) { justify-self:end; }.landing-workflow-strip svg { justify-self:center; }.landing-features { padding-block:58px; }.landing-section-intro { display:block; }.landing-section-intro .landing-kicker { margin-bottom:17px; }.landing h2 { font-size:32px; letter-spacing:-1.25px; }.landing-section-intro > p { margin-top:20px; font-size:13px; }.landing-feature-layout { grid-template-columns:1fr; gap:31px; margin-top:29px; }.landing-feature-lead { padding:28px; }.landing-feature-lead .landing-feature-index { margin-top:25px; }.landing .landing-feature-lead h3 { font-size:28px; }.landing-feature-layout p { font-size:13px; }.landing-process-line { padding-top:30px; }.landing-feature-list article { gap:17px; padding:24px 0; }.landing-feature-list article:first-child { padding-top:0; }.landing h3 { font-size:18px; }.landing-start { padding-block:53px; }.landing-start-heading { display:block; }.landing-start-heading > p { margin-top:20px; max-width:100%; font-size:13px; }.landing-start-steps { grid-template-columns:1fr; gap:26px; margin-top:29px; }.landing-start-steps li { position:relative; padding:23px 0 0 48px; }.landing-start-steps li > span { position:absolute; left:0; top:25px; margin:0; }.landing .landing-start-steps h3 { font-size:20px; margin-bottom:9px; }.landing-start-steps p { max-width:none; }.landing-faq { grid-template-columns:1fr; gap:28px; padding-block:54px; }.landing-faq h2 { margin-block:16px; }.landing-faq h2 br { display:none; }.landing-faq > div:first-child > p { max-width:none; }.landing-faq summary { font-size:13px; padding-block:21px; gap:15px; }.landing-final { display:block; padding:30px 25px; }.landing-final h2 { font-size:29px; margin-bottom:27px; }.landing-final > div:last-child { min-width:0; }.landing-final p { font-size:11px; }.landing-footer { flex-wrap:wrap; gap:22px; padding-block:35px; }.landing-footer nav { width:100%; gap:30px; }.landing-footer > span { display:block; }.landing-footer .landing-brand small { font-size:9px; } }
@media (max-width:360px) { .landing-width { width:calc(100% - 32px); }.landing h1 { font-size:41px; letter-spacing:-1.8px; }.landing-preview { padding:20px 15px; margin-inline:2px; }.landing-order-sheet { padding:17px; }.landing .landing-order-top h2 { font-size:20px; }.landing-order-count { font-size:32px; }.landing-shoe-row { gap:7px; }.landing-shoe-row strong { font-size:10px; }.landing-progress-tag { font-size:7px; padding:4px; }.landing-invoice-note { padding:12px; margin-left:12px; width:calc(100% - 2px); gap:8px; }.landing-invoice-note strong { font-size:11px; }.landing-preview-footer { font-size:7px; }.landing-hero-actions { gap:13px; }.landing-hero-actions .landing-button { padding:14px; gap:10px; }.landing-feature-link { font-size:11px; gap:7px; }.landing h2 { font-size:29px; }.landing-workflow-strip span { font-size:7px; }.landing-feature-lead { padding:24px; }.landing-final { padding:27px 22px; }.landing-final h2 { font-size:26px; } }
@media (prefers-reduced-motion:reduce) { .landing a,.landing-faq summary svg { transition:none; }.landing-button:hover { transform:none; } }
</style>

