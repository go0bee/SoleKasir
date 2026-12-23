<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useRoute } from "vue-router";
import { Download, Plus } from "lucide-vue-next";
import {
  getPosReport,
  listLocations,
  recordPosExpense,
} from "../data/commerce";
import {
  expenseCategories,
  expenseCategoryName,
  methodLabels,
  paymentMethods,
} from "../domain/commerce";
import type {
  ExpenseCategory,
  Location,
  PosExpense,
  PosMethod,
} from "../domain/commerce";
import { csv, dateKey, dateTime, rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { downloadCsv, useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import "../commerce-management.css";
import "../backoffice.css";
const route = useRoute(),
  session = useSession(),
  task = useTask(),
  expenseTask = useTask();
const from = ref(dateKey().slice(0, 7) + "-01"),
  to = ref(dateKey()),
  outletId = ref(""),
  search = ref(""),
  // "-" berarti catatan tanpa kategori.
  category = ref(""),
  rows = ref<PosExpense[]>([]),
  locations = ref<Location[]>([]);
const expenseOpen = ref(false),
  confirmExpense = ref(false),
  expenseId = ref("");
const expense = reactive<{
  description: string;
  amount: number;
  method: PosMethod;
  outletId: string;
  category: ExpenseCategory | "";
}>({ description: "", amount: 0, method: "tunai", outletId: "", category: "" });
const outlets = computed(() =>
  locations.value.filter((l) => l.kind === "outlet"),
);
const activeOutlets = computed(() => outlets.value.filter((o) => o.active));
const outletName = (id: string) =>
  outlets.value.find((o) => o.id === id)?.name || "Outlet";
const shown = computed(() =>
  rows.value
    .filter(
      (row) =>
        (!category.value || (row.category || "-") === category.value) &&
        row.description
          .toLocaleLowerCase("id")
          .includes(search.value.trim().toLocaleLowerCase("id")),
    )
    .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis()),
);
const total = computed(() =>
  shown.value.reduce((sum, row) => sum + row.amount, 0),
);
async function load() {
  await task.run(async () => {
    if (!from.value || !to.value || from.value > to.value)
      throw new Error("Tanggal akhir harus sama atau setelah tanggal mulai.");
    const [report, places] = await Promise.all([
      getPosReport(from.value, to.value, outletId.value || undefined),
      listLocations(),
    ]);
    rows.value = report.expenses;
    locations.value = places;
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
    outletId: outletId.value || activeOutlets.value[0]?.id || "",
    category: "",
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
      {
        ...expense,
        description: expense.description.trim(),
        category: expense.category || undefined,
      },
      expenseId.value,
    );
    return true;
  }, "Pengeluaran tercatat untuk hari ini.");
  if (ok) {
    expenseOpen.value = false;
    await load();
  }
}
function exportCsv() {
  downloadCsv(
    csv([
      ["Tanggal WIB", "Keperluan", "Kategori", "Outlet", "Metode", "Nominal"],
      ...shown.value.map((row) => [
        dateTime(row.createdAt),
        row.description,
        expenseCategoryName(row.category),
        outletName(row.outletId),
        methodLabels[row.method],
        row.amount,
      ]),
    ]),
    `pengeluaran-${from.value}-${to.value}.csv`,
  );
}
onMounted(async () => {
  await load();
  if (route.query.baru && activeOutlets.value.length) openExpense();
});
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Pengeluaran</h1>
        <p>Uang keluar toko, dari beli sabun sampai bayar listrik.</p>
      </div>
      <div class="inline-actions">
        <button
          class="button secondary"
          :disabled="!shown.length"
          @click="exportCsv"
        >
          <Download :size="17" />Ekspor CSV</button
        ><button
          class="button"
          :disabled="!session.online || !activeOutlets.length"
          @click="openExpense"
        >
          <Plus :size="17" />Catat pengeluaran
        </button>
      </div>
    </header>
    <p v-if="expenseTask.success.value" class="success-message" role="status">
      {{ expenseTask.success.value }}
    </p>
    <section v-if="expenseOpen" class="panel cm-panel cm-editor">
      <div class="cm-panel-heading">
        <div>
          <h2>Catat pengeluaran</h2>
          <p>Dicatat hari ini · {{ dateKey() }}</p>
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
            >Kategori<select
              v-model="expense.category"
              required
              :disabled="confirmExpense"
            >
              <option value="" disabled>Pilih kategori</option>
              <option
                v-for="(label, value) in expenseCategories"
                :key="value"
                :value="value"
              >
                {{ label }}
              </option>
            </select></label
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
          ><label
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
            {{ methodLabels[expense.method] }}?</strong
          >
          <p>
            {{ expense.description }} ·
            {{ expenseCategoryName(expense.category) }} ·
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
    <section class="panel">
      <form class="bo-tools" @submit.prevent="load">
        <input
          v-model="search"
          type="search"
          aria-label="Cari keperluan"
          placeholder="Cari keperluan"
        /><input v-model="from" type="date" aria-label="Dari tanggal" /><input
          v-model="to"
          type="date"
          :min="from"
          aria-label="Sampai tanggal"
        /><select v-model="outletId" aria-label="Outlet">
          <option value="">Semua outlet</option>
          <option v-for="o in outlets" :key="o.id" :value="o.id">
            {{ o.name }}
          </option></select
        ><select v-model="category" aria-label="Kategori">
          <option value="">Semua kategori</option>
          <option
            v-for="(label, value) in expenseCategories"
            :key="value"
            :value="value"
          >
            {{ label }}
          </option>
          <option value="-">Tanpa kategori</option></select
        ><button class="button secondary" :disabled="task.busy.value">
          Tampilkan
        </button>
      </form>
      <AsyncState
        :loading="task.busy.value"
        :error="task.error.value"
        :empty="!shown.length"
        empty-title="Belum ada pengeluaran"
        empty-text="Catat uang keluar supaya laba di Beranda tidak menipu."
        @retry="load"
        ><table class="bo-table bo-cards">
          <thead>
            <tr>
              <th>Keperluan</th>
              <th>Kategori</th>
              <th>Outlet</th>
              <th>Metode</th>
              <th>Waktu</th>
              <th class="num">Nominal</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in shown" :key="row.id">
              <td>
                <strong>{{ row.description }}</strong>
              </td>
              <td data-label="Kategori">
                {{ expenseCategoryName(row.category) }}
              </td>
              <td data-label="Outlet">{{ outletName(row.outletId) }}</td>
              <td data-label="Metode">{{ methodLabels[row.method] }}</td>
              <td data-label="Waktu">{{ dateTime(row.createdAt) }}</td>
              <td class="num" data-label="Nominal">{{ rupiah(row.amount) }}</td>
            </tr>
            <tr>
              <td colspan="5"><strong>Total</strong></td>
              <td class="num" data-label="">
                <strong>{{ rupiah(total) }}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </AsyncState>
    </section>
  </div>
</template>
