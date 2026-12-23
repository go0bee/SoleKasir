<script setup lang="ts">
import { computed } from "vue";
import { RefreshCw } from "lucide-vue-next";
import { appUpdate } from "../lib/app-update";
const { state, cart, press, dismiss } = appUpdate;
const confirming = computed(() => state.confirming && !!cart.value?.lines);
</script>
<template>
  <div v-if="state.available" class="update-notice no-print">
    <RefreshCw :size="18" aria-hidden="true" />
    <div role="status">
      <p v-if="confirming">
        <strong>Keranjang berisi {{ cart?.lines }} barang.</strong> Barang,
        catatan, dan pelanggan disimpan sebagai draf lalu dibuka lagi. Jadwal,
        pengantaran, diskon, dan pembayaran perlu diisi ulang.
        <template v-if="state.replaces">
          Draf lama di perangkat ini akan diganti.
        </template>
      </p>
      <p v-else>
        <strong>Versi baru sudah siap.</strong> Halaman akan dimuat ulang, jadi
        simpan dulu isian Anda.
      </p>
      <p v-if="state.error" class="update-error">{{ state.error }}</p>
    </div>
    <div class="update-actions">
      <button
        type="button"
        class="button secondary"
        :disabled="state.applying"
        @click="dismiss"
      >
        Nanti
      </button>
      <!-- Ketukan ganda tidak dihitung sebagai persetujuan kedua. -->
      <button
        type="button"
        class="button"
        :disabled="state.applying"
        @click="$event.detail < 2 && press()"
      >
        {{
          state.applying
            ? "Memperbarui…"
            : confirming
              ? "Simpan draf dan perbarui"
              : "Perbarui"
        }}
      </button>
    </div>
  </div>
</template>
