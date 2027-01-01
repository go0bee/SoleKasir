<script setup lang="ts">
// Pengingat langganan di semua halaman toko.
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useSession } from "../stores/session";
import { daysLeft, longDate } from "../domain/billing";
const session = useSession(),
  route = useRoute();
const text = computed(() => {
  const sub = session.subscription;
  // Halaman Langganan sudah menjelaskan semuanya.
  if (!sub || route.path === "/plan") return "";
  const what = sub.trial ? "Masa coba" : "Langganan";
  if (session.phase === "ended")
    return session.owner
      ? `${what} sudah habis. Data toko masih bisa dilihat, tetapi belum bisa ditambah atau diubah.`
      : `${what} toko sudah habis. Data masih bisa dilihat, tetapi belum bisa ditambah atau diubah. Minta pemilik toko memperpanjang.`;
  if (!session.owner) return "";
  if (session.phase === "grace")
    return `${what} berakhir ${longDate(sub.expiresOn)}. Toko masih bisa dipakai sampai ${longDate(sub.worksUntil)}.`;
  if (session.phase === "ending" && daysLeft(sub) <= 3)
    return `${what} berakhir ${longDate(sub.expiresOn)}.`;
  return "";
});
</script>
<template>
  <p v-if="text" class="notice no-print" role="status">
    {{ text }}
    <RouterLink
      v-if="session.owner"
      to="/plan"
      class="text-link"
      >{{
        session.subscription?.trial ? "Pilih paket" : "Perpanjang"
      }}</RouterLink
    >
  </p>
</template>
