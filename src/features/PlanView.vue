<script setup lang="ts">
import { computed } from "vue";
import { Check } from "lucide-vue-next";
import { useSession } from "../stores/session";
import "../commerce-management.css";
import "../backoffice.css";
const session = useSession();
const endsAt = computed(() => session.subscription?.expiresAt.toMillis() || 0);
const daysLeft = computed(() =>
  Math.max(0, Math.ceil((endsAt.value - Date.now()) / 86400000)),
);
const day = computed(() =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "long",
  }).format(endsAt.value),
);
const features = [
  "Kasir dan nota digital",
  "Outlet dan drop point",
  "Shift dan uang laci",
  "Katalog, paket, dan promo",
  "Stok bahan dan produk",
  "Karyawan, komisi, dan gaji",
  "Member dan poin pelanggan",
  "Laporan dan ekspor CSV",
];
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Langganan</h1>
        <p>Masa aktif SoleKasir untuk toko ini.</p>
      </div>
    </header>
    <section class="panel cm-panel bo-stack">
      <template v-if="session.subscription">
        <span class="badge" :class="{ green: daysLeft > 7 }">{{
          daysLeft > 7 ? "Aktif" : "Segera habis"
        }}</span>
        <p>
          <strong class="bo-plan-days">{{ daysLeft }}</strong> hari lagi
        </p>
        <p>
          Berlaku sampai {{ day }}. Hubungi pengelola SoleKasir untuk
          memperpanjang; pembayaran langganan belum diproses di aplikasi.
        </p>
      </template>
      <p v-else>
        Toko ini berjalan tanpa batas masa aktif, jadi tidak ada yang perlu
        diperpanjang.
      </p>
    </section>
    <section class="panel cm-panel bo-stack">
      <h2>Yang Anda dapat</h2>
      <ul class="bo-features">
        <li v-for="feature in features" :key="feature">
          <Check :size="17" />{{ feature }}
        </li>
      </ul>
    </section>
  </div>
</template>
