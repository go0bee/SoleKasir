<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { useRoute } from "vue-router";
import { ChevronDown, Filter, Plus, RefreshCw } from "lucide-vue-next";
import { listLocations, listPosOrders } from "../data/commerce";
import type { Location, PosOrder, PosOrderFilters } from "../domain/commerce";
import { dateTime, rupiah } from "../domain/business";
import {
  posStatusLabel,
} from "../lib/commerce-order-presentation";
import { useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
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
async function load(more = false) {
  await task.run(async () => {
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
    if (!locations.value.length)
      locations.value = (await listLocations()).filter(
        (location) => location.kind === "outlet",
      );
  });
}
const statusOptions: { value: PosOrderFilters["status"]; label: string }[] = [
  { value: undefined, label: "Semua" },
  { value: "processing", label: "Diproses" },
  { value: "done", label: "Siap diambil" },
  { value: "collected", label: "Sudah diambil" },
  { value: "cancelled", label: "Dibatalkan" },
];
function chooseStatus(value: PosOrderFilters["status"]) {
  filters.status = value;
  void load();
}
function toggle(key: "unpaid" | "overdue") {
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
    <div class="ws-chips" role="group" aria-label="Saring status order">
      <button
        v-for="option in statusOptions"
        :key="option.label"
        type="button"
        :aria-pressed="filters.status === option.value"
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
    </div>
    <details class="ws-filter" :open="!!filters.outletId">
      <summary>
        <Filter :size="17" />Outlet & tanggal<ChevronDown :size="18" />
      </summary>
      <form @submit.prevent="load()">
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
            {{ rows.length }} order ditampilkan{{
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
      <AsyncState
        :loading="task.busy.value && !rows.length"
        :error="task.error.value"
        :empty="!rows.length"
        empty-title="Belum ada order yang cocok"
        empty-text="Buat order pertama atau sesuaikan filter untuk melihat transaksi lain."
        @retry="load()"
        ><div class="co-results">
          <div class="co-order co-order-head" aria-hidden="true">
            <span>No. order</span><span>Pelanggan</span><span>Barang</span
            ><span>Pengerjaan</span><span>Pembayaran</span><span>Total</span>
          </div>
          <RouterLink
            v-for="order in rows"
            :key="order.id"
            :to="'/orders/' + order.id"
            class="co-order"
            ><div class="co-order-number">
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
            </div></RouterLink
          >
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
  </div>
</template>
