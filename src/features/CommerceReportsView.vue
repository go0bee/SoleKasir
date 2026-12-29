<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  Download,
  Plus,
  Info,
  ArrowRight,
} from "lucide-vue-next";
import {
  getPosReport,
  getPosReportRows,
  listLocations,
} from "../data/commerce";
import {
  expenseCategoryName,
  methodLabels,
} from "../domain/commerce";
import { channelLabels } from "../domain/commerce";
import type {
  Location,
  PosMethod,
  PosReport,
  PosReportRows,
} from "../domain/commerce";
import { csv, dateKey, dateTime, rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { downloadCsv, useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import SalesChart from "../components/SalesChart.vue";
import "../commerce-management.css";
const route = useRoute(),
  session = useSession(),
  task = useTask(),
  rowsTask = useTask();
const queryDate = (key: string, fallback: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(String(route.query[key] || ""))
    ? String(route.query[key])
    : fallback;
const from = ref(queryDate("from", dateKey().slice(0, 7) + "-01")),
  to = ref(queryDate("to", dateKey())),
  outletId = ref(String(route.query.outletId || ""));
const report = ref<PosReport>(),
  rows = ref<PosReportRows>(),
  locations = ref<Location[]>([]),
  loaded = reactive({
    from: "",
    to: "",
    outletId: "",
    outletName: "Semua outlet",
  }),
  tab = ref<"sales" | "finance" | "operations">("sales"),
  month = ref(dateKey().slice(0, 7));
const outlets = computed(() =>
  locations.value.filter((l) => l.kind === "outlet"),
);
const maxPopular = computed(() =>
  Math.max(1, ...(report.value?.popular.map((c) => c.count) || [])),
);
const maxChannel = computed(() =>
  Math.max(1, ...(report.value?.channels.map((c) => c.count) || [])),
);
const maxMethod = computed(() =>
  Math.max(1, ...(report.value?.methods.map((c) => Math.abs(c.amount)) || [])),
);
const maxCategory = computed(() =>
  Math.max(1, ...(report.value?.categories.map((c) => c.amount) || [])),
);
const chart = computed(() => {
  if (!report.value || !loaded.from) return [];
  const end = Date.parse(loaded.to + "T12:00:00+07:00"),
    start = Math.max(
      Date.parse(loaded.from + "T12:00:00+07:00"),
      end - 30 * 86400000,
    );
  const lookup = new Map(report.value.daily.map((d) => [d.date, d]));
  const values: { date: string; value: number; count: number }[] = [];
  for (let time = start; time <= end; time += 86400000) {
    const date = dateKey(time);
    values.push(lookup.get(date) || { date, value: 0, count: 0 });
  }
  return values;
});
const chartIsLimited = computed(
  () => Date.parse(loaded.to) - Date.parse(loaded.from) > 30 * 86400000,
);
const calendar = computed(() => {
  if (!/^\d{4}-\d{2}$/.test(month.value)) return [];
  const year = Number(month.value.slice(0, 4)),
    m = Number(month.value.slice(5, 7));
  const total = new Date(Date.UTC(year, m, 0)).getUTCDate(),
    offset = (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7;
  const lookup = new Map(report.value?.daily.map((d) => [d.date, d]) || []);
  return [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: total }, (_, i) => {
      const date = month.value + "-" + String(i + 1).padStart(2, "0");
      return {
        date,
        day: i + 1,
        count: lookup.get(date)?.count || 0,
        value: lookup.get(date)?.value || 0,
        inRange: date >= loaded.from && date <= loaded.to,
      };
    }),
  ];
});
const averageDay = computed(() =>
  report.value
    ? Math.round(
        report.value.orderValue /
          Math.max(
            1,
            (Date.parse(loaded.to) - Date.parse(loaded.from)) / 86400000 + 1,
          ),
      )
    : 0,
);
function methodName(method: string) {
  return methodLabels[method as PosMethod] || method;
}
async function load(initial = false) {
  if (!session.owner) return;
  await task.run(async () => {
    if (!from.value || !to.value || from.value > to.value)
      throw new Error("Tanggal akhir harus sama atau setelah tanggal mulai.");
    const selection = {
      from: from.value,
      to: to.value,
      outletId: outletId.value,
    };
    const [locationData, data] = await Promise.all([
      initial || !locations.value.length
        ? listLocations()
        : Promise.resolve(locations.value),
      getPosReport(
        selection.from,
        selection.to,
        selection.outletId || undefined,
      ),
    ]);
    locations.value = locationData;
    report.value = data;
    rows.value = undefined;
    Object.assign(loaded, selection, {
      outletName:
        locationData.find((l) => l.id === selection.outletId)?.name ||
        "Semua outlet",
    });
    month.value = selection.from.slice(0, 7);
  });
  if (tab.value !== "sales") await loadRows();
}
/** Catatan satu per satu bisa banyak, jadi baru dibaca saat dibutuhkan. */
async function loadRows() {
  if (!report.value || rows.value) return;
  await rowsTask.run(async () => {
    const { from, to, outletId } = loaded;
    rows.value = await getPosReportRows(from, to, outletId || undefined);
  });
}
watch(tab, (value) => {
  if (value !== "sales") void loadRows();
});
async function exportCsv() {
  await loadRows();
  if (!report.value || !rows.value) return;
  const r = report.value,
    records = rows.value;
  const table: (string | number)[][] = [
    [
      "Laporan transaksi baru",
      loaded.from,
      loaded.to,
      loaded.outletName,
      "Asia/Jakarta",
    ],
    ["Metrik", "Nilai"],
    ["Jumlah nota aktif", r.orderCount],
    ["Unit layanan", r.itemCount],
    ["Produk terjual", r.productCount],
    ["Nilai penjualan setelah diskon dan ongkir", r.orderValue],
    ["Harga pokok order", r.costTotal],
    ["Estimasi laba kotor (nilai order - harga pokok)", r.estimatedProfit],
    ["Penerimaan", r.receipts],
    ["Refund", r.refunds],
    ["Koreksi pembayaran", r.corrections],
    ["Penerimaan bersih", r.net],
    ["Pengeluaran", r.expenseTotal],
    ["Surplus kas", r.cashSurplus],
    ["Tagihan order periode", r.balance],
    [],
    [
      "Nota",
      "Tanggal masuk WIB",
      "Pelanggan",
      "Outlet",
      "Nilai order",
      "Diskon",
      "Harga pokok",
      "Dibayar bersih",
      "Sisa",
      "Status",
      "Diambil",
      "Batal",
    ],
  ];
  records.orders.forEach((o) =>
    table.push([
      o.number,
      dateTime(o.createdAt),
      o.customerName,
      o.outletName,
      o.total,
      o.discount,
      o.costTotal,
      o.paid,
      o.balance,
      o.status === "done" ? "Selesai" : "Diproses",
      o.collected ? "Ya" : "Tidak",
      o.cancelled ? "Ya" : "Tidak",
    ]),
  );
  table.push(
    [],
    [
      "Pembayaran ID",
      "Order ID",
      "Tanggal WIB",
      "Jenis",
      "Metode",
      "Nominal",
      "Diserahkan",
      "Kembalian",
      "Shift ID",
      "Alasan",
      "Referensi",
    ],
  );
  records.payments.forEach((p) =>
    table.push([
      p.id,
      p.orderId,
      dateTime(p.createdAt),
      p.kind,
      methodName(p.method),
      p.amount,
      p.tendered,
      p.change,
      p.shiftId,
      p.reason,
      p.refId,
    ]),
  );
  table.push(
    [],
    [
      "Pengeluaran ID",
      "Tanggal WIB",
      "Deskripsi",
      "Kategori",
      "Nominal",
      "Metode",
      "Outlet",
    ],
  );
  records.expenses.forEach((e) =>
    table.push([
      e.id,
      dateTime(e.createdAt),
      e.description,
      expenseCategoryName(e.category),
      e.amount,
      methodName(e.method),
      e.outletName,
    ]),
  );
  table.push([], ["Tanggal order WIB", "Nilai penjualan", "Jumlah nota"]);
  r.daily.forEach((d) => table.push([d.date, d.value, d.count]));
  table.push([], ["Jalur pesanan", "Jumlah nota"]);
  r.channels.forEach((c) =>
    table.push([channelLabels[c.channel] || c.channel, c.count]),
  );
  table.push([], ["Layanan / produk", "Unit"]);
  r.popular.forEach((p) => table.push([p.name, p.count]));
  table.push([], ["Kategori pengeluaran", "Nominal"]);
  r.categories.forEach((c) =>
    table.push([expenseCategoryName(c.category), c.amount]),
  );
  table.push([], ["Metode", "Penerimaan bersih"]);
  r.methods.forEach((m) => table.push([methodName(m.method), m.amount]));
  downloadCsv(csv(table), `laporan-${loaded.from}-${loaded.to}.csv`);
}
onMounted(() => {
  void load(true);
});
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Laporan usaha</h1>
        <p>Penjualan, arus uang, dan operasional per outlet.</p>
      </div>
      <div class="inline-actions">
        <button
          class="button secondary"
          :disabled="!report || task.busy.value || rowsTask.busy.value"
          @click="exportCsv"
        >
          <Download :size="17" />{{
            rowsTask.busy.value ? "Membaca catatan…" : "Ekspor CSV"
          }}</button
        ><RouterLink to="/expenses?baru=1" class="button"
          ><Plus :size="17" />Pengeluaran</RouterLink
        >
      </div>
    </header>
    <section class="panel cm-panel">
      <form class="cm-toolbar" @submit.prevent="load()">
        <label
          >Dari tanggal<input
            v-model="from"
            type="date"
            required
            :max="to || undefined"
            :disabled="task.busy.value" /></label
        ><label
          >Sampai tanggal<input
            v-model="to"
            type="date"
            required
            :min="from || undefined"
            :disabled="task.busy.value" /></label
        ><label
          >Outlet<select v-model="outletId" :disabled="task.busy.value">
            <option value="">Semua outlet</option>
            <option v-for="o in outlets" :key="o.id" :value="o.id">
              {{ o.name }}{{ o.active ? "" : " · Nonaktif" }}
            </option>
          </select></label
        ><button class="button secondary" :disabled="task.busy.value">
          Tampilkan
        </button>
      </form>
    </section>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      @retry="load(true)"
    >
      <template v-if="report">
        <p v-if="rowsTask.error.value" class="notice" role="alert">
          Rincian belum bisa dibaca. {{ rowsTask.error.value }}
          <button type="button" class="text-link" @click="loadRows">
            Coba lagi
          </button>
        </p>
        <div class="cm-panel-heading" style="margin-bottom: -8px">
          <div>
            <span class="cm-kicker"
              >{{ loaded.outletName }} · {{ loaded.from }} —
              {{ loaded.to }}</span
            >
            <h2>Ringkasan transaksi baru</h2>
          </div>
          <div class="cm-tabs" role="tablist" aria-label="Bagian laporan">
            <button
              role="tab"
              :aria-selected="tab === 'sales'"
              @click="tab = 'sales'"
            >
              Penjualan</button
            ><button
              role="tab"
              :aria-selected="tab === 'finance'"
              @click="tab = 'finance'"
            >
              Keuangan</button
            ><button
              role="tab"
              :aria-selected="tab === 'operations'"
              @click="tab = 'operations'"
            >
              Operasional
            </button>
          </div>
        </div>
        <template v-if="tab === 'sales'">
          <div class="cm-summary">
            <article class="cm-primary-metric">
              <span class="cm-kicker">Nilai penjualan</span
              ><strong>{{ rupiah(report.orderValue) }}</strong
              ><small
                >Setelah diskon, termasuk ongkir · order yang tidak
                dibatalkan</small
              >
            </article>
            <article>
              <span class="cm-kicker">Total nota</span
              ><strong>{{ report.orderCount }}</strong
              ><small
                >{{ report.itemCount }} unit layanan ·
                {{ report.productCount }} produk terjual</small
              >
            </article>
            <article>
              <span class="cm-kicker">Rata-rata harian</span
              ><strong>{{ rupiah(averageDay) }}</strong
              ><small>Dibagi seluruh hari pada periode terpilih</small>
            </article>
          </div>
          <section class="panel cm-panel">
            <div class="cm-panel-heading">
              <div>
                <h2>Nilai order harian</h2>
                <p>
                  {{
                    chartIsLimited
                      ? "Grafik menampilkan 31 hari terakhir pada periode terpilih. CSV mencakup seluruh periode."
                      : "Berdasarkan tanggal order masuk, dalam rupiah."
                  }}
                </p>
              </div>
            </div>
            <SalesChart
              v-if="report.orderCount"
              :days="chart"
              :label="
                'Nilai penjualan harian ' +
                chart[0]?.date +
                ' sampai ' +
                chart[chart.length - 1]?.date +
                ', total periode ' +
                rupiah(report.orderValue)
              "
            />
            <p v-else class="cm-empty-inline">
              Belum ada penjualan pada periode ini.
            </p>
            <details v-if="report.orderCount" class="cm-chart-data">
              <summary>Lihat angka harian pada grafik</summary>
              <div class="cm-table-scroll">
                <table class="cm-table">
                  <thead>
                    <tr>
                      <th>Tanggal WIB</th>
                      <th class="cm-number">Nota</th>
                      <th class="cm-number">Nilai penjualan</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="d in chart" :key="d.date">
                      <td>{{ d.date }}</td>
                      <td class="cm-number">{{ d.count }}</td>
                      <td class="cm-number">{{ rupiah(d.value) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </details>
          </section>
          <div class="cm-two-columns">
            <section class="panel cm-panel">
              <div class="cm-panel-heading">
                <div>
                  <h2>Jalur transaksi</h2>
                </div>
              </div>
              <div v-if="report.channels.length" class="cm-bar-list">
                <div v-for="c in report.channels" :key="c.channel">
                  <div class="cm-bar-label">
                    <span>{{ channelLabels[c.channel] }}</span
                    ><strong>{{ c.count }} nota</strong>
                  </div>
                  <div class="cm-bar-track">
                    <span
                      :style="{ width: (c.count / maxChannel) * 100 + '%' }"
                    />
                  </div>
                </div>
              </div>
              <p v-else class="cm-empty-inline">
                Belum ada jalur transaksi tercatat.
              </p>
            </section>
            <section class="panel cm-panel">
              <div class="cm-panel-heading">
                <div>
                  <h2>Layanan & produk populer</h2>
                </div>
              </div>
              <div v-if="report.popular.length" class="cm-bar-list">
                <div v-for="p in report.popular.slice(0, 8)" :key="p.name">
                  <div class="cm-bar-label">
                    <span>{{ p.name }}</span
                    ><strong>{{ p.count }} unit</strong>
                  </div>
                  <div class="cm-bar-track">
                    <span
                      :style="{ width: (p.count / maxPopular) * 100 + '%' }"
                    />
                  </div>
                </div>
              </div>
              <p v-else class="cm-empty-inline">
                Belum ada layanan atau produk terjual.
              </p>
            </section>
          </div>
          <section class="panel cm-panel">
            <div class="cm-panel-heading">
              <div>
                <h2>Kalender transaksi</h2>
                <p>
                  Jumlah nota menurut tanggal masuk. Tanda — berada di luar
                  periode.
                </p>
              </div>
              <label
                >Bulan<input
                  v-model="month"
                  type="month"
                  :min="loaded.from.slice(0, 7)"
                  :max="loaded.to.slice(0, 7)"
              /></label>
            </div>
            <div class="cm-calendar">
              <span
                v-for="d in ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']"
                :key="d"
                class="cm-calendar-head"
                >{{ d }}</span
              ><template v-for="(d, i) in calendar" :key="i"
                ><div
                  v-if="d"
                  class="cm-calendar-day"
                  :class="{ 'has-orders': d.count > 0 }"
                  :title="
                    d.inRange
                      ? d.date + ' · ' + rupiah(d.value)
                      : 'Di luar periode terpilih'
                  "
                >
                  <strong>{{ d.day }}</strong
                  ><small>{{ d.inRange ? d.count + " nota" : "—" }}</small
                  ><small v-if="d.inRange && d.value">{{
                    new Intl.NumberFormat("id-ID", {
                      notation: "compact",
                      maximumFractionDigits: 1,
                    }).format(d.value)
                  }}</small>
                </div>
                <div v-else class="cm-calendar-empty"
              /></template>
            </div>
          </section>
        </template>
        <template v-else-if="tab === 'finance'">
          <div class="cm-summary">
            <article class="cm-primary-metric">
              <span class="cm-kicker">Penerimaan bersih</span
              ><strong>{{ rupiah(report.net) }}</strong
              ><small>Pembayaran − refund − koreksi</small>
            </article>
            <article>
              <span class="cm-kicker">Pengeluaran</span
              ><strong>{{ rupiah(report.expenseTotal) }}</strong
              ><small>Biaya yang dicatat pada periode ini</small>
            </article>
            <article>
              <span class="cm-kicker">Surplus kas</span
              ><strong>{{ rupiah(report.cashSurplus) }}</strong
              ><small>Penerimaan bersih − pengeluaran</small>
            </article>
          </div>
          <div class="cm-two-columns">
            <section class="panel cm-panel">
              <div class="cm-panel-heading">
                <div>
                  <h2>Penerimaan & pengeluaran</h2>
                </div>
              </div>
              <dl class="cm-money-list">
                <div>
                  <dt>Pembayaran masuk</dt>
                  <dd>{{ rupiah(report.receipts) }}</dd>
                </div>
                <div>
                  <dt>Refund</dt>
                  <dd>− {{ rupiah(report.refunds) }}</dd>
                </div>
                <div>
                  <dt>Koreksi pembayaran</dt>
                  <dd>− {{ rupiah(report.corrections) }}</dd>
                </div>
                <div>
                  <dt>Pengeluaran</dt>
                  <dd>− {{ rupiah(report.expenseTotal) }}</dd>
                </div>
                <div class="cm-total">
                  <dt>Surplus kas</dt>
                  <dd>{{ rupiah(report.cashSurplus) }}</dd>
                </div>
              </dl>
              <p class="field-help" style="margin-top: 16px">
                Arus uang mengikuti tanggal pencatatan, termasuk pembayaran
                untuk order dari periode lain. Surplus mencakup semua metode,
                bukan hanya uang tunai di laci.
              </p>
            </section>
            <section class="panel cm-panel">
              <div class="cm-panel-heading">
                <div>
                  <h2>Metode pembayaran</h2>
                  <p>Penerimaan bersih setelah refund dan koreksi.</p>
                </div>
              </div>
              <div v-if="report.methods.length" class="cm-bar-list">
                <div v-for="m in report.methods" :key="m.method">
                  <div class="cm-bar-label">
                    <span>{{ methodName(m.method) }}</span
                    ><strong>{{ rupiah(m.amount) }}</strong>
                  </div>
                  <div class="cm-bar-track">
                    <span
                      :style="{
                        width: (Math.abs(m.amount) / maxMethod) * 100 + '%',
                        background: m.amount < 0 ? 'var(--destructive)' : undefined,
                      }"
                    />
                  </div>
                </div>
              </div>
              <p v-else class="cm-empty-inline">
                Belum ada pembayaran pada periode ini.
              </p>
            </section>
          </div>
          <section class="panel cm-panel">
            <div class="cm-panel-heading">
              <div>
                <h2>Estimasi laba kotor</h2>
              </div>
            </div>
            <dl class="cm-facts" style="border: 0; padding-top: 0">
              <div>
                <dt>Nilai order periode</dt>
                <dd>{{ rupiah(report.orderValue) }}</dd>
              </div>
              <div>
                <dt>Harga pokok tersimpan</dt>
                <dd>{{ rupiah(report.costTotal) }}</dd>
              </div>
              <div>
                <dt>Estimasi laba kotor</dt>
                <dd>{{ rupiah(report.estimatedProfit) }}</dd>
              </div>
            </dl>
            <p class="field-help" style="margin-top: 18px">
              Nilai order dikurangi harga pokok layanan, paket, dan produk yang
              tersimpan saat order dibuat. Belum dikurangi pengeluaran, refund,
              atau koreksi. Biaya yang belum diisi membuat estimasi terlalu
              tinggi; ini bukan laba bersih akuntansi.
            </p>
          </section>
          <section class="panel cm-panel">
            <div class="cm-panel-heading">
              <div>
                <h2>Rincian pengeluaran</h2>
              </div>
              <span class="badge neutral"
                >{{ rows ? rows.expenses.length + " catatan" : "…" }}</span
              >
            </div>
            <div
              v-if="report.categories.length"
              class="cm-bar-list"
              style="margin-bottom: 22px"
            >
              <div v-for="c in report.categories" :key="c.category">
                <div class="cm-bar-label">
                  <span>{{ expenseCategoryName(c.category) }}</span
                  ><strong>{{ rupiah(c.amount) }}</strong>
                </div>
                <div class="cm-bar-track">
                  <span
                    :style="{ width: (c.amount / maxCategory) * 100 + '%' }"
                  />
                </div>
              </div>
            </div>
            <p v-if="!rows" class="cm-empty-inline">Memuat rincian…</p>
            <div v-else-if="rows.expenses.length" class="cm-table-scroll">
              <table class="cm-table">
                <thead>
                  <tr>
                    <th>Tanggal WIB</th>
                    <th>Keperluan</th>
                    <th>Outlet / metode</th>
                    <th class="cm-number">Nominal</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="e in rows.expenses" :key="e.id">
                    <td>{{ dateTime(e.createdAt) }}</td>
                    <td>
                      {{ e.description
                      }}<small>{{ expenseCategoryName(e.category) }}</small>
                    </td>
                    <td>
                      {{ e.outletName }}<small>{{ methodName(e.method) }}</small>
                    </td>
                    <td class="cm-number">{{ rupiah(e.amount) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="cm-empty-inline">
              Belum ada pengeluaran pada periode ini.
            </p>
          </section>
        </template>
        <template v-else>
          <section class="panel cm-panel">
            <div class="cm-panel-heading">
              <div>
                <h2>Progres operasional</h2>
                <p>
                  Status saat laporan dimuat, untuk order yang masuk pada
                  periode terpilih.
                </p>
              </div>
            </div>
            <div class="cm-ops">
              <article>
                <span>Dalam proses</span
                ><strong>{{ report.processingCount }}</strong>
              </article>
              <article>
                <span>Selesai, belum diambil</span
                ><strong>{{ report.doneCount }}</strong>
              </article>
              <article>
                <span>Sudah diambil</span
                ><strong>{{ report.collectedCount }}</strong>
              </article>
              <article>
                <span>Lewat estimasi</span
                ><strong>{{ report.overdueCount }}</strong>
              </article>
            </div>
            <dl class="cm-facts" style="margin-top: 22px">
              <div>
                <dt>Unit layanan</dt>
                <dd>{{ report.itemCount }}</dd>
              </div>
              <div>
                <dt>Produk terjual</dt>
                <dd>{{ report.productCount }}</dd>
              </div>
              <div>
                <dt>Sisa tagihan order periode</dt>
                <dd>{{ rupiah(report.balance) }}</dd>
              </div>
            </dl>
          </section>
          <section class="panel cm-panel">
            <div class="cm-panel-heading">
              <div>
                <h2>Transaksi periode ini</h2>
                <p>
                  {{ report.cancelledCount }} order
                  dibatalkan, dikecualikan dari nilai penjualan.
                </p>
              </div>
            </div>
            <p v-if="!rows" class="cm-empty-inline">Memuat rincian…</p>
            <div v-else-if="rows.orders.length" class="cm-table-scroll">
              <table class="cm-table">
                <thead>
                  <tr>
                    <th>Pelanggan</th>
                    <th>Masuk / estimasi WIB</th>
                    <th>Status</th>
                    <th class="cm-number">Nilai</th>
                    <th class="cm-number">Sisa</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="o in rows.orders" :key="o.id">
                    <td>
                      <RouterLink :to="'/orders/' + o.id" class="text-link"
                        >{{ o.customerName
                        }}<ArrowRight :size="14" /></RouterLink
                      ><small>{{ o.outletName }}</small>
                    </td>
                    <td>
                      {{ dateTime(o.createdAt)
                      }}<small>{{ dateTime(o.dueAt) }}</small>
                    </td>
                    <td>
                      {{
                        o.cancelled
                          ? "Dibatalkan"
                          : o.collected
                            ? "Diambil"
                            : o.status === "done"
                              ? "Selesai"
                              : "Diproses"
                      }}
                    </td>
                    <td class="cm-number">{{ rupiah(o.total) }}</td>
                    <td class="cm-number">{{ rupiah(o.balance) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else class="cm-empty-inline">
              Belum ada transaksi pada periode ini.
            </p>
          </section>
        </template>
      </template>
    </AsyncState>
    <p class="cm-note">
      <Info :size="17" /><span>Seluruh tanggal laporan menggunakan waktu Asia/Jakarta.</span>
    </p>
  </div>
</template>
