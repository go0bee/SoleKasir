<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { Check, Footprints, MessageCircle, RefreshCw } from "lucide-vue-next";
import { getPublicTrack } from "../data/public-links";
import type { OrderTrack } from "../domain/order-links";
import { ApiError } from "../lib/api";
import { whatsAppUrl } from "../lib/whatsapp";
import { dateTime } from "../domain/business";
const route = useRoute(),
  track = ref<OrderTrack | null>(null),
  state = ref<"loading" | "ready" | "missing" | "failed">("loading"),
  busy = ref(false),
  loadedAt = ref(0);
let generation = 0;
async function load() {
  const mine = ++generation;
  busy.value = true;
  try {
    const result = await getPublicTrack(String(route.params.token));
    if (mine !== generation) return;
    track.value = result;
    state.value = "ready";
    loadedAt.value = Date.now();
  } catch (error) {
    // Isi terakhir tetap ditampilkan; keterangannya mengatakan kapan dimuat.
    if (mine === generation)
      state.value =
        error instanceof ApiError && error.code === "LINK_NOT_FOUND"
          ? "missing"
          : "failed";
  } finally {
    if (mine === generation) busy.value = false;
  }
}
/** Baca ulang saat pelanggan kembali ke halaman, paling sering tiap 15 detik. */
function returned() {
  if (
    document.visibilityState === "visible" &&
    !busy.value &&
    Date.now() - loadedAt.value > 15000
  )
    void load();
}
const steps = [
  { label: "Diterima", hint: "Order dicatat" },
  { label: "Diproses", hint: "Sedang dikerjakan" },
  { label: "Selesai", hint: "Bisa diambil" },
  { label: "Diambil", hint: "Sudah diserahkan" },
];
const reached = computed(() =>
  track.value?.stage === "collected"
    ? 4
    : track.value?.stage === "done"
      ? 3
      : 1,
);
const headline = computed(
  () =>
    ({
      processing: "Sedang dikerjakan",
      done: "Sudah selesai",
      collected: "Sudah diambil",
      cancelled: "Order dibatalkan",
    })[track.value?.stage || "processing"],
);
const time = (value: number) =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
onMounted(() => document.addEventListener("visibilitychange", returned));
onBeforeUnmount(() => {
  generation++;
  document.removeEventListener("visibilitychange", returned);
});
watch(
  () => route.params.token,
  () => {
    track.value = null;
    state.value = "loading";
    void load();
  },
  { immediate: true },
);
</script>
<template>
  <main class="public-invoice-page track-page">
    <header class="public-invoice-brand">
      <span class="brand-mark"><Footprints :size="23" /></span
      ><span
        >{{ track?.storeName || "Status order"
        }}<small>Dibagikan melalui SoleKasir</small></span
      >
    </header>
    <section
      v-if="state === 'loading'"
      class="panel state-block"
      role="status"
    >
      <strong>Memuat status order…</strong>
    </section>
    <section v-else-if="state === 'missing'" class="panel state-block">
      <strong>Status order tidak tersedia</strong
      ><span
        >Link ini sudah tidak berlaku atau tidak lengkap. Hubungi toko untuk
        meminta link baru.</span
      >
    </section>
    <section
      v-else-if="!track"
      class="panel state-block error-state"
      role="alert"
    >
      <strong>Status belum terambil</strong
      ><span>Periksa internet Anda, lalu coba lagi.</span
      ><button class="button secondary" :disabled="busy" @click="load">
        Coba lagi
      </button>
    </section>
    <section v-else class="panel track-card">
      <p class="track-number">{{ track.number }}</p>
      <h1>{{ headline }}</h1>
      <p v-if="track.stage === 'processing'">
        <template v-if="track.dueAt"
          >Estimasi selesai <strong>{{ dateTime(track.dueAt) }}</strong></template
        ><template v-else>Estimasi selesai menyusul dari toko.</template>
      </p>
      <p v-else-if="track.stage === 'done'">
        Barang Anda bisa diambil di {{ track.outletName }}.
      </p>
      <p v-else-if="track.stage === 'cancelled'">
        Hubungi toko bila Anda tidak meminta pembatalan ini.
      </p>
      <p v-else>Terima kasih sudah memakai jasa {{ track.storeName }}.</p>
      <ol
        v-if="track.stage !== 'cancelled'"
        class="ws-steps"
        aria-label="Tahapan order"
      >
        <li
          v-for="(step, index) in steps"
          :key="step.label"
          :class="{ done: index < reached, current: index === reached }"
          :aria-current="index === reached ? 'step' : undefined"
        >
          <span><Check v-if="index < reached" :size="15" /></span>
          <strong>{{ step.label }}</strong
          ><small>{{ step.hint }}</small>
        </li>
      </ol>
      <p v-if="state === 'failed'" class="notice" role="alert">
        Belum bisa memuat ulang. Yang tampil adalah status pukul
        {{ time(loadedAt) }}. Periksa internet Anda.
      </p>
      <div class="track-actions">
        <button class="button secondary" :disabled="busy" @click="load">
          <RefreshCw :size="17" />{{ busy ? "Memuat…" : "Muat ulang" }}</button
        ><a
          v-if="track.storePhone"
          class="button secondary"
          :href="whatsAppUrl(track.storePhone)"
          target="_blank"
          rel="noopener noreferrer"
          ><MessageCircle :size="17" />Hubungi toko</a
        >
      </div>
      <p class="field-help">
        Dimuat pukul {{ time(loadedAt) }} WIB. Jika ragu, hubungi
        {{ track.outletName }}.
      </p>
    </section>
  </main>
</template>
<style scoped>
.track-page {
  max-width: 720px;
}
.track-card {
  display: grid;
  gap: 14px;
  padding: 28px;
}
.track-card h1 {
  margin: 0;
  font-size: 30px;
}
.track-number {
  color: var(--muted-foreground);
  overflow-wrap: anywhere;
}
.track-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
@media (max-width: 640px) {
  .track-card {
    padding: 20px;
  }
}
</style>
