<script setup lang="ts">
import { computed, ref } from "vue";
import { Minus, Plus, Search, X } from "lucide-vue-next";
import type { CatalogEntry } from "../domain/commerce";
import type { Employee } from "../domain/backoffice";
import { rupiah } from "../domain/business";
import {
  hasCondition,
  itemConditions,
  toggleCondition,
} from "../lib/counter-shortcuts";
import {
  applyServices,
  categoriesOf,
  filterCatalog,
  lineTotal,
  maxQuantity,
  type DraftLine,
} from "../lib/pos-cart";
import { vDialogFocus } from "./commerce-dialog";

const props = defineProps<{
  line: DraftLine;
  catalog: CatalogEntry[];
  editing: boolean;
  workers: Employee[];
  /** Harga hanya diubah pemilik; kasir melihat harga katalog. */
  canPrice: boolean;
}>();
const emit = defineEmits<{ save: [line: DraftLine]; close: [] }>();
const draft = ref<DraftLine>({
  ...props.line,
  serviceIds: [...props.line.serviceIds],
  serviceNames: [...props.line.serviceNames],
});
const query = ref(""),
  category = ref(""),
  error = ref("");
const services = computed(() =>
  props.catalog.filter((entry) => entry.active && entry.kind === "service"),
);
const categories = computed(() => categoriesOf(services.value));
const groups = computed(() => {
  const found = filterCatalog(services.value, query.value, category.value);
  return [...categoriesOf(found), ""]
    .map((name) => ({
      name,
      entries: found.filter((entry) => entry.category.trim() === name),
    }))
    .filter((group) => group.entries.length);
});
const catalogPrice = computed(() =>
  draft.value.kind === "service"
    ? applyServices(draft.value, draft.value.serviceIds, services.value)
        .unitPrice
    : (props.catalog.find((entry) => entry.id === draft.value.catalogId)
        ?.price ?? draft.value.unitPrice),
);
const packName = computed(
  () =>
    props.catalog.find((entry) => entry.id === draft.value.catalogId)?.name ||
    "",
);
function toggleService(id: string) {
  const ids = draft.value.serviceIds;
  if (!ids.includes(id) && ids.length >= 10) {
    error.value = "Satu barang dapat memakai paling banyak 10 layanan.";
    return;
  }
  error.value = "";
  draft.value = applyServices(
    draft.value,
    ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id],
    services.value,
  );
}
function changeQuantity(step: number) {
  draft.value.quantity = Math.min(
    maxQuantity,
    Math.max(1, (Number(draft.value.quantity) || 0) + step),
  );
}
function save() {
  const line = props.canPrice
    ? draft.value
    : { ...draft.value, unitPrice: catalogPrice.value };
  if (!line.name.trim()) error.value = "Isi nama barang pelanggan dulu.";
  else if (line.kind === "service" && !line.serviceIds.length)
    error.value = "Pilih minimal satu layanan.";
  else if (
    !Number.isInteger(line.quantity) ||
    line.quantity < 1 ||
    line.quantity > maxQuantity
  )
    error.value = "Jumlah harus 1 sampai 999.";
  else if (
    !Number.isInteger(line.unitPrice) ||
    line.unitPrice < 0 ||
    line.unitPrice > 100000000
  )
    error.value = "Harga harus berupa angka rupiah bulat.";
  else
    emit("save", {
      ...line,
      name: line.name.trim(),
      notes: line.notes.trim(),
      manualPrice: line.unitPrice !== catalogPrice.value,
    });
}
</script>

<template>
  <div class="modal-backdrop pos-backdrop" @keydown.esc="emit('close')">
    <form
      v-dialog-focus
      class="pos-dialog"
      :class="{ single: draft.kind !== 'service' }"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pos-item-title"
      novalidate
      @submit.prevent="save"
    >
      <header>
        <div>
          <h2 id="pos-item-title">
            {{ editing ? "Ubah barang" : "Barang baru" }}
          </h2>
          <p>
            {{
              draft.kind === "service"
                ? "Tulis barangnya, lalu centang pekerjaan yang diminta."
                : draft.kind === "bundle"
                  ? packName + ": " + draft.serviceNames.join(", ")
                  : canPrice
                    ? "Atur jumlah, harga, dan catatan produk."
                    : "Atur jumlah dan catatan produk."
            }}
          </p>
        </div>
        <button
          type="button"
          class="icon-button pos-close"
          aria-label="Tutup jendela barang"
          @click="emit('close')"
        >
          <X :size="18" />
        </button>
      </header>
      <div class="pos-dialog-body">
        <div class="pos-dialog-fields">
          <label
            >Nama barang<input
              v-model="draft.name"
              maxlength="160"
              autocomplete="off"
              :readonly="draft.kind === 'product'"
              placeholder="Misalnya Vans hitam ukuran 42"
          /></label>
          <div class="pos-row">
            <label :for="'jumlah-' + draft.id">Jumlah</label>
            <div class="ws-stepper">
              <button
                type="button"
                aria-label="Kurangi jumlah"
                :disabled="draft.quantity <= 1"
                @click="changeQuantity(-1)"
              >
                <Minus :size="16" /></button
              ><input
                :id="'jumlah-' + draft.id"
                v-model.number="draft.quantity"
                type="number"
                min="1"
                :max="maxQuantity"
                inputmode="numeric"
              /><button
                type="button"
                aria-label="Tambah jumlah"
                :disabled="draft.quantity >= maxQuantity"
                @click="changeQuantity(1)"
              >
                <Plus :size="16" />
              </button>
            </div>
          </div>
          <div class="pos-field">
            <label
              >Kondisi dan catatan<textarea
                v-model="draft.notes"
                maxlength="800"
                rows="2"
                placeholder="Ketuk pilihan di bawah atau tulis sendiri"
              ></textarea>
            </label>
            <div
              v-if="draft.kind !== 'product'"
              class="pos-chips wrap"
              role="group"
              aria-label="Kondisi barang"
            >
              <button
                v-for="condition in itemConditions"
                :key="condition"
                type="button"
                :aria-pressed="hasCondition(draft.notes, condition)"
                @click="draft.notes = toggleCondition(draft.notes, condition)"
              >
                {{ condition }}
              </button>
            </div>
          </div>
          <div v-if="canPrice" class="pos-field">
            <label
              >Harga per unit (Rp)<input
                v-model.number="draft.unitPrice"
                type="number"
                min="0"
                max="100000000"
                step="1"
                inputmode="numeric"
            /></label>
            <button
              v-if="draft.unitPrice !== catalogPrice"
              type="button"
              class="text-link"
              @click="draft.unitPrice = catalogPrice"
            >
              Kembalikan ke {{ rupiah(catalogPrice) }}
            </button>
          </div>
          <label v-if="draft.kind !== 'product' && workers.length"
            >Dikerjakan oleh<select v-model="draft.workerId">
              <option value="">Tentukan nanti</option>
              <option
                v-for="worker in workers"
                :key="worker.id"
                :value="worker.id"
              >
                {{ worker.name }}
              </option>
            </select></label
          >
        </div>
        <section
          v-if="draft.kind === 'service'"
          class="pos-dialog-services"
          aria-label="Pilih layanan"
        >
          <div class="pos-search small">
            <Search :size="17" /><input
              v-model="query"
              type="search"
              placeholder="Cari pekerjaan"
              aria-label="Cari layanan"
              @keydown.enter.prevent
            />
          </div>
          <div
            v-if="categories.length > 1"
            class="pos-chips"
            role="group"
            aria-label="Kategori layanan"
          >
            <button
              type="button"
              :aria-pressed="!category"
              @click="category = ''"
            >
              Semua</button
            ><button
              v-for="name in categories"
              :key="name"
              type="button"
              :aria-pressed="category === name"
              @click="category = name"
            >
              {{ name }}
            </button>
          </div>
          <div class="pos-service-list">
            <fieldset v-for="group in groups" :key="group.name">
              <legend>{{ group.name || "Lainnya" }}</legend>
              <label
                v-for="service in group.entries"
                :key="service.id"
                class="pos-service"
                ><input
                  type="checkbox"
                  :checked="draft.serviceIds.includes(service.id)"
                  @change="toggleService(service.id)"
                /><b>{{ service.name }}</b
                ><small>{{ rupiah(service.price) }}</small></label
              >
            </fieldset>
            <p v-if="!groups.length" class="co-note">
              Tidak ada layanan yang cocok.
            </p>
          </div>
        </section>
      </div>
      <p v-if="error" class="notice" role="alert">{{ error }}</p>
      <footer>
        <p>
          <span>Jumlah harga</span><strong>{{ rupiah(lineTotal(draft)) }}</strong>
        </p>
        <button type="button" class="button secondary" @click="emit('close')">
          Batal</button
        ><button type="submit" class="button">
          {{ editing ? "Simpan" : "Masukkan" }}
        </button>
      </footer>
    </form>
  </div>
</template>
