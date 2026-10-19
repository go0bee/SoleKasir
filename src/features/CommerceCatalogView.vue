<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Plus, Pencil, Layers, Package, Tags, Info } from "lucide-vue-next";
import {
  listCatalog,
  saveCatalog,
  listPromotions,
  savePromotion,
} from "../data/commerce";
import { importLegacyServices } from "../data/catalog-import";
import type { CatalogEntry, Promotion } from "../domain/commerce";
import { rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import "../commerce-management.css";

type Tab = "service" | "bundle" | "product" | "promotion";
const tabs: { key: Tab; label: string }[] = [
  { key: "service", label: "Layanan" },
  { key: "bundle", label: "Bundling" },
  { key: "product", label: "Produk" },
  { key: "promotion", label: "Promosi" },
];
const route = useRoute(),
  router = useRouter(),
  session = useSession();
const tab = ref<Tab>("service"),
  rows = ref<CatalogEntry[]>([]),
  promotions = ref<Promotion[]>([]),
  search = ref(""),
  activeFilter = ref("all");
const task = useTask(),
  saveTask = useTask(),
  importTask = useTask(),
  editing = ref(false),
  editId = ref<string>();
const entry = reactive<Omit<CatalogEntry, "id">>({
  kind: "service",
  name: "",
  description: "",
  category: "",
  price: 0,
  cost: 0,
  active: true,
  serviceIds: [],
});
const promotion = reactive<Omit<Promotion, "id">>({
  name: "",
  code: "",
  kind: "fixed",
  value: 0,
  minimum: 0,
  startsOn: "",
  endsOn: "",
  active: true,
});
const tabLabel = computed(() => tabs.find((t) => t.key === tab.value)!.label);
const filtered = computed(() =>
  rows.value.filter((r) => r.kind === tab.value && matches(r)),
);
const filteredPromotions = computed(() => promotions.value.filter(matches));
const services = computed(() => rows.value.filter((r) => r.kind === "service"));
const categories = computed(() =>
  [...new Set(rows.value.map((r) => r.category).filter(Boolean))].sort(),
);
function matches(r: {
  name: string;
  active: boolean;
  description?: string;
  category?: string;
  code?: string;
}) {
  const text = [r.name, r.description, r.category, r.code]
    .join(" ")
    .toLocaleLowerCase("id");
  return (
    text.includes(search.value.trim().toLocaleLowerCase("id")) &&
    (activeFilter.value === "all" ||
      r.active === (activeFilter.value === "active"))
  );
}
function syncTab() {
  const value = String(route.query.tab || "service");
  tab.value = tabs.some((t) => t.key === value) ? (value as Tab) : "service";
  editing.value = false;
  saveTask.error.value = "";
}
function selectTab(value: Tab) {
  void router.replace({ query: { ...route.query, tab: value } });
}
async function load() {
  if (!session.owner) return;
  await task.run(async () => {
    [rows.value, promotions.value] = await Promise.all([
      listCatalog(),
      listPromotions(),
    ]);
  });
}
async function importServices() {
  const result = await importTask.run(importLegacyServices);
  if (result) {
    importTask.success.value = `${result.imported} layanan lama disalin, ${result.skipped} sudah ada. Lengkapi harga pokok agar estimasi laba akurat.`;
    await load();
  }
}
function edit(item?: CatalogEntry | Promotion) {
  editId.value = item?.id;
  saveTask.error.value = "";
  saveTask.success.value = "";
  if (tab.value === "promotion") {
    const p = item as Promotion | undefined;
    Object.assign(promotion, {
      name: p?.name || "",
      code: p?.code || "",
      kind: p?.kind || "fixed",
      value: p?.value ?? 0,
      minimum: p?.minimum ?? 0,
      startsOn: p?.startsOn || "",
      endsOn: p?.endsOn || "",
      active: p?.active ?? true,
    });
  } else {
    const r = item as CatalogEntry | undefined;
    Object.assign(entry, {
      kind: tab.value,
      name: r?.name || "",
      description: r?.description || "",
      category: r?.category || "",
      price: r?.price ?? 0,
      cost: r?.cost ?? 0,
      active: r?.active ?? true,
      serviceIds: [...(r?.serviceIds || [])],
    });
  }
  editing.value = true;
}
async function save() {
  const result = await saveTask.run(async () => {
    if (!session.owner)
      throw new Error("Hanya owner yang dapat mengubah katalog.");
    if (tab.value === "promotion") {
      if (
        promotion.startsOn &&
        promotion.endsOn &&
        promotion.endsOn < promotion.startsOn
      )
        throw new Error("Tanggal akhir harus sama atau setelah tanggal mulai.");
      await savePromotion(
        {
          ...promotion,
          name: promotion.name.trim(),
          code: promotion.code.trim().toUpperCase(),
        },
        editId.value,
      );
    } else {
      if (
        entry.kind === "bundle" &&
        (!entry.serviceIds.length || entry.serviceIds.length > 10)
      )
        throw new Error("Pilih 1–10 layanan untuk satu bundling.");
      await saveCatalog(
        {
          ...entry,
          name: entry.name.trim(),
          description: entry.description.trim(),
          category: entry.category.trim(),
          serviceIds: entry.kind === "bundle" ? [...entry.serviceIds] : [],
        },
        editId.value,
      );
    }
    return true;
  }, "Perubahan berhasil disimpan.");
  if (result) {
    editing.value = false;
    await load();
  }
}
function bundleNames(row: CatalogEntry) {
  return row.serviceIds
    .map(
      (id) => rows.value.find((s) => s.id === id)?.name || "Layanan nonaktif",
    )
    .join(" + ");
}
onMounted(() => {
  syncTab();
  void load();
});
watch(() => route.query.tab, syncTab);
</script>

<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <span class="eyebrow">SATU KATALOG, BANYAK PILIHAN</span>
        <h1>Katalog & promosi</h1>
        <p>Atur layanan, paket, produk, dan penawaran usaha.</p>
      </div>
      <div v-if="session.owner" class="inline-actions">
        <button
          v-if="tab === 'service'"
          class="button secondary"
          :disabled="
            !session.online || importTask.busy.value || saveTask.busy.value
          "
          @click="importServices"
        >
          {{
            importTask.busy.value ? "Menyalin…" : "Salin layanan lama"
          }}</button
        ><button
          class="button"
          :disabled="
            !session.online || task.busy.value || importTask.busy.value
          "
          @click="edit()"
        >
          <Plus :size="18" />Tambah {{ tabLabel.toLowerCase() }}
        </button>
      </div>
    </header>
    <p v-if="saveTask.success.value" class="success-message" role="status">
      {{ saveTask.success.value }}
    </p>
    <p v-if="importTask.success.value" class="success-message" role="status">
      {{ importTask.success.value }}
    </p>
    <p v-if="importTask.error.value" class="form-error" role="alert">
      {{ importTask.error.value }}
    </p>
    <div class="cm-tabs" role="tablist" aria-label="Jenis katalog">
      <button
        v-for="t in tabs"
        :key="t.key"
        role="tab"
        :aria-selected="tab === t.key"
        :disabled="saveTask.busy.value"
        @click="selectTab(t.key)"
      >
        {{ t.label }}
      </button>
    </div>
    <section v-if="editing && session.owner" class="panel cm-panel cm-editor">
      <div class="cm-panel-heading">
        <div>
          <span class="cm-kicker">{{
            editId ? "PERBARUI KATALOG" : "PILIHAN BARU"
          }}</span>
          <h2>{{ editId ? "Edit" : "Tambah" }} {{ tabLabel.toLowerCase() }}</h2>
        </div>
        <button
          class="button quiet"
          :disabled="saveTask.busy.value"
          @click="editing = false"
        >
          Tutup
        </button>
      </div>
      <form @submit.prevent="save">
        <div v-if="tab !== 'promotion'" class="form-grid">
          <label
            >Nama {{ tabLabel.toLowerCase()
            }}<input
              v-model="entry.name"
              required
              maxlength="100"
              :placeholder="
                tab === 'bundle'
                  ? 'Contoh: Paket perawatan lengkap'
                  : tab === 'product'
                    ? 'Contoh: Cairan pembersih 100 ml'
                    : 'Contoh: Deep clean'
              "
          /></label>
          <label
            >Kategori<input
              v-model="entry.category"
              list="catalog-categories"
              maxlength="60"
              placeholder="Contoh: Cleaning" /><datalist
              id="catalog-categories"
            >
              <option v-for="c in categories" :key="c" :value="c" /></datalist
          ></label>
          <label
            >{{
              tab === "bundle" ? "Harga paket tetap" : "Harga jual per unit"
            }}
            (Rp)<input
              v-model.number="entry.price"
              type="number"
              min="0"
              max="100000000"
              step="1"
              inputmode="numeric"
              required
          /></label>
          <label
            >Harga pokok per unit (Rp)<input
              v-model.number="entry.cost"
              type="number"
              min="0"
              max="100000000"
              step="1"
              inputmode="numeric"
              required
            /><small class="field-help"
              >Biaya ini menjadi dasar estimasi laba order baru.</small
            ></label
          >
          <label class="span-2"
            >Deskripsi <small class="cm-muted">Opsional</small
            ><textarea
              v-model="entry.description"
              maxlength="1000"
              placeholder="Jelaskan yang termasuk dalam pilihan ini."
            />
          </label>
          <fieldset v-if="tab === 'bundle'" class="cm-fieldset span-2">
            <legend>
              Isi paket · {{ entry.serviceIds.length }}/10 layanan
            </legend>
            <p class="field-help" style="margin-bottom: 12px">
              Pelanggan membayar harga paket di atas. Harga layanan di dalamnya
              tidak dijumlahkan lagi. Gunakan layanan aktif sebagai isi paket.
            </p>
            <div class="cm-service-options">
              <label
                v-for="service in services"
                :key="service.id"
                class="cm-service-option"
                ><input
                  v-model="entry.serviceIds"
                  type="checkbox"
                  :value="service.id"
                  :disabled="
                    !entry.serviceIds.includes(service.id) &&
                    (!service.active || entry.serviceIds.length >= 10)
                  "
                /><span
                  >{{ service.name
                  }}<small
                    >{{ rupiah(service.price)
                    }}{{ service.active ? "" : " · Nonaktif" }}</small
                  ></span
                ></label
              >
            </div>
            <p v-if="!services.length" class="field-help">
              Tambahkan layanan terlebih dahulu agar bisa membuat bundling.
            </p>
          </fieldset>
          <label class="check-label span-2"
            ><input v-model="entry.active" type="checkbox" />Aktif dan dapat
            dipilih untuk order baru</label
          >
        </div>
        <div v-else class="form-grid">
          <label
            >Nama promosi<input
              v-model="promotion.name"
              required
              maxlength="100"
              placeholder="Contoh: Promo pelanggan baru" /></label
          ><label
            >Kode promo <small class="cm-muted">Opsional</small
            ><input
              v-model="promotion.code"
              maxlength="40"
              placeholder="Contoh: HEMAT10"
          /></label>
          <label
            >Jenis diskon<select v-model="promotion.kind">
              <option value="fixed">Potongan nominal (Rp)</option>
              <option value="percent">Potongan persentase (%)</option>
            </select></label
          ><label
            >{{
              promotion.kind === "percent"
                ? "Persentase diskon (%)"
                : "Nilai diskon (Rp)"
            }}<input
              v-model.number="promotion.value"
              type="number"
              min="1"
              :max="promotion.kind === 'percent' ? 100 : 100000000"
              step="1"
              required
              inputmode="numeric"
          /></label>
          <label
            >Minimum belanja (Rp)<input
              v-model.number="promotion.minimum"
              type="number"
              min="0"
              max="100000000"
              step="1"
              required
              inputmode="numeric"
          /></label>
          <div />
          <label
            >Berlaku mulai <small class="cm-muted">Opsional</small
            ><input v-model="promotion.startsOn" type="date" /></label
          ><label
            >Berlaku sampai <small class="cm-muted">Opsional</small
            ><input
              v-model="promotion.endsOn"
              type="date"
              :min="promotion.startsOn || undefined"
          /></label>
          <label class="check-label span-2"
            ><input v-model="promotion.active" type="checkbox" />Promosi
            aktif</label
          >
          <p class="field-help span-2">
            Tanggal menggunakan waktu Asia/Jakarta. Kosongkan tanggal untuk
            tanpa batas periode. Satu diskon berlaku untuk satu order.
          </p>
        </div>
        <p v-if="saveTask.error.value" class="form-error" role="alert">
          {{ saveTask.error.value }}
        </p>
        <div class="form-actions">
          <button
            type="button"
            class="button secondary"
            :disabled="saveTask.busy.value"
            @click="editing = false"
          >
            Batal</button
          ><button
            class="button"
            :disabled="saveTask.busy.value || !session.online"
          >
            {{
              saveTask.busy.value
                ? "Menyimpan…"
                : "Simpan " + tabLabel.toLowerCase()
            }}
          </button>
        </div>
      </form>
    </section>
    <section class="panel cm-panel">
      <div class="cm-toolbar">
        <label class="cm-search"
          >Cari {{ tabLabel.toLowerCase()
          }}<input
            v-model="search"
            type="search"
            placeholder="Nama, kategori, atau kode…" /></label
        ><label class="cm-fixed"
          >Status<select v-model="activeFilter">
            <option value="all">Semua status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select></label
        >
      </div>
    </section>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      :empty="
        tab === 'promotion' ? !filteredPromotions.length : !filtered.length
      "
      :empty-title="
        search || activeFilter !== 'all'
          ? 'Tidak ada hasil yang cocok'
          : 'Belum ada ' + tabLabel.toLowerCase()
      "
      :empty-text="
        search || activeFilter !== 'all'
          ? 'Coba nama atau filter status lainnya.'
          : 'Tambahkan pilihan pertama untuk melengkapi katalog usaha.'
      "
      @retry="load"
    >
      <section
        class="panel cm-panel cm-record-list"
        aria-label="Daftar katalog"
      >
        <template v-if="tab !== 'promotion'"
          ><article v-for="row in filtered" :key="row.id" class="cm-record">
            <span class="cm-record-icon"
              ><component
                :is="row.kind === 'product' ? Package : Layers"
                :size="21"
            /></span>
            <div class="cm-record-copy">
              <h2>
                {{ row.name
                }}<span
                  class="badge"
                  :class="row.active ? 'green' : 'neutral'"
                  >{{ row.active ? "Aktif" : "Nonaktif" }}</span
                >
              </h2>
              <p>
                {{
                  row.description ||
                  (row.kind === "bundle"
                    ? bundleNames(row)
                    : "Belum ada deskripsi.")
                }}
              </p>
              <small
                >{{ row.category || "Tanpa kategori"
                }}<template v-if="row.kind === 'bundle'">
                  · {{ row.serviceIds.length }} layanan dalam paket</template
                ></small
              >
            </div>
            <div class="cm-record-price">
              <strong>{{ rupiah(row.price) }}</strong
              ><small>Pokok {{ rupiah(row.cost) }}</small>
            </div>
            <button
              class="button secondary"
              :aria-label="'Edit ' + row.name"
              :disabled="!session.online"
              @click="edit(row)"
            >
              <Pencil :size="16" />Edit
            </button>
          </article></template
        >
        <template v-else
          ><article
            v-for="row in filteredPromotions"
            :key="row.id"
            class="cm-record"
          >
            <span class="cm-record-icon"><Tags :size="21" /></span>
            <div class="cm-record-copy">
              <h2>
                {{ row.name
                }}<span
                  class="badge"
                  :class="row.active ? 'green' : 'neutral'"
                  >{{ row.active ? "Aktif" : "Nonaktif" }}</span
                >
              </h2>
              <p>
                {{ row.code ? "Kode: " + row.code + " · " : "" }}Minimum
                {{ rupiah(row.minimum) }}
              </p>
              <small
                >{{ row.startsOn || "Tanpa tanggal mulai" }} →
                {{ row.endsOn || "Tanpa tanggal akhir" }}</small
              >
            </div>
            <div class="cm-record-price">
              <strong>{{
                row.kind === "percent" ? row.value + "%" : rupiah(row.value)
              }}</strong
              ><small>Potongan per order</small>
            </div>
            <button
              class="button secondary"
              :aria-label="'Edit ' + row.name"
              :disabled="!session.online"
              @click="edit(row)"
            >
              <Pencil :size="16" />Edit
            </button>
          </article></template
        >
      </section>
    </AsyncState>
    <p class="cm-note">
      <Info :size="16" /><span
        >Harga, biaya, dan diskon tersimpan bersama order. Perubahan katalog
        berlaku untuk order berikutnya. Produk dicatat sebagai penjualan; stok
        belum dikelola.</span
      >
    </p>
  </div>
</template>
