<script setup lang="ts">
import { LoaderCircle, AlertCircle, Inbox } from "lucide-vue-next";
defineProps<{
  loading?: boolean;
  error?: string;
  empty?: boolean;
  emptyTitle?: string;
  emptyText?: string;
}>();
defineEmits<{ retry: [] }>();
</script>
<template>
  <div v-if="loading" class="state-block" role="status">
    <LoaderCircle class="spin" :size="28" /><strong>Mengambil catatan toko…</strong
    ><span>Biasanya hanya beberapa detik.</span>
  </div>
  <div v-else-if="error" class="state-block error-state" role="alert">
    <AlertCircle :size="28" /><strong>Catatan belum terambil</strong
    ><span>{{ error }}</span
    ><button class="button secondary" @click="$emit('retry')">Coba lagi</button>
  </div>
  <div v-else-if="empty" class="state-block">
    <span class="empty-icon"><Inbox :size="28" /></span
    ><strong>{{ emptyTitle || "Masih kosong" }}</strong
    ><span>{{ emptyText || "Isinya muncul setelah ada yang dicatat." }}</span
    ><slot name="action" />
  </div>
  <slot v-else />
</template>
