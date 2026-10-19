<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useRoute } from "vue-router";
import {
  Download,
  Plus,
  Info,
  ArrowRight,
  ChartNoAxesCombined,
} from "lucide-vue-next";
import {
  getPosReport,
  listLocations,
  recordPosExpense,
} from "../data/commerce";
import {
  channelLabels,
  methodLabels,
  paymentMethods,
} from "../domain/commerce";
import type { Location, PosMethod, PosReport } from "../domain/commerce";
import { csv, dateKey, dateTime, rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { downloadCsv, useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import "../commerce-management.css";
const route = useRoute(),
  session = useSession(),
  task = useTask(),
  expenseTask = useTask();
const queryDate = (key: string, fallback: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(String(route.query[key] || ""))
    ? String(route.query[key])
    : fallback;
const from = ref(queryDate("from", dateKey().slice(0, 7) + "-01")),
  to = ref(queryDate("to", dateKey())),
  outletId = ref(String(route.query.outletId || ""));
const report = ref<PosReport>(),
  locations = ref<Location[]>([]),
  loaded = reactive({
    from: "",
    to: "",
    outletId: "",
    outletName: "Semua outlet",
  }),
  tab = ref<"sales" | "finance" | "operations">("sales"),
  month = ref(dateKey().slice(0, 7));
const expenseOpen = ref(false),
  confirmExpense = ref(false),
  expenseId = ref(crypto.randomUUID());
const expense = reactive<{
  description: string;
  amount: number;
  method: PosMethod;
  outletId: string;
}>({ description: "", amount: 0, method: "tunai", outletId: "" });
const outlets = computed(() =>
  locations.value.filter((l) => l.kind === "outlet"),
);
const activeOutlets = computed(() => outlets.value.filter((o) => o.active));
const maxChannel = computed(() =>
  Math.max(1, ...(report.value?.channels.map((c) => c.count) || [])),
);
const maxPopular = computed(() =>
  Math.max(1, ...(report.value?.popular.map((c) => c.count) || [])),
);
const maxMethod = computed(() =>
  Math.max(1, ...(report.value?.methods.map((c) => Math.abs(c.amount)) || [])),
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
const chartMax = computed(() =>
  Math.max(1, ...chart.value.map((d) => d.value)),
);
const chartIsLimited = computed(
  () => Date.parse(loaded.to) - Date.parse(loaded.from) > 30 * 86400000,
);
function isChartDateLabeled(index: number) {
  const length = chart.value.length,
    last = length - 1;
  if (length <= 7) return true;
  const interval = length <= 14 ? 2 : length <= 23 ? 3 : 5;
  return (
    index === 0 ||
    index === last ||
    (index % interval === 0 && index < last - 1)
  );
}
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
const operationCounts = computed(() => {
  const rows = report.value?.orders.filter((o) => !o.cancelled) || [];
  return {
    processing: rows.filter((o) => !o.collected && o.status === "processing")
      .length,
    done: rows.filter((o) => !o.collected && o.status === "done").length,
    collected: rows.filter((o) => o.collected).length,
    overdue: rows.filter(
      (o) =>
        !o.collected &&
        o.status === "processing" &&
        o.dueAt.toMillis() < Date.now(),
    ).length,
  };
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
function channelName(channel: string) {
  return channelLabels[channel as keyof typeof channelLabels] || channel;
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
    Object.assign(loaded, selection, {
      outletName:
        locationData.find((l) => l.id === selection.outletId)?.name ||
        "Semua outlet",
    });
    month.value = selection.from.slice(0, 7);
  });
}
function openExpense() {
  expenseOpen.value = true;
  confirmExpense.value = false;
  expenseId.value = crypto.randomUUID();
  Object.assign(expense, {
    description: "",
    amount: 0,
    method: "tunai",
    outletId: activeOutlets.value.some((o) => o.id === loaded.outletId)
      ? loaded.outletId
      : activeOutlets.value[0]?.id || "",
  });
  expenseTask.error.value = "";
  expenseTask.success.value = "";
}
async function saveExpense() {
  if (!confirmExpense.value) {
    confirmExpense.value = true;
    return;
  }
  const ok = await expenseTask.run(async () => {
    await recordPosExpense(
      { ...expense, description: expense.description.trim() },
      expenseId.value,
    );
    return true;
  }, "Pengeluaran dicatat untuk hari ini. Tampilkan periode hari ini untuk melihatnya di laporan.");
  if (ok) {
    expenseOpen.value = false;
    confirmExpense.value = false;
    await load();
  }
}
function exportCsv() {
  if (!report.value) return;
  const r = report.value;
  const rows: (string | number)[][] = [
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
      "Jalur",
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
  r.orders.forEach((o) =>
    rows.push([
      o.number,
      dateTime(o.createdAt),
      o.customerName,
      o.outletName,
      channelName(o.channel),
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
  rows.push(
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
      "Outlet ID",
      "Shift ID",
      "Petugas",
      "Alasan",
      "Referensi",
    ],
  );
  r.payments.forEach((p) =>
    rows.push([
      p.id,
      p.orderId,
      dateTime(p.createdAt),
      p.kind,
      methodName(p.method),
      p.amount,
      p.tendered,
      p.change,
      p.outletId,
      p.shiftId,
      p.createdBy,
      p.reason,
      p.refId,
    ]),
  );
  rows.push(
    [],
    [
      "Pengeluaran ID",
      "Tanggal WIB",
      "Deskripsi",
      "Nominal",
      "Metode",
      "Outlet ID",
      "Petugas",
    ],
  );
  r.expenses.forEach((e) =>
    rows.push([
      e.id,
      dateTime(e.createdAt),
      e.description,
      e.amount,
      methodName(e.method),
      e.outletId,
      e.createdBy,
    ]),
  );
  rows.push([], ["Tanggal order WIB", "Nilai penjualan", "Jumlah nota"]);
  r.daily.forEach((d) => rows.push([d.date, d.value, d.count]));
  rows.push([], ["Jalur pesanan", "Jumlah nota"]);
  r.channels.forEach((c) => rows.push([channelName(c.channel), c.count]));
  rows.push([], ["Layanan / produk", "Unit"]);
  r.popular.forEach((p) => rows.push([p.name, p.count]));
  rows.push([], ["Metode", "Penerimaan bersih"]);
  r.methods.forEach((m) => rows.push([methodName(m.method), m.amount]));
  downloadCsv(csv(rows), `laporan-${loaded.from}-${loaded.to}.csv`);
}
onMounted(() => {
  void load(true);
});
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <span class="eyebrow">ANGKA JELAS, KEPUTUSAN TERARAH</span>
        <h1>Laporan usaha</h1>
        <p>Penjualan, arus uang, dan operasional per outlet.</p>
      </div>
      <div class="inline-actions">
        <button
          class="button secondary"
          :disabled="!report || task.busy.value"
          @click="exportCsv"
        >
          <Download :size="17" />Ekspor CSV</button
        ><button
          class="button"
          :disabled="!session.online || !activeOutlets.length"
          @click="openExpense"
        >
          <Plus :size="17" />Pengeluaran
        </button>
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
    <p v-if="expenseTask.success.value" class="success-message" role="status">
      {{ expenseTask.success.value }}
    </p>
    <section v-if="expenseOpen" class="panel cm-panel cm-editor">
      <div class="cm-panel-heading">
        <div>
          <span class="cm-kicker">PENCATATAN MANUAL</span>
          <h2>Catat pengeluaran</h2>
          <p>Dicatat hari ini · {{ dateKey() }} · Asia/Jakarta</p>
        </div>
        <button
          class="button quiet"
          :disabled="expenseTask.busy.value"
          @click="expenseOpen = false"
        >
          Tutup
        </button>
      </div>
      <form @submit.prevent="saveExpense">
        <div class="form-grid">
          <label class="span-2"
            >Keperluan<input
              v-model="expense.description"
              maxlength="500"
              required
              placeholder="Contoh: Beli bahan pembersih"
              :disabled="confirmExpense" /></label
          ><label
            >Nominal (Rp)<input
              v-model.number="expense.amount"
              type="number"
              min="1"
              max="100000000"
              step="1"
              inputmode="numeric"
              required
              :disabled="confirmExpense" /></label
          ><label
            >Metode pembayaran<select
              v-model="expense.method"
              :disabled="confirmExpense"
            >
              <option
                v-for="m in paymentMethods"
                :key="m.value"
                :value="m.value"
              >
                {{ m.label }}
              </option>
            </select></label
          ><label class="span-2"
            >Outlet<select
              v-model="expense.outletId"
              required
              :disabled="confirmExpense"
            >
              <option value="" disabled>Pilih outlet</option>
              <option v-for="o in activeOutlets" :key="o.id" :value="o.id">
                {{ o.name }}
              </option>
            </select></label
          >
        </div>
        <p class="field-help" style="margin-top: 16px">
          Pengeluaran tunai memerlukan shift terbuka dan mengurangi uang laci
          outlet terpilih.
        </p>
        <div v-if="confirmExpense" class="cm-confirm" style="margin-top: 16px">
          <strong
            >Catat {{ rupiah(expense.amount) }} melalui
            {{ methodName(expense.method) }}?</strong
          >
          <p>
            {{ expense.description }} ·
            {{ outlets.find((o) => o.id === expense.outletId)?.name }}
          </p>
        </div>
        <p v-if="expenseTask.error.value" class="form-error" role="alert">
          {{ expenseTask.error.value }}
        </p>
        <div class="form-actions">
          <button
            v-if="confirmExpense"
            type="button"
            class="button secondary"
            :disabled="expenseTask.busy.value"
            @click="confirmExpense = false"
          >
            Periksa lagi</button
          ><button
            class="button"
            :disabled="!session.online || expenseTask.busy.value"
          >
            {{
              expenseTask.busy.value
                ? "Menyimpan…"
                : confirmExpense
                  ? "Ya, catat pengeluaran"
                  : "Periksa pengeluaran"
            }}
          </button>
        </div>
      </form>
    </section>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      @retry="load(true)"
    >
      <template v-if="report">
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
              <span class="cm-kicker">NILAI PENJUALAN</span
              ><strong>{{ rupiah(report.orderValue) }}</strong
              ><small
                >Setelah diskon, termasuk ongkir · order yang tidak
                dibatalkan</small
              >
            </article>
            <article>
              <span class="cm-kicker">TOTAL NOTA</span
              ><strong>{{ report.orderCount }}</strong
              ><small
                >{{ report.itemCount }} unit layanan ·
                {{ report.productCount }} produk terjual</small
              >
            </article>
            <article>
              <span class="cm-kicker">RATA-RATA HARIAN</span
              ><strong>{{ rupiah(averageDay) }}</strong
              ><small>Dibagi seluruh hari pada periode terpilih</small>
            </article>
          </div>
          <section class="panel cm-panel">
            <div class="cm-panel-heading">
              <div>
                <span class="cm-kicker">POLA PENJUALAN</span>
                <h2>Nilai order harian</h2>
                <p>
                  {{
                    chartIsLimited
                      ? "Grafik menampilkan 31 hari terakhir pada periode terpilih. CSV mencakup seluruh periode."
                      : "Berdasarkan tanggal order masuk, dalam rupiah."
                  }}
                </p>
              </div>
              <ChartNoAxesCombined :size="23" />
            </div>
            <div
              v-if="report.orderCount"
              class="cm-chart"
              role="img"
              :aria-label="
                'Nilai penjualan harian ' +
                chart[0]?.date +
                ' sampai ' +
                chart[chart.length - 1]?.date +
                ', total periode ' +
                rupiah(report.orderValue)
              "
            >
              <div
                v-for="(d, i) in chart"
                :key="d.date"
                class="cm-chart-day"
                :title="
                  d.date + ': ' + rupiah(d.value) + ' · ' + d.count + ' nota'
                "
              >
                <div class="cm-chart-bar-area">
                  <span
                    class="cm-chart-bar"
                    :style="{
                      height:
                        (d.value
                          ? Math.max(3, (d.value / chartMax) * 100)
                          : 0) + '%',
                    }"
                  />
                </div>
                <small
                  :class="{ 'cm-chart-date-hidden': !isChartDateLabeled(i) }"
                  aria-hidden="true"
                  >{{ d.date.slice(8) }}</small
                >
              </div>
            </div>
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
                  <span class="cm-kicker">PINTU MASUK PESANAN</span>
                  <h2>Jalur transaksi</h2>
                </div>
              </div>
              <div v-if="report.channels.length" class="cm-bar-list">
                <div v-for="c in report.channels" :key="c.channel">
                  <div class="cm-bar-label">
                    <span>{{ channelName(c.channel) }}</span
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
                  <span class="cm-kicker">PALING BANYAK DIPILIH</span>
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
                <span class="cm-kicker">RITME USAHA</span>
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
              <span class="cm-kicker">PENERIMAAN BERSIH</span
              ><strong>{{ rupiah(report.net) }}</strong
              ><small>Pembayaran − refund − koreksi</small>
            </article>
            <article>
              <span class="cm-kicker">PENGELUARAN</span
              ><strong>{{ rupiah(report.expenseTotal) }}</strong
              ><small>Biaya yang dicatat pada periode ini</small>
            </article>
            <article>
              <span class="cm-kicker">SURPLUS KAS</span
              ><strong>{{ rupiah(report.cashSurplus) }}</strong
              ><small>Penerimaan bersih − pengeluaran</small>
            </article>
          </div>
          <div class="cm-two-columns">
            <section class="panel cm-panel">
              <div class="cm-panel-heading">
                <div>
                  <span class="cm-kicker">ARUS UANG PERIODE INI</span>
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
                  <span class="cm-kicker">PENCATATAN MANUAL</span>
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
                        background: m.amount < 0 ? '#a45d37' : undefined,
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
                <span class="cm-kicker">DASAR BIAYA ORDER</span>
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
                <span class="cm-kicker">BIAYA USAHA</span>
                <h2>Rincian pengeluaran</h2>
              </div>
              <span class="badge neutral"
                >{{ report.expenses.length }} catatan</span
              >
            </div>
            <div v-if="report.expenses.length" class="cm-table-scroll">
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
                  <tr v-for="e in report.expenses" :key="e.id">
                    <td>{{ dateTime(e.createdAt) }}</td>
                    <td>{{ e.description }}</td>
                    <td>
                      {{
                        outlets.find((o) => o.id === e.outletId)?.name ||
                        e.outletId
                      }}<small>{{ methodName(e.method) }}</small>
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
                <span class="cm-kicker">KONDISI TERKINI ORDER PERIODE INI</span>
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
                ><strong>{{ operationCounts.processing }}</strong>
              </article>
              <article>
                <span>Selesai, belum diambil</span
                ><strong>{{ operationCounts.done }}</strong>
              </article>
              <article>
                <span>Sudah diambil</span
                ><strong>{{ operationCounts.collected }}</strong>
              </article>
              <article>
                <span>Lewat estimasi</span
                ><strong>{{ operationCounts.overdue }}</strong>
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
                <span class="cm-kicker">DETAIL NOTA</span>
                <h2>Transaksi periode ini</h2>
                <p>
                  {{ report.orders.filter((o) => o.cancelled).length }} order
                  dibatalkan, dikecualikan dari nilai penjualan.
                </p>
              </div>
            </div>
            <div v-if="report.orders.length" class="cm-table-scroll">
              <table class="cm-table">
                <thead>
                  <tr>
                    <th>Pelanggan</th>
                    <th>Masuk / estimasi WIB</th>
                    <th>Jalur / status</th>
                    <th class="cm-number">Nilai</th>
                    <th class="cm-number">Sisa</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="o in report.orders" :key="o.id">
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
                      {{ channelName(o.channel)
                      }}<small>{{
                        o.cancelled
                          ? "Dibatalkan"
                          : o.collected
                            ? "Diambil"
                            : o.status === "done"
                              ? "Selesai"
                              : "Diproses"
                      }}</small>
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
      <Info :size="17" /><span
        >Laporan ini mencakup transaksi format baru.
        <RouterLink to="/legacy/reports" class="text-link"
          >Buka laporan arsip untuk transaksi sebelumnya
          <ArrowRight :size="14" /></RouterLink
        >. Seluruh tanggal menggunakan waktu Asia/Jakarta.</span
      >
    </p>
  </div>
</template>
