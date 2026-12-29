<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import {
  ChartNoAxesCombined,
  Layers,
  SlidersHorizontal,
  ChevronRight,
  LogOut,
  Share,
  PlusSquare,
  Smartphone,
  ShieldCheck,
  Store,
  Printer,
  MapPin,
  Wallet,
  Users,
  Banknote,
  Boxes,
  CalendarCheck,
  Gift,
  Hammer,
  IdCard,
  Receipt,
} from "lucide-vue-next";
import { useSession } from "../stores/session";
import { useSettings, useTask } from "../components/state";
import { emulator } from "../lib/firebase";
import AuthMethods from "../components/AuthMethods.vue";
const session = useSession(),
  settings = useSettings(),
  router = useRouter(),
  confirm = ref(false),
  task = useTask();
async function logout() {
  await task.run(async () => {
    await session.logout();
    await router.replace("/login");
  });
}
</script>
<template>
  <section class="page-heading">
    <div>
      <h1>Lainnya</h1>
      <p>Kelola toko dan ruang kerja Anda.</p>
    </div>
  </section>
  <div class="more-layout">
    <div>
      <section class="panel store-profile">
        <span class="brand-mark"><Store :size="25" /></span>
        <div>
          <h2>{{ settings.name }}</h2>
          <p>{{ settings.address || "Alamat toko belum diatur." }}</p>
          <small>{{ settings.hours }}</small>
        </div>
        <span class="badge green">{{
          emulator ? "Emulator" : "Usaha aktif"
        }}</span>
      </section>
      <section v-if="session.owner" class="panel more-links">
        <RouterLink to="/reports"
          ><span class="menu-icon"><ChartNoAxesCombined :size="22" /></span
          ><span
            ><strong>Laporan toko</strong
            ><small>Arus uang, order, dan pengeluaran</small></span
          ><ChevronRight :size="20" /></RouterLink
        ><RouterLink to="/catalog"
          ><span class="menu-icon"><Layers :size="22" /></span
          ><span
            ><strong>Katalog & promosi</strong
            ><small>Layanan, bundling, produk, dan diskon</small></span
          ><ChevronRight :size="20" /></RouterLink
        ><RouterLink to="/locations"><span class="menu-icon"><MapPin :size="22" /></span><span><strong>Outlet & drop point</strong><small>Lokasi penerimaan dan pengerjaan</small></span><ChevronRight :size="20" /></RouterLink>
        <RouterLink to="/expenses"
          ><span class="menu-icon"><Receipt :size="22" /></span
          ><span
            ><strong>Pengeluaran</strong
            ><small>Catat dan telusuri uang keluar</small></span
          ><ChevronRight :size="20"
        /></RouterLink>
        <RouterLink to="/membership"
          ><span class="menu-icon"><Gift :size="22" /></span
          ><span
            ><strong>Member & poin</strong
            ><small>Paket member dan poin pelanggan</small></span
          ><ChevronRight :size="20"
        /></RouterLink>
        <RouterLink to="/stock"
          ><span class="menu-icon"><Boxes :size="22" /></span
          ><span
            ><strong>Stok</strong
            ><small>Bahan, produk, dan takaran layanan</small></span
          ><ChevronRight :size="20"
        /></RouterLink>
        <RouterLink to="/staff"
          ><span class="menu-icon"><IdCard :size="22" /></span
          ><span
            ><strong>Karyawan</strong
            ><small>Akses masuk kasir, penempatan, dan gaji</small></span
          ><ChevronRight :size="20"
        /></RouterLink>
        <RouterLink to="/payroll"
          ><span class="menu-icon"><Banknote :size="22" /></span
          ><span
            ><strong>Gaji</strong
            ><small>Hitung, kunci, dan cetak slip</small></span
          ><ChevronRight :size="20"
        /></RouterLink>
        <RouterLink to="/settings"
          ><span class="menu-icon"><SlidersHorizontal :size="22" /></span
          ><span
            ><strong>Pengaturan toko</strong
            ><small>Identitas, ketentuan, dan template pesan</small></span
          ><ChevronRight :size="20"
        /></RouterLink>
        <RouterLink to="/plan"
          ><span class="menu-icon"><CalendarCheck :size="22" /></span
          ><span
            ><strong>Langganan</strong
            ><small>Masa aktif SoleKasir</small></span
          ><ChevronRight :size="20"
        /></RouterLink>
      </section>
      <section class="panel more-links">
        <RouterLink to="/tasks"
          ><span class="menu-icon"><Hammer :size="22" /></span
          ><span
            ><strong>Pekerjaan</strong
            ><small>Barang yang sedang dikerjakan tim</small></span
          ><ChevronRight :size="20"
        /></RouterLink>
        <RouterLink to="/shifts"><span class="menu-icon"><Wallet :size="22" /></span><span><strong>Shift kasir</strong><small>Buka kasir, uang laci, dan tutup shift</small></span><ChevronRight :size="20" /></RouterLink>
        <RouterLink to="/customers"><span class="menu-icon"><Users :size="22" /></span><span><strong>Pelanggan</strong><small>Kontak, alamat, label, dan riwayat</small></span><ChevronRight :size="20" /></RouterLink>
        <RouterLink to="/printer"><span class="menu-icon"><Printer :size="22" /></span><span><strong>Printer & nota</strong><small>Ukuran kertas dan pengaturan cetak</small></span><ChevronRight :size="20" /></RouterLink>
      </section>
      <section class="panel form-panel">
        <div class="step-heading">
          <ShieldCheck :size="24" />
          <div>
            <h2>Akun Anda</h2>
            <p>
              {{ session.member?.name }} ·
              {{ session.owner ? "Pemilik toko" : "Kasir" }}
            </p>
          </div>
        </div>
        <p>{{ session.user?.email || session.user?.phoneNumber }}</p>
        <p class="field-help">
          Akun pemilik usaha memerlukan persetujuan pengelola SoleKasir. Akses
          kasir dibuka pemilik toko lewat menu Karyawan.
        </p>
        <p v-if="session.subscription?.expiresAt" class="notice compact">
          Langganan aktif hingga
          {{
            new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              dateStyle: "long",
            }).format(session.subscription.expiresAt.toMillis())
          }}. Hubungi pengelola SoleKasir untuk perpanjangan.
        </p>
        <RouterLink
          v-if="session.platformAdmin"
          to="/admin/subscriptions"
          class="text-link"
          ><ShieldCheck :size="18" />Persetujuan langganan</RouterLink
        >
        <p v-if="task.error.value" class="form-error">{{ task.error.value }}</p>
        <div v-if="confirm" class="confirmation">
          <strong>Keluar dari ruang kerja?</strong>
          <p>Pastikan seluruh perubahan telah tersimpan sebelum keluar.</p>
          <div class="form-actions">
            <button
              class="button secondary"
              :disabled="task.busy.value"
              @click="confirm = false"
            >
              Batal</button
            ><button
              class="button danger"
              :disabled="task.busy.value"
              @click="logout"
            >
              {{ task.busy.value ? "Keluar…" : "Ya, keluar" }}
            </button>
          </div>
        </div>
        <button
          v-else
          class="button secondary danger-text"
          @click="confirm = true"
        >
          <LogOut :size="18" />Keluar dari akun
        </button>
      </section>
      <section class="panel form-panel account-methods-panel">
        <div class="step-heading">
          <ShieldCheck :size="24" />
          <div>
            <h2>Metode masuk</h2>
            <p>Gunakan beberapa cara untuk masuk ke akun yang sama.</p>
          </div>
        </div>
        <ul class="account-provider-list">
          <li
            v-if="
              session.user?.providerData.some(
                (provider) => provider.providerId === 'password',
              )
            "
          >
            <span
              >Email dan kata sandi<small>{{
                session.user?.email
              }}</small></span
            ><span class="badge green">Terhubung</span>
          </li>
          <li
            v-if="
              session.user?.providerData.some(
                (provider) => provider.providerId === 'google.com',
              )
            "
          >
            <span
              >Google<small>{{
                session.user?.providerData.find(
                  (provider) => provider.providerId === "google.com",
                )?.email
              }}</small></span
            ><span class="badge green">Terhubung</span>
          </li>
          <li
            v-if="
              session.user?.providerData.some(
                (provider) => provider.providerId === 'phone',
              )
            "
          >
            <span
              >Nomor telepon<small>{{ session.user?.phoneNumber }}</small></span
            ><span class="badge green">Terhubung</span>
          </li>
        </ul>
        <AuthMethods mode="link" />
      </section>
    </div>
    <section class="panel form-panel install-panel">
      <span class="install-icon"><Smartphone :size="34" /></span
      >
      <h2>Pasang di Home Screen iPhone</h2>
      <p>Buka SoleKasir melalui Safari, lalu ikuti langkah berikut.</p>
      <ol class="install-steps">
        <li>
          <span>1</span>
          <div>
            Ketuk tombol <strong>Bagikan</strong> <Share :size="16" /> di
            Safari.
          </div>
        </li>
        <li>
          <span>2</span>
          <div>
            Pilih <strong>Tambah ke Layar Utama</strong>
            <PlusSquare :size="16" />.
          </div>
        </li>
        <li>
          <span>3</span>
          <div>
            Ketuk <strong>Tambah</strong>. Buka aplikasi melalui ikon SoleKasir.
          </div>
        </li>
      </ol>
      <p class="notice compact">
        Android: buka menu browser lalu pilih Instal aplikasi atau Tambahkan ke
        layar utama. Transaksi tetap memerlukan koneksi internet.
      </p>
    </section>
  </div>
</template>
