<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  ChevronDown,
  Download,
  Filter,
  Plus,
  Printer,
  RefreshCw,
  Search,
} from "lucide-vue-next";
import {
  listLocations,
  listPosOrders,
  listWaitingOrders,
  searchPosOrders,
} from "../data/commerce";
import { getSettings, listCustomers } from "../data/repository";
import { defaultPrinterPreferences, getPrinterPreferences } from "../data/printer";
import type { Location, PosOrder, PosOrderFilters } from "../domain/commerce";
import { csv, dateKey, dateTime, rupiah } from "../domain/business";
import { backoffice } from "../data/backoffice";
import { waitingDays } from "../domain/backoffice";
import { following, printNow } from "../lib/order-aftercare";
import { orderSearch } from "../lib/order-number";
import {
  posStatusLabel,
} from "../lib/commerce-order-presentation";
import { downloadCsv, useSettings, useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import CommerceInvoice from "./CommerceInvoice.vue";
import "../commerce-orders.css";
const route = useRoute(),
  task = useTask(),
  rows = ref<PosOrder[]>([]),
  locations = ref<Location[]>([]),
  cursor = ref<unknown>(),
  hasMore = ref(false);
const requestedStatus = String(route.query.status || "");
const filters = reactive<PosOrderFilters>({
  outletId: route.query.outletId ? String(route.query.outletId) : undefined,
  status: ["processing", "done", "collected", "cancelled"].includes(
    requestedStatus,
  )
    ? (requestedStatus as PosOrderFilters["status"])
    : undefined,
  overdue: route.query.overdue === "1" || undefined,
  unpaid: route.query.unpaid === "1" || undefined,
  customerId: route.query.customer ? String(route.query.customer) : undefined,
});
// Pencarian menelusuri semua order; saringan status dan tanggal tidak ikut dipakai.
const search = ref(""),
  waiting = ref(route.query.menunggu === "1"),
  unfinishedOnly = ref(route.query.susulan === "1"),
  unfinished = ref<PosOrder[]>([]),
  sort = ref<"new" | "due" | "total">("new"),
  picked = ref<string[]>([]),
  settings = useSettings(),
  printer = ref({ ...defaultPrinterPreferences }),
  printing = ref<PosOrder[]>([]),
  printTask = useTask();
async function findOrders(text: string) {
  const customers = orderSearch(text).customers
    ? (await listCustomers(text)).rows
    : [];
  return searchPosOrders(
    text,
    customers.map((customer) => customer.id),
  );
}
const sorted = computed(() =>
  sort.value === "new"
    ? rows.value
    : [...rows.value].sort((a, b) =>
        sort.value === "due"
          ? a.dueAt.toMillis() - b.dueAt.toMillis()
          : b.total - a.total,
      ),
);
const chosen = computed(() =>
  picked.value.length
    ? sorted.value.filter((order) => picked.value.includes(order.id))
    : sorted.value,
);
watch(search, (value) => {
  if (value.trim()) waiting.value = unfinishedOnly.value = false;
  else void load();
});
/** Order yang stok atau petugasnya belum tercatat. Gagal memuat ini tidak menutup daftar order. */
async function loadUnfinished() {
  try {
    unfinished.value = (await backoffice().listUnfinishedOrders())
      .map((entry) => entry.order)
      .filter((order) => !following.has(order.id));
  } catch (error) {
    console.error("Daftar susulan belum terbaca:", error);
  }
}
const isUnfinished = (order: PosOrder) =>
  unfinished.value.some((entry) => entry.id === order.id);
function exportOrders() {
  downloadCsv(
    csv([
      [
        "Nota",
        "Tanggal masuk WIB",
        "Pelanggan",
        "WhatsApp",
        "Outlet",
        "Barang",
        "Status",
        "Janji selesai",
        "Total",
        "Dibayar",
        "Sisa",
      ],
      ...chosen.value.map((order) => [
        order.number,
        dateTime(order.createdAt),
        order.customerName,
        order.customerPhone,
        order.outletName,
        order.lines.map((line) => `${line.name} x${line.quantity}`).join("; "),
        posStatusLabel(order),
        dateTime(order.dueAt),
        order.total,
        order.paid,
        order.balance,
      ]),
    ]),
    `order-${dateKey()}.csv`,
  );
}
const printPicked = () =>
  printTask.run(async () => {
    [settings.value, printer.value] = await Promise.all([
      getSettings(),
      getPrinterPreferences(),
    ]);
    printing.value = chosen.value;
    await nextTick();
    await printNow();
    printing.value = [];
  });
async function load(more = false) {
  await task.run(async () => {
    picked.value = [];
    if (!locations.value.length)
      locations.value = (await listLocations()).filter(
        (location) => location.kind === "outlet",
      );
    const marks = more ? undefined : loadUnfinished();
    if (unfinishedOnly.value) {
      await marks;
      hasMore.value = false;
      rows.value = unfinished.value;
      return;
    }
    if (search.value.trim() || waiting.value) {
      hasMore.value = false;
      rows.value = waiting.value
        ? await listWaitingOrders(waitingDays, filters.outletId || undefined)
        : await findOrders(search.value.trim());
      return;
    }
    const result = await listPosOrders(
      {
        ...filters,
        outletId: filters.outletId || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
      },
      more && hasMore.value ? cursor.value : undefined,
    );
    rows.value = more ? [...rows.value, ...result.rows] : result.rows;
    cursor.value = result.cursor;
    hasMore.value = result.hasMore;
  });
}
const statusOptions: { value: PosOrderFilters["status"]; label: string }[] = [
  { value: undefined, label: "Semua" },
  { value: "processing", label: "Diproses" },
  { value: "done", label: "Siap diambil" },
  { value: "collected", label: "Sudah diambil" },
  { value: "cancelled", label: "Dibatalkan" },
];
/** Pencarian dan "mengendap" berdiri sendiri; memilih saringan mengakhiri keduanya. */
function leaveSearch() {
  search.value = "";
  waiting.value = false;
  unfinishedOnly.value = false;
}
function submitSearch() {
  if (search.value.trim())
    Object.assign(filters, {
      status: undefined,
      unpaid: undefined,
      overdue: undefined,
      outletId: undefined,
      from: undefined,
      to: undefined,
    });
  void load();
}
function toggleWaiting() {
  const next = !waiting.value;
  leaveSearch();
  waiting.value = next;
  Object.assign(filters, {
    status: undefined,
    unpaid: undefined,
    overdue: undefined,
  });
  void load();
}
function toggleUnfinished() {
  const next = !unfinishedOnly.value;
  leaveSearch();
  unfinishedOnly.value = next;
  Object.assign(filters, {
    status: undefined,
    unpaid: undefined,
    overdue: undefined,
  });
  void load();
}
function chooseStatus(value: PosOrderFilters["status"]) {
  leaveSearch();
  filters.status = value;
  void load();
}
function toggle(key: "unpaid" | "overdue") {
  leaveSearch();
  filters[key] = filters[key] ? undefined : true;
  void load();
}
const late = (order: PosOrder) =>
  order.status === "processing" &&
  !order.cancelled &&
  order.dueAt.toMillis() < Date.now();
onMounted(() => load());
</script>
<template>
  <div class="co-page">
    <section class="page-heading">
      <div>
        <h1>Order</h1>
        <p>Semua barang pelanggan, dari diterima sampai diambil.</p>
      </div>
      <RouterLink to="/orders/new" class="button"
        ><Plus :size="18" />Buat order</RouterLink
      >
    </section>
    <form
      class="panel search-bar co-search"
      role="search"
      @submit.prevent="submitSearch"
    >
      <Search :size="20" /><input
        v-model="search"
        type="search"
        aria-label="Cari order"
        placeholder="Nomor atau kode nota, nama, WhatsApp"
      /><button class="button secondary" :disabled="task.busy.value">
        Cari
      </button>
    </form>
    <div class="ws-chips" role="group" aria-label="Saring status order">
      <button
        v-for="option in statusOptions"
        :key="option.label"
        type="button"
        :aria-pressed="
          filters.status === option.value &&
          !waiting &&
          !unfinishedOnly &&
          !search.trim()
        "
        :disabled="task.busy.value"
        @click="chooseStatus(option.value)"
      >
        {{ option.label }}
      </button>
      <i aria-hidden="true" />
      <button
        type="button"
        :aria-pressed="!!filters.unpaid"
        :disabled="task.busy.value"
        @click="toggle('unpaid')"
      >
        Belum lunas
      </button>
      <button
        type="button"
        :aria-pressed="!!filters.overdue"
        :disabled="task.busy.value"
        @click="toggle('overdue')"
      >
        Lewat estimasi
      </button>
      <button
        type="button"
        :aria-pressed="waiting"
        :disabled="task.busy.value"
        @click="toggleWaiting"
      >
        Mengendap {{ waitingDays }} hari
      </button>
      <button
        v-if="unfinished.length || unfinishedOnly"
        type="button"
        :aria-pressed="unfinishedOnly"
        :disabled="task.busy.value"
        @click="toggleUnfinished"
      >
        Stok/petugas belum tercatat ({{ unfinished.length }})
      </button>
    </div>
    <details class="ws-filter" :open="!!filters.outletId">
      <summary>
        <Filter :size="17" />Outlet & tanggal<ChevronDown :size="18" />
      </summary>
      <form
        @submit.prevent="
          leaveSearch();
          load();
        "
      >
        <label
          >Outlet<select v-model="filters.outletId">
            <option :value="undefined">Semua outlet</option>
            <option
              v-for="location in locations"
              :key="location.id"
              :value="location.id"
            >
              {{ location.name }}{{ !location.active ? " (nonaktif)" : "" }}
            </option>
          </select></label
        ><label>Dari tanggal<input type="date" v-model="filters.from" /></label
        ><label
          >Sampai tanggal<input
            type="date"
            v-model="filters.to"
            :min="filters.from" /></label
        ><button
          type="submit"
          class="button secondary"
          :disabled="task.busy.value"
        >
          Terapkan
        </button>
      </form>
    </details>
    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Daftar order</h2>
          <p>
            {{
              picked.length
                ? picked.length + " dipilih dari "
                : ""
            }}{{ rows.length }} order ditampilkan{{
              filters.customerId ? " untuk pelanggan ini" : ""
            }}
          </p>
        </div>
        <button
          v-if="filters.customerId"
          type="button"
          class="button secondary"
          @click="
            filters.customerId = undefined;
            load();
          "
        >
          Semua pelanggan
        </button>
        <div class="inline-actions">
        <select v-model="sort" class="co-sort" aria-label="Urutkan yang tampil">
          <option value="new">Terbaru</option>
          <option value="due">Janji terdekat</option>
          <option value="total">Nilai terbesar</option>
        </select>
        <button
          type="button"
          class="icon-button"
          aria-label="Unduh CSV"
          title="Unduh CSV"
          :disabled="!rows.length"
          @click="exportOrders"
        >
          <Download :size="18" />
        </button>
        <button
          type="button"
          class="icon-button"
          aria-label="Cetak nota terpilih"
          title="Cetak nota terpilih"
          :disabled="!picked.length || printTask.busy.value"
          @click="printPicked"
        >
          <Printer :size="18" />
        </button>
        <button
          type="button"
          class="icon-button"
          aria-label="Perbarui daftar order"
          :disabled="task.busy.value"
          @click="load()"
        >
          <RefreshCw :size="18" />
        </button>
        </div>
      </div>
      <AsyncState
        :loading="task.busy.value && !rows.length"
        :error="task.error.value"
        :empty="!rows.length"
        empty-title="Tidak ada order di sini"
        empty-text="Longgarkan saringan, atau terima barang pertama lewat Buat order."
        @retry="load()"
        ><div class="co-results">
          <div class="co-order co-order-head" aria-hidden="true">
            <span class="co-pick"></span><span>No. order</span><span>Pelanggan</span><span>Barang</span
            ><span>Pengerjaan</span><span>Pembayaran</span><span>Total</span>
          </div>
          <div v-for="order in sorted" :key="order.id" class="co-order">
            <label class="co-pick"
              ><input
                v-model="picked"
                type="checkbox"
                :value="order.id"
                :aria-label="'Pilih nota ' + order.customerName"
            /></label>
            <RouterLink :to="'/orders/' + order.id" class="co-order-link"
              ><span class="sr-only">Buka order {{ order.customerName }}</span
            ></RouterLink>
            <div class="co-order-number">
              <strong class="ws-mono">{{ order.number }}</strong
              ><small>{{ dateTime(order.createdAt) }}</small>
            </div>
            <div class="co-order-main">
              <strong>{{ order.customerName }}</strong
              ><small>{{ order.outletName }}</small>
            </div>
            <div class="co-order-items">
              <span
                >{{
                  order.lines.reduce((sum, line) => sum + line.quantity, 0)
                }}
                unit</span
              ><small>{{ order.lines.map((line) => line.name).join(", ") }}</small>
            </div>
            <div class="co-order-status">
              <span
                class="badge"
                :class="{
                  green: order.status === 'done' && !order.cancelled,
                  neutral: order.cancelled,
                }"
                >{{ posStatusLabel(order) }}</span
              ><small :class="{ late: late(order) }"
                >{{ late(order) ? "Lewat" : "Janji" }}
                {{ dateTime(order.dueAt) }}</small
              ><small v-if="isUnfinished(order)" class="late"
                >Stok/petugas belum tercatat</small
              >
            </div>
            <div class="co-order-paid">
              <span class="badge" :class="order.balance > 0 ? '' : 'green'">{{
                order.balance > 0 ? "Belum lunas" : "Lunas"
              }}</span
              ><small v-if="order.balance > 0" class="due"
                >Sisa {{ rupiah(order.balance) }}</small
              >
            </div>
            <div class="co-order-finance">
              <strong>{{ rupiah(order.total) }}</strong>
            </div>
          </div>
        </div></AsyncState
      >
      <div v-if="hasMore" class="pagination">
        <button
          type="button"
          class="button secondary"
          :disabled="task.busy.value"
          @click="load(true)"
        >
          {{ task.busy.value ? "Memuat…" : "Muat order berikutnya" }}
        </button>
      </div>
    </section>
    <p v-if="printTask.error.value" class="notice" role="alert">
      {{ printTask.error.value }}
    </p>
    <section v-if="printing.length" class="co-invoice-panel">
      <div class="co-print-area co-bulk">
        <div v-for="order in printing" :key="order.id" class="co-print-copy">
          <CommerceInvoice
            :order="order"
            :settings="settings"
            :format="printer.format"
            :show-terms="printer.showTerms"
          />
        </div>
      </div>
    </section>
  </div>
</template>
