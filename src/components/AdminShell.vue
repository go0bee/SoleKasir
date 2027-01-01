<script setup lang="ts">
// Kerangka halaman pengelola SoleKasir: berdiri sendiri, atau di dalam ruang kerja toko.
import { computed } from "vue";
import { useRouter } from "vue-router";
import { Footprints, LogOut } from "lucide-vue-next";
import { useSession } from "../stores/session";
import { useTask } from "./state";
import "../commerce-management.css";
import "../backoffice.css";
const session = useSession(),
  router = useRouter(),
  task = useTask();
const standalone = computed(
  () => !session.member || session.accessState !== "active",
);
const pages = [
  { to: "/admin/subscriptions", label: "Permohonan" },
  { to: "/admin/plans", label: "Paket & aturan" },
  { to: "/admin/invoices", label: "Tagihan" },
];
async function logout() {
  await task.run(async () => {
    await session.logout();
    await router.replace("/login");
  });
}
</script>
<template>
  <component
    :is="standalone ? 'main' : 'section'"
    :class="{ 'admin-standalone': standalone }"
  >
    <header v-if="standalone" class="admin-account-header">
      <div class="brand">
        <span class="brand-mark"><Footprints :size="25" /></span
        ><span>SoleKasir<small>Administrasi langganan</small></span>
      </div>
      <button
        class="button secondary"
        :disabled="task.busy.value"
        @click="logout"
      >
        <LogOut :size="17" />Keluar
      </button>
    </header>
    <p v-if="task.error.value" class="form-error" role="alert">
      {{ task.error.value }}
    </p>
    <nav class="cm-tabs bo-admin-nav" aria-label="Halaman pengelola">
      <RouterLink v-for="page in pages" :key="page.to" :to="page.to">{{
        page.label
      }}</RouterLink>
    </nav>
    <slot />
  </component>
</template>
