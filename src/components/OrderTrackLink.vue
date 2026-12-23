<script setup lang="ts">
import { computed, ref } from "vue";
import { Copy, MapPin, MessageCircle } from "lucide-vue-next";
import type { PosOrder } from "../domain/commerce";
import { trackActive } from "../domain/order-tracks";
import type { OrderTrack } from "../domain/order-tracks";
import { orderTracks } from "../data/order-tracks";
import { trackUrl } from "../lib/track-link";
import { dateTime } from "../domain/business";
import { useSession } from "../stores/session";
import { useTask } from "./state";
const props = defineProps<{ order: PosOrder; error: string }>();
const track = defineModel<OrderTrack | null>({ required: true });
defineEmits<{ retry: [] }>();
const session = useSession(),
  task = useTask(),
  confirming = ref<"replace" | "revoke">(),
  copied = ref("");
const active = computed(() => trackActive(track.value)),
  url = computed(() => (track.value ? trackUrl(track.value.token) : ""));
const whatsappUrl = computed(
  () =>
    `https://wa.me/${props.order.customerPhone.replace(/\D/g, "")}?text=${encodeURIComponent(`Status order ${props.order.number}: ${url.value}`)}`,
);
async function run(action: "publish" | "replace" | "revoke") {
  const id = props.order.id;
  copied.value = "";
  const result = await task.run(
    async () => ({
      track:
        action === "revoke"
          ? await orderTracks().revokeTrack(id)
          : await orderTracks().publishTrack(id, action === "replace"),
    }),
    action === "revoke"
      ? "Tautan status dicabut."
      : "Tautan status siap dibagikan.",
  );
  if (result && id === props.order.id) {
    track.value = result.track;
    confirming.value = undefined;
  }
}
async function copy() {
  try {
    await navigator.clipboard.writeText(url.value);
    copied.value = "Tautan status sudah disalin.";
  } catch {
    copied.value = "Pilih dan salin tautan pada kolom di atas.";
  }
}
</script>
<template>
  <section class="invoice-link-box no-print" aria-label="Tautan status pelanggan">
    <h3><MapPin :size="18" /> Tautan status pelanggan</h3>
    <p class="co-note">
      Pelanggan melihat tahap dan estimasi order ini tanpa masuk ke aplikasi.
      Nama pelanggan, barang, dan tagihan tidak ditampilkan.
    </p>
    <p v-if="error" class="notice compact" role="alert">
      {{ error }}
      <button type="button" class="text-link" @click="$emit('retry')">
        Coba lagi
      </button>
    </p>
    <p v-if="task.error.value" class="form-error" role="alert">
      {{ task.error.value }}
    </p>
    <p v-if="task.success.value" class="co-note" role="status">
      {{ task.success.value }}
    </p>
    <template v-if="track && active">
      <label
        >Tautan status<input
          :value="url"
          readonly
          @focus="($event.target as HTMLInputElement).select()"
      /></label>
      <p class="co-note">
        Diperbarui {{ dateTime(track.updatedAt) }}. Berlaku sampai
        {{ dateTime(track.expiresAt) }}.
      </p>
    </template>
    <p v-else-if="track" class="co-note">
      {{ track.enabled ? "Tautan sudah kedaluwarsa." : "Tautan sudah dicabut." }}
    </p>
    <div v-if="!confirming && !error" class="co-actions">
      <button
        v-if="!active"
        type="button"
        class="button secondary"
        :disabled="task.busy.value || !session.online"
        @click="run('publish')"
      >
        {{
          task.busy.value
            ? "Menyimpan…"
            : track
              ? "Buat tautan baru"
              : "Buat tautan status"
        }}
      </button>
      <template v-else>
        <a
          :href="whatsappUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="button secondary"
          ><MessageCircle :size="17" />Kirim status</a
        ><button type="button" class="button secondary" @click="copy">
          <Copy :size="17" />Salin tautan</button
        ><button
          type="button"
          class="button secondary"
          :disabled="task.busy.value || !session.online"
          @click="confirming = 'replace'"
        >
          Ganti tautan</button
        ><button
          type="button"
          class="button secondary"
          :disabled="task.busy.value || !session.online"
          @click="confirming = 'revoke'"
        >
          Cabut
        </button>
      </template>
    </div>
    <div v-if="confirming" class="confirmation">
      <p>
        {{
          confirming === "replace"
            ? "Tautan lama langsung mati dan tidak bisa dihidupkan lagi. Kirim tautan baru kepada pelanggan."
            : "Pelanggan tidak bisa membuka tautan ini lagi. Anda tetap bisa membuat tautan baru."
        }}
      </p>
      <div class="co-actions">
        <button
          type="button"
          class="button secondary"
          :disabled="task.busy.value"
          @click="confirming = undefined"
        >
          Batal</button
        ><button
          type="button"
          class="button"
          :disabled="task.busy.value || !session.online"
          @click="run(confirming)"
        >
          {{ confirming === "replace" ? "Ya, ganti" : "Ya, cabut" }}
        </button>
      </div>
    </div>
    <p v-if="copied" class="co-note" role="status">{{ copied }}</p>
  </section>
</template>
