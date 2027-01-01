<script setup lang="ts">
// Muncul di halaman yang fiturnya tidak termasuk paket toko.
import { useSession } from "../stores/session";
import type { PlanFeature } from "../domain/subscriptions";
defineProps<{ feature: PlanFeature }>();
const session = useSession();
</script>
<template>
  <p v-if="!session.hasFeature(feature)" class="notice" role="status">
    Paket {{ session.subscription?.plan?.name }} tidak mencakup fitur ini.
    <slot />{{ " " }}
    <RouterLink v-if="session.owner" to="/plan" class="text-link"
      >Lihat paket</RouterLink
    >
  </p>
</template>
