<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
  Plus,
  ArrowRight,
  RefreshCw,
  PackageCheck,
  Wallet,
  ClipboardList,
  Users,
  Layers,
  Store,
  Printer,
  ChartNoAxesCombined,
  Clock3,
  Info,
} from "lucide-vue-next";
import {
  getPosReport,
  getPosOperationalSummary,
  listLocations,
  listOpenPosShifts,
} from "../data/commerce";
import type { Location, PosOrder, PosReport, Shift } from "../domain/commerce";
import { dateKey, dateTime, rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import SalesChart from "../components/SalesChart.vue";
import "../commerce-management.css";
const session = useSession(),
  task = useTask(),
  locations = ref<Location[]>([]),
  orders = ref<PosOrder[]>([]),
  shifts = ref<Shift[]>([]),
  report = ref<PosReport>();
const operational = ref({ processing: 0, done: 0, overdue: 0, unpaid: 0 });
const period = ref<"today" | "week" | "month">("today"),
  outletId = ref(""),
  loadedOutlet = ref(""),
  loadedPeriod = ref(""),
  loadedFrom = ref(""),
  loadedTo = ref("");
const outlets = computed(() =>
  locations.value.filter((l) => l.kind === "outlet"),
);
const processing = computed(() => operational.value.processing);
const ready = computed(() => operational.value.done);
const overdue = computed(() => operational.value.overdue);
const unpaid = computed(() => operational.value.unpaid);
const openShifts = computed(() =>
  shifts.value.filter((s) => s.status === "open"),
);
const salesDays = computed(() => {
  if (!report.value || loadedFrom.value === loadedTo.value) return [];
  const found = new Map(report.value.daily.map((d) => [d.date, d])),
    days: { date: string; value: number; count: number }[] = [];
  const end = Date.parse(loadedTo.value + "T12:00:00+07:00");
  for (
    let time = Date.parse(loadedFrom.value + "T12:00:00+07:00");
    time <= end;
    time += 86400000
  ) {
    const date = dateKey(time);
    days.push(found.get(date) || { date, value: 0, count: 0 });
  }
  return days;
});
const periodLabels = {
  today: "Hari ini",
  week: "7 hari terakhir",
  month: "Bulan ini",
};
const statsLink = (query: Record<string, string>) => ({
  path: "/orders",
  query: {
    ...query,
    ...(loadedOutlet.value ? { outletId: loadedOutlet.value } : {}),
  },
});
const newOrderLink = computed(() => ({
  path: "/orders/new",
  query: outletId.value ? { outletId: outletId.value } : {},
}));
const quickLinks = computed(() => [
  { to: "/orders", label: "Transaksi", icon: ClipboardList },
  { to: "/customers", label: "Pelanggan", icon: Users },
  { to: "/shifts", label: "Shift kasir", icon: Wallet },
  ...(session.owner
    ? [
        { to: "/catalog", label: "Katalog", icon: Layers },
        { to: "/locations", label: "Outlet", icon: Store },
        { to: "/reports", label: "Laporan", icon: ChartNoAxesCombined },
      ]
    : [{ to: "/printer", label: "Printer", icon: Printer }]),
]);
async function load(initial = false) {
  await task.run(async () => {
    const selected = outletId.value,
      chosenPeriod = period.value,
      today = dateKey();
    const from =
      chosenPeriod === "month"
        ? today.slice(0, 7) + "-01"
        : chosenPeriod === "week"
          ? dateKey(Date.parse(today + "T12:00:00+07:00") - 6 * 86400000)
          : today;
    const [locationData, orderData, shiftData, reportData] = await Promise.all([
      initial || !locations.value.length
        ? listLocations()
        : Promise.resolve(locations.value),
      getPosOperationalSummary(selected || undefined),
      listOpenPosShifts(selected || undefined),
      session.owner
        ? getPosReport(from, today, selected || undefined)
        : Promise.resolve(undefined),
    ]);
    locations.value = locationData;
    operational.value = orderData;
    orders.value = orderData.recent;
    shifts.value = shiftData;
    report.value = reportData;
    loadedOutlet.value = selected;
    loadedPeriod.value = periodLabels[chosenPeriod];
    loadedFrom.value = from;
    loadedTo.value = today;
  });
}
function choosePeriod(value: typeof period.value) {
  period.value = value;
  void load();
}
function status(o: PosOrder) {
  return o.cancelled
    ? "Dibatalkan"
    : o.collected
      ? "Diambil"
      : o.status === "done"
        ? "Selesai"
        : "Diproses";
}
onMounted(() => {
  void load(true);
});
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Halo, {{ session.member?.name.split(" ")[0] || "tim" }}</h1>
        <p>Ini kondisi toko Anda saat ini.</p>
      </div>
      <RouterLink :to="newOrderLink" class="button"
        ><Plus :size="18" />Buat order</RouterLink
      >
    </header>
    <div class="ws-toolbar">
      <div
        v-if="session.owner"
        class="cm-tabs cm-period-tabs"
        role="group"
        aria-label="Periode ringkasan"
      >
        <button
          v-for="(label, key) in periodLabels"
          :key="key"
          type="button"
          :title="label"
          :aria-pressed="period === key"
          :disabled="task.busy.value"
          @click="choosePeriod(key)"
        >
          {{ key === "week" ? "7 hari" : label }}
        </button>
      </div>
      <select
        v-model="outletId"
        aria-label="Outlet"
        :disabled="task.busy.value"
        @change="load()"
      >
        <option value="">Semua outlet</option>
        <option v-for="o in outlets" :key="o.id" :value="o.id">
          {{ o.name }}{{ o.active ? "" : " · Nonaktif" }}
        </option>
      </select>
      <button
        type="button"
        class="icon-button"
        aria-label="Perbarui ringkasan"
        :disabled="task.busy.value"
        @click="load()"
      >
        <RefreshCw :size="18" />
      </button>
    </div>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      @retry="load(true)"
    >
      <section aria-label="Antrean semua tanggal">
        <div class="ws-queue">
          <RouterLink :to="statsLink({ status: 'processing' })"
            ><span class="ws-queue-label"
              >Diproses<ClipboardList :size="18" /></span
            ><strong>{{ processing }}</strong
            ><small>order sedang dikerjakan</small></RouterLink
          ><RouterLink :to="statsLink({ status: 'done' })"
            ><span class="ws-queue-label"
              >Siap diambil<PackageCheck :size="18" /></span
            ><strong>{{ ready }}</strong
            ><small>menunggu pelanggan</small></RouterLink
          ><RouterLink
            :to="statsLink({ overdue: '1' })"
            :class="{ alert: overdue > 0 }"
            ><span class="ws-queue-label"
              >Lewat estimasi<Clock3 :size="18" /></span
            ><strong>{{ overdue }}</strong
            ><small>perlu didahulukan</small></RouterLink
          ><RouterLink :to="statsLink({ unpaid: '1' })"
            ><span class="ws-queue-label"
              >Belum lunas<Wallet :size="18" /></span
            ><strong>{{ unpaid }}</strong
            ><small>masih ada tagihan</small></RouterLink
          >
        </div>
      </section>
      <section
        v-if="session.owner && report"
        aria-label="Ringkasan keuangan"
        class="commerce-page"
      >
        <div class="ws-section-heading">
          <h2>Ringkasan {{ loadedPeriod.toLowerCase() }}</h2>
          <RouterLink
            :to="{
              path: '/reports',
              query: { from: loadedFrom, to: loadedTo, outletId: loadedOutlet },
            }"
            class="text-link"
            >Rincian <ArrowRight :size="16"
          /></RouterLink>
        </div>
        <div class="cm-summary">
          <article class="cm-primary-metric on-brand">
            <span class="cm-kicker">Nilai penjualan</span
            ><strong>{{ rupiah(report.orderValue) }}</strong
            ><small
              >{{ report.orderCount }} transaksi masuk · setelah diskon,
              termasuk ongkir</small
            >
          </article>
          <article>
            <span class="cm-kicker">Pengeluaran</span
            ><strong>{{ rupiah(report.expenseTotal) }}</strong
            ><small>Biaya yang dicatat pada periode ini</small>
          </article>
          <article>
            <span class="cm-kicker">Surplus kas</span
            ><strong>{{ rupiah(report.cashSurplus) }}</strong
            ><small>Penerimaan bersih dikurangi pengeluaran</small>
          </article>
        </div>
        <section v-if="salesDays.length" class="panel cm-panel">
          <div class="cm-panel-heading">
            <div>
              <h2>Penjualan harian</h2>
              <p>Berdasarkan tanggal order masuk, dalam rupiah.</p>
            </div>
          </div>
          <SalesChart
            v-if="report.orderCount"
            :days="salesDays"
            :label="
              'Penjualan harian, total ' + rupiah(report.orderValue)
            "
          />
          <p v-else class="cm-empty-inline">
            Belum ada penjualan pada periode ini.
          </p>
        </section>
        <section class="panel cm-panel">
          <dl class="cm-facts" style="border: 0; padding-top: 0">
            <div>
              <dt>Penerimaan bersih</dt>
              <dd>{{ rupiah(report.net) }}</dd>
            </div>
            <div>
              <dt>Harga pokok order</dt>
              <dd>{{ rupiah(report.costTotal) }}</dd>
            </div>
            <div>
              <dt>Estimasi laba kotor</dt>
              <dd>{{ rupiah(report.estimatedProfit) }}</dd>
            </div>
          </dl>
          <p class="field-help" style="margin-top: 16px">
            Estimasi laba kotor = nilai order − harga pokok tersimpan. Belum
            dikurangi pengeluaran, refund, atau koreksi. Penerimaan mengikuti
            tanggal pembayaran, bukan tanggal order.
          </p>
        </section>
      </section>
      <div class="cm-two-columns">
      <section class="panel cm-panel">
        <div class="cm-panel-heading">
          <div>
            <h2>Transaksi terbaru</h2>
          </div>
          <RouterLink to="/orders" class="text-link"
            >Lihat semua <ArrowRight :size="16"
          /></RouterLink>
        </div>
        <template v-if="orders.length"
          ><RouterLink
            v-for="o in orders.slice(0, 5)"
            :key="o.id"
            :to="'/orders/' + o.id"
            class="cm-record"
            ><span class="cm-record-icon"><ClipboardList :size="20" /></span>
            <div class="cm-record-copy">
              <h3>
                {{ o.customerName
                }}<span
                  class="badge"
                  :class="
                    o.cancelled
                      ? 'neutral'
                      : o.status === 'done'
                        ? 'green'
                        : 'neutral'
                  "
                  >{{ status(o) }}</span
                >
              </h3>
              <p>{{ o.outletName }} · {{ dateTime(o.createdAt) }}</p>
              <small
                >{{ o.lines.reduce((n, l) => n + l.quantity, 0) }} unit ·
                {{ o.lines.map((l) => l.name).join(", ") }}</small
              >
            </div>
            <div class="cm-record-price">
              <strong>{{ rupiah(o.total) }}</strong
              ><small>{{
                o.balance ? "Sisa " + rupiah(o.balance) : "Lunas"
              }}</small>
            </div></RouterLink
          ></template
        >
        <div v-else>
          <p class="cm-empty-inline">
            Belum ada transaksi pada outlet ini.
          </p>
          <RouterLink to="/orders/new" class="button secondary"
            ><Plus :size="17" />Buat transaksi pertama</RouterLink
          >
        </div>
      </section>
        <div class="ws-side">
        <section class="panel cm-panel">
          <div class="cm-panel-heading">
            <div>
              <h2>Shift aktif</h2>
            </div>
            <RouterLink to="/shifts" class="text-link"
              >Kelola <ArrowRight :size="16"
            /></RouterLink>
          </div>
          <template v-if="openShifts.length"
            ><article v-for="s in openShifts" :key="s.id" class="cm-record">
              <span class="cm-record-icon"><Wallet :size="21" /></span>
              <div class="cm-record-copy">
                <h3>
                  {{ s.outletName }}<span class="badge green">Terbuka</span>
                </h3>
                <p>Sejak {{ dateTime(s.openedAt) }}</p>
                <small
                  >Awal {{ rupiah(s.openingCash) }} · Masuk
                  {{ rupiah(s.cashIn) }} · Keluar {{ rupiah(s.cashOut) }}</small
                >
              </div>
              <div class="cm-record-price">
                <strong>{{
                  rupiah(s.openingCash + s.cashIn - s.cashOut)
                }}</strong
                ><small>Seharusnya di laci</small>
              </div>
            </article></template
          >
          <div v-else>
            <p class="cm-empty-inline">
              Belum ada shift terbuka. Buka shift sebelum menerima pembayaran
              tunai.
            </p>
            <RouterLink to="/shifts" class="button secondary"
              >Buka kasir <ArrowRight :size="16"
            /></RouterLink>
          </div>
        </section>
        <section class="panel cm-panel">
          <div class="cm-panel-heading">
            <div>
              <h2>Akses cepat</h2>
            </div>
          </div>
          <nav class="cm-quick-links" aria-label="Akses cepat">
            <RouterLink v-for="link in quickLinks" :key="link.to" :to="link.to"
              ><component :is="link.icon" :size="21" />{{
                link.label
              }}</RouterLink
            >
          </nav>
        </section>
      </div>
      </div>
    </AsyncState>
    <p class="cm-note">
      <Info :size="17" /><span>Ringkasan usaha menggunakan waktu Asia/Jakarta.</span>
    </p>
  </div>
</template>
