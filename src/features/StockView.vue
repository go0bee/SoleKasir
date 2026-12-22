<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { Info, Pencil, Plus, PlusCircle, Trash2 } from "lucide-vue-next";
import { backoffice } from "../data/backoffice";
import { listCatalog } from "../data/commerce";
import type { CatalogEntry } from "../domain/commerce";
import { isLow, stockUnits } from "../domain/backoffice";
import type {
  RecipeItem,
  Recipes,
  StockItem,
  StockMove,
} from "../domain/backoffice";
import { dateTime } from "../domain/business";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import { vDialogFocus } from "../components/commerce-dialog";
import "../commerce-management.css";
import "../backoffice.css";
const session = useSession(),
  task = useTask(),
  saveTask = useTask();
const tabs = [
  { key: "material", label: "Bahan" },
  { key: "product", label: "Produk jual" },
  { key: "recipe", label: "Takaran layanan" },
  { key: "history", label: "Riwayat" },
] as const;
const tab = ref<(typeof tabs)[number]["key"]>("material"),
  search = ref(""),
  stock = ref<StockItem[]>([]),
  catalog = ref<CatalogEntry[]>([]),
  recipes = ref<Recipes>({}),
  moves = ref<StockMove[]>([]);
const editor = reactive({
  open: false,
  id: "",
  isNew: false,
  kind: "material" as StockItem["kind"],
  name: "",
  unit: "pcs" as StockItem["unit"],
  minimum: 0,
  active: true,
  initial: 0,
});
const change = reactive({
  item: undefined as StockItem | undefined,
  mode: "restock" as "restock" | "adjust",
  amount: 0,
  reason: "",
  id: "",
});
const recipe = reactive({
  service: undefined as CatalogEntry | undefined,
  items: [] as RecipeItem[],
});
const moveLabel = {
  restock: "Stok masuk",
  adjust: "Koreksi",
  use: "Terpakai",
  return: "Dikembalikan",
};
const find = (text: string) =>
  text
    .toLocaleLowerCase("id")
    .includes(search.value.trim().toLocaleLowerCase("id"));
const listed = computed(() =>
  stock.value.filter((item) => item.kind === tab.value && find(item.name)),
);
const materials = computed(() =>
  stock.value.filter((item) => item.kind === "material" && item.active),
);
const services = computed(() =>
  catalog.value.filter(
    (entry) => entry.kind === "service" && entry.active && find(entry.name),
  ),
);
const untracked = computed(() =>
  catalog.value.filter(
    (entry) =>
      entry.kind === "product" &&
      entry.active &&
      find(entry.name) &&
      !stock.value.some((item) => item.id === entry.id),
  ),
);
const low = computed(() => stock.value.filter(isLow).length);
const unitOf = (id: string) =>
  stock.value.find((item) => item.id === id)?.unit || "";
const recipeText = (id: string) =>
  (recipes.value[id] || [])
    .map(
      (item) =>
        `${stock.value.find((s) => s.id === item.stockId)?.name || "Bahan"} ${item.quantity} ${unitOf(item.stockId)}`,
    )
    .join(", ");
async function load() {
  await task.run(async () => {
    const [items, entries, needs, log] = await Promise.all([
      backoffice().listStock(),
      listCatalog(),
      backoffice().listRecipes(),
      backoffice().listStockMoves(),
    ]);
    stock.value = items;
    catalog.value = entries;
    recipes.value = needs;
    moves.value = log;
  });
}
function reset() {
  saveTask.error.value = "";
  saveTask.success.value = "";
}
function edit(item?: StockItem, product?: CatalogEntry) {
  reset();
  Object.assign(editor, {
    open: true,
    id: item?.id || product?.id || crypto.randomUUID(),
    isNew: !item,
    kind: item?.kind || (product ? "product" : "material"),
    name: item?.name || product?.name || "",
    unit: item?.unit || (product ? "pcs" : "ml"),
    minimum: item?.minimum || 0,
    active: item?.active ?? true,
    initial: 0,
  });
}
async function saveItem() {
  const ok = await saveTask.run(async () => {
    const { id, isNew, initial, kind, name, unit, minimum, active } = editor;
    await backoffice().saveStockItem(
      { kind, name, unit, minimum, active },
      id,
    );
    if (isNew && initial)
      await backoffice().moveStock(
        id,
        initial,
        "restock",
        "Stok awal",
        `${id}-awal`,
      );
    return true;
  }, "Barang stok tersimpan.");
  if (ok) {
    editor.open = false;
    await load();
  }
}
function openChange(item: StockItem) {
  reset();
  Object.assign(change, {
    item,
    mode: "restock",
    amount: 0,
    reason: "",
    id: crypto.randomUUID(),
  });
}
async function saveChange() {
  const item = change.item!;
  const ok = await saveTask.run(async () => {
    const delta =
      change.mode === "restock" ? change.amount : change.amount - item.quantity;
    if (change.mode === "restock" && delta < 1)
      throw new Error("Isi jumlah yang masuk.");
    if (!delta) throw new Error("Jumlahnya sama dengan catatan saat ini.");
    await backoffice().moveStock(
      item.id,
      delta,
      change.mode,
      change.reason,
      change.id,
    );
    return true;
  }, `Stok ${item.name} diperbarui.`);
  if (ok) {
    change.item = undefined;
    await load();
  }
}
function openRecipe(service: CatalogEntry) {
  reset();
  recipe.service = service;
  recipe.items = (recipes.value[service.id] || []).map((item) => ({ ...item }));
}
async function saveRecipe() {
  const service = recipe.service!;
  const ok = await saveTask.run(async () => {
    await backoffice().saveRecipe(
      service.id,
      recipe.items.map((item) => ({ ...item })),
    );
    return true;
  }, `Takaran ${service.name} tersimpan.`);
  if (ok) {
    recipe.service = undefined;
    await load();
  }
}
onMounted(load);
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Stok</h1>
        <p>
          {{
            low
              ? low + " barang perlu dibeli lagi."
              : "Bahan kerja dan produk jual, berkurang sendiri tiap order."
          }}
        </p>
      </div>
      <button
        v-if="tab === 'material'"
        class="button"
        :disabled="!session.online"
        @click="edit()"
      >
        <Plus :size="18" />Bahan baru
      </button>
    </header>
    <p v-if="saveTask.success.value" class="success-message" role="status">
      {{ saveTask.success.value }}
    </p>
    <div class="cm-tabs" role="group" aria-label="Bagian stok">
      <button
        v-for="entry in tabs"
        :key="entry.key"
        type="button"
        :aria-pressed="tab === entry.key"
        @click="
          tab = entry.key;
          editor.open = false;
        "
      >
        {{ entry.label }}
      </button>
    </div>
    <section v-if="editor.open" class="panel cm-panel cm-editor">
      <div class="cm-panel-heading">
        <h2>{{ editor.isNew ? "Mulai lacak stok" : "Ubah " + editor.name }}</h2>
        <button class="button quiet" @click="editor.open = false">Tutup</button>
      </div>
      <form class="bo-stack" @submit.prevent="saveItem">
        <div class="form-grid">
          <label
            >Nama<input
              v-model="editor.name"
              required
              maxlength="160"
              :readonly="editor.kind === 'product'"
              placeholder="Misalnya sabun suede" /></label
          ><label
            >Satuan<select v-model="editor.unit">
              <option v-for="unit in stockUnits" :key="unit">{{ unit }}</option>
            </select></label
          ><label v-if="editor.isNew"
            >Jumlah sekarang<input
              v-model.number="editor.initial"
              type="number"
              min="0"
              step="1"
              required
              inputmode="numeric" /></label
          ><label
            >Ingatkan saat tersisa<input
              v-model.number="editor.minimum"
              type="number"
              min="0"
              step="1"
              required
              inputmode="numeric" /></label
          ><label class="check-label span-2"
            ><input v-model="editor.active" type="checkbox" />Masih
            dipakai</label
          >
        </div>
        <p v-if="saveTask.error.value" class="form-error" role="alert">
          {{ saveTask.error.value }}
        </p>
        <div class="form-actions">
          <button
            class="button"
            :disabled="saveTask.busy.value || !session.online"
          >
            {{ saveTask.busy.value ? "Menyimpan…" : "Simpan barang" }}
          </button>
        </div>
      </form>
    </section>
    <section class="panel">
      <div v-if="tab !== 'history'" class="bo-tools">
        <input
          v-model="search"
          type="search"
          aria-label="Cari stok"
          placeholder="Cari nama"
        />
      </div>
      <AsyncState
        :loading="task.busy.value"
        :error="task.error.value"
        @retry="load"
      >
        <template v-if="tab === 'material' || tab === 'product'">
          <table v-if="listed.length" class="bo-table bo-cards">
            <thead>
              <tr>
                <th>Nama</th>
                <th class="num">Tersisa</th>
                <th class="num">Batas</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in listed" :key="item.id">
                <td>
                  <strong>{{ item.name }}</strong>
                </td>
                <td class="num" data-label="Tersisa">
                  <strong :class="{ 'bo-low': isLow(item) }"
                    >{{ item.quantity.toLocaleString("id-ID") }}
                    {{ item.unit }}</strong
                  >
                </td>
                <td class="num" data-label="Batas">
                  {{ item.minimum.toLocaleString("id-ID") }}
                </td>
                <td data-label="Status">
                  <span
                    class="badge"
                    :class="{
                      green: item.active && !isLow(item),
                      neutral: !item.active,
                    }"
                    >{{
                      !item.active
                        ? "Nonaktif"
                        : item.quantity < 0
                          ? "Minus, hitung ulang"
                          : isLow(item)
                            ? "Menipis"
                            : "Aman"
                    }}</span
                  >
                </td>
                <td class="act">
                  <button
                    class="button secondary"
                    :disabled="!session.online"
                    @click="openChange(item)"
                  >
                    <PlusCircle :size="16" />Perbarui</button
                  >&nbsp;<button
                    class="icon-button"
                    :aria-label="'Ubah ' + item.name"
                    :disabled="!session.online"
                    @click="edit(item)"
                  >
                    <Pencil :size="16" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
          <AsyncState
            v-else-if="tab === 'material' || !untracked.length"
            empty
            :empty-title="search ? 'Tidak ada yang cocok' : 'Belum ada stok'"
            :empty-text="
              tab === 'material'
                ? 'Catat bahan kerja seperti sabun, cat, atau lem.'
                : 'Tambahkan produk jual lewat Katalog & promosi dulu.'
            "
          />
          <table
            v-if="tab === 'product' && untracked.length"
            class="bo-table bo-cards"
          >
            <tbody>
              <tr v-for="entry in untracked" :key="entry.id">
                <td>
                  <div>
                    <strong>{{ entry.name }}</strong
                    ><small>Stok belum dilacak</small>
                  </div>
                </td>
                <td class="act">
                  <button
                    class="button secondary"
                    :disabled="!session.online"
                    @click="edit(undefined, entry)"
                  >
                    Mulai lacak
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </template>
        <AsyncState
          v-else-if="tab === 'recipe'"
          :empty="!services.length"
          empty-title="Belum ada layanan"
          ><table class="bo-table bo-cards">
            <thead>
              <tr>
                <th>Layanan</th>
                <th>Bahan per barang</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="service in services" :key="service.id">
                <td>
                  <strong>{{ service.name }}</strong>
                </td>
                <td data-label="Bahan">
                  {{ recipeText(service.id) || "Belum diatur" }}
                </td>
                <td class="act">
                  <button
                    class="button secondary"
                    :disabled="!session.online || !materials.length"
                    @click="openRecipe(service)"
                  >
                    Atur
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </AsyncState>
        <AsyncState
          v-else
          :empty="!moves.length"
          empty-title="Belum ada perubahan stok"
          ><table class="bo-table bo-cards">
            <thead>
              <tr>
                <th>Barang</th>
                <th>Kejadian</th>
                <th class="num">Perubahan</th>
                <th class="num">Sisa</th>
                <th>Waktu</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="move in moves" :key="move.id">
                <td>
                  <strong>{{ move.stockName }}</strong>
                </td>
                <td data-label="Kejadian">
                  <div>
                    {{ moveLabel[move.kind]
                    }}<small
                      ><RouterLink
                        v-if="move.orderId"
                        :to="'/orders/' + move.orderId"
                        class="text-link"
                        >{{ move.reason.slice(0, 12) }}</RouterLink
                      ><template v-else>{{ move.reason }}</template></small
                    >
                  </div>
                </td>
                <td class="num" data-label="Perubahan">
                  {{ move.delta > 0 ? "+" : "−"
                  }}{{ Math.abs(move.delta).toLocaleString("id-ID") }}
                </td>
                <td class="num" data-label="Sisa">
                  {{ move.after.toLocaleString("id-ID") }}
                </td>
                <td data-label="Waktu">{{ dateTime(move.createdAt) }}</td>
              </tr>
            </tbody>
          </table>
        </AsyncState>
      </AsyncState>
    </section>
    <p class="cm-note">
      <Info :size="16" /><span
        >Stok dipotong setelah order tersimpan dan kembali bila order
        dibatalkan. Penjualan tidak ditahan saat stok habis; angkanya menjadi
        minus supaya Anda tahu perlu menghitung ulang.</span
      >
    </p>
    <div
      v-if="change.item || recipe.service"
      class="modal-backdrop"
      @keydown.esc="
        change.item = undefined;
        recipe.service = undefined;
      "
    >
      <form
        v-if="change.item"
        v-dialog-focus
        class="modal-panel bo-stack"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stok-judul"
        @submit.prevent="saveChange"
      >
        <h2 id="stok-judul">{{ change.item.name }}</h2>
        <p>Tercatat {{ change.item.quantity }} {{ change.item.unit }}.</p>
        <div class="cm-tabs" role="group" aria-label="Jenis perubahan">
          <button
            type="button"
            :aria-pressed="change.mode === 'restock'"
            @click="change.mode = 'restock'"
          >
            Stok masuk</button
          ><button
            type="button"
            :aria-pressed="change.mode === 'adjust'"
            @click="
              change.mode = 'adjust';
              change.amount = change.item!.quantity;
            "
          >
            Hitung ulang
          </button>
        </div>
        <label
          >{{
            change.mode === "restock" ? "Jumlah masuk" : "Jumlah sebenarnya"
          }}
          ({{ change.item.unit }})<input
            v-model.number="change.amount"
            type="number"
            min="0"
            step="1"
            required
            inputmode="numeric" /></label
        ><label
          >{{ change.mode === "restock" ? "Catatan (boleh kosong)" : "Alasan"
          }}<input
            v-model="change.reason"
            maxlength="500"
            :required="change.mode === 'adjust'"
            :placeholder="
              change.mode === 'restock' ? 'Misalnya nama toko' : 'Misalnya tumpah'
            "
        /></label>
        <p v-if="saveTask.error.value" class="notice" role="alert">
          {{ saveTask.error.value }}
        </p>
        <div class="form-actions">
          <button
            type="button"
            class="button secondary"
            @click="change.item = undefined"
          >
            Batal</button
          ><button class="button" :disabled="saveTask.busy.value">
            {{ saveTask.busy.value ? "Menyimpan…" : "Simpan stok" }}
          </button>
        </div>
      </form>
      <form
        v-else-if="recipe.service"
        v-dialog-focus
        class="modal-panel bo-stack"
        role="dialog"
        aria-modal="true"
        aria-labelledby="takaran-judul"
        @submit.prevent="saveRecipe"
      >
        <h2 id="takaran-judul">{{ recipe.service.name }}</h2>
        <p>Bahan yang habis untuk satu barang.</p>
        <div v-for="(item, index) in recipe.items" :key="index" class="bo-row">
          <label
            >Bahan<select v-model="item.stockId" required>
              <option value="" disabled>Pilih</option>
              <option v-for="m in materials" :key="m.id" :value="m.id">
                {{ m.name }}
              </option>
            </select></label
          ><label
            >Takaran {{ unitOf(item.stockId)
            }}<input
              v-model.number="item.quantity"
              type="number"
              min="1"
              step="1"
              required
              inputmode="numeric" /></label
          ><button
            type="button"
            class="icon-button"
            aria-label="Hapus bahan"
            @click="recipe.items.splice(index, 1)"
          >
            <Trash2 :size="16" />
          </button>
        </div>
        <button
          v-if="recipe.items.length < 5"
          type="button"
          class="button secondary"
          @click="recipe.items.push({ stockId: '', quantity: 1 })"
        >
          <Plus :size="16" />Tambah bahan
        </button>
        <p v-if="saveTask.error.value" class="notice" role="alert">
          {{ saveTask.error.value }}
        </p>
        <div class="form-actions">
          <button
            type="button"
            class="button secondary"
            @click="recipe.service = undefined"
          >
            Batal</button
          ><button class="button" :disabled="saveTask.busy.value">
            {{ saveTask.busy.value ? "Menyimpan…" : "Simpan takaran" }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
