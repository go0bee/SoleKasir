<script setup lang="ts">
// Satu link pelanggan di detail order: nota atau status.
import { computed, ref } from "vue";
import { Copy, Link, MapPin, MessageCircle } from "lucide-vue-next";
import type { PosOrder } from "../domain/commerce";
import { linkActive, linkUrl } from "../domain/order-links";
import type { OrderLink } from "../domain/order-links";
import { revokeOrderLink, shareOrderLink } from "../data/commerce";
import { dateTime } from "../domain/business";
import { whatsAppUrl } from "../lib/whatsapp";
import { useSession } from "../stores/session";
import { useTask } from "./state";
const props = defineProps<{ order: PosOrder; kind: OrderLink["kind"] }>();
const link = defineModel<OrderLink | undefined>({ required: true });
const emit = defineEmits<{ changed: [] }>();
const session = useSession(),
  task = useTask(),
  confirming = ref<"share" | "replace" | "revoke">(),
  copied = ref("");
const text = computed(() =>
  props.kind === "receipt"
    ? {
        title: "Link nota pelanggan",
        name: "nota",
        intro:
          "Pelanggan membuka notanya tanpa masuk ke aplikasi. Isinya selalu mengikuti tagihan terbaru, dan link berlaku 3 hari sejak terakhir dibagikan.",
        share:
          "Siapa pun yang memegang link dapat melihat nama pelanggan, rincian barang, dan tagihan. Nomor telepon, alamat, dan catatan tidak ditampilkan.",
        message: "Nota",
      }
    : {
        title: "Link status pelanggan",
        name: "status",
        intro:
          "Pelanggan melihat tahap dan estimasi order ini tanpa masuk ke aplikasi. Nama pelanggan, barang, dan tagihan tidak ditampilkan.",
        share: "",
        message: "Status order",
      },
);
const active = computed(() => linkActive(link.value)),
  url = computed(() => (link.value ? linkUrl(link.value) : ""));
const whatsapp = computed(() =>
  whatsAppUrl(
    props.order.customerPhone,
    `${text.value.message} ${props.order.number}: ${url.value}`,
  ),
);
async function run(action: "share" | "replace" | "revoke") {
  copied.value = "";
  const ok = await task.run(
    async () => {
      if (action !== "share") {
        await revokeOrderLink(props.order.id, props.kind);
        link.value = undefined;
      }
      if (action !== "revoke")
        link.value = await shareOrderLink(props.order.id, props.kind);
      return true;
    },
    action === "revoke"
      ? `Link ${text.value.name} dicabut.`
      : `Link ${text.value.name} siap dibagikan.`,
  );
  if (!ok) return;
  confirming.value = undefined;
  emit("changed");
}
async function copy() {
  try {
    await navigator.clipboard.writeText(url.value);
    copied.value = "Link sudah disalin.";
  } catch {
    copied.value = "Pilih dan salin link pada kolom di atas.";
  }
}
</script>
<template>
  <section class="invoice-link-box no-print" :aria-label="text.title">
    <h3>
      <component :is="kind === 'receipt' ? Link : MapPin" :size="18" />
      {{ text.title }}
    </h3>
    <p class="co-note">{{ text.intro }}</p>
    <p v-if="task.error.value" class="form-error" role="alert">
      {{ task.error.value }}
    </p>
    <p v-if="task.success.value" class="co-note" role="status">
      {{ task.success.value }}
    </p>
    <template v-if="link && active">
      <label
        >{{ text.title
        }}<input
          :value="url"
          readonly
          @focus="($event.target as HTMLInputElement).select()"
      /></label>
      <p class="co-note">Berlaku sampai {{ dateTime(link.expiresAt) }}.</p>
    </template>
    <div v-if="!confirming" class="co-actions">
      <button
        v-if="!active"
        type="button"
        class="button secondary"
        :disabled="task.busy.value || !session.online"
        @click="text.share ? (confirming = 'share') : run('share')"
      >
        {{ task.busy.value ? "Menyimpan…" : `Buat link ${text.name}` }}
      </button>
      <template v-else>
        <a
          :href="whatsapp"
          target="_blank"
          rel="noopener noreferrer"
          class="button secondary"
          ><MessageCircle :size="17" />Kirim {{ text.name }}</a
        ><button type="button" class="button secondary" @click="copy">
          <Copy :size="17" />Salin link</button
        ><button
          v-if="kind === 'receipt'"
          type="button"
          class="button secondary"
          :disabled="task.busy.value || !session.online"
          @click="run('share')"
        >
          Perpanjang 3 hari</button
        ><button
          type="button"
          class="button secondary"
          :disabled="task.busy.value || !session.online"
          @click="confirming = 'replace'"
        >
          Ganti link</button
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
    <div v-else class="confirmation">
      <p>
        {{
          confirming === "share"
            ? text.share
            : confirming === "replace"
              ? "Link lama langsung mati dan tidak bisa dihidupkan lagi. Kirim link baru kepada pelanggan."
              : "Pelanggan tidak bisa membuka link ini lagi. Anda tetap bisa membuat link baru."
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
          {{
            confirming === "share"
              ? "Ya, buat link"
              : confirming === "replace"
                ? "Ya, ganti"
                : "Ya, cabut"
          }}
        </button>
      </div>
    </div>
    <p v-if="copied" class="co-note" role="status">{{ copied }}</p>
  </section>
</template>
