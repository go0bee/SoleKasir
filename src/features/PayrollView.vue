<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { Info, Lock, Printer, RefreshCw } from "lucide-vue-next";
import {
  getCommissionBasis,
  getPayroll,
  listPayroll,
  lockPayroll,
  payPayroll,
  saveCommissionBasis,
  savePayroll,
} from "../data/backoffice";
import { listLocations } from "../data/commerce";
import { paymentMethods } from "../domain/commerce";
import type { Location, PosMethod } from "../domain/commerce";
import {
  commissionUnit,
  payrollLockable,
  payrollOpensAt,
  slipTotal,
} from "../domain/backoffice";
import type {
  CommissionBasis,
  Payroll,
  PayrollSummary,
  Slip,
} from "../domain/backoffice";
import { ApiError } from "../lib/api";
import { dateKey, rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { useSettings, useTask } from "../components/state";
import { printNow } from "../lib/order-aftercare";
import PlanFeatureNotice from "../components/PlanFeatureNotice.vue";
import AsyncState from "../components/AsyncState.vue";
import { vDialogFocus } from "../components/commerce-dialog";
import "../commerce-management.css";
import "../backoffice.css";
const session = useSession(),
  settings = useSettings(),
  task = useTask(),
  saveTask = useTask(),
  basisTask = useTask();
const period = ref(dateKey().slice(0, 7)),
  history = ref<PayrollSummary[]>([]),
  current = ref<Payroll>(),
  slips = ref<Slip[]>([]),
  outlets = ref<Location[]>([]),
  basis = ref<CommissionBasis>("service"),
  confirm = ref<"final" | "paid" | "">(""),
  paper = ref<Slip>();
/** Paket toko tanpa fitur gaji: hanya bulan yang sudah terkunci yang bisa dibuka. */
const blocked = ref(false);
let payKey = "";
const pay = reactive<{ outletId: string; method: PosMethod }>({
  outletId: "",
  method: "transfer",
});
const saved = computed(() =>
  current.value?.saved ? current.value : undefined,
);
const locked = computed(
  () => !!saved.value && saved.value.status !== "draft",
);
/** Cara hitung bulan yang tampil; bulan terkunci bisa berbeda dari pengaturan sekarang. */
const unit = computed(() => commissionUnit[current.value?.basis || basis.value]);
const lockable = computed(() => payrollLockable(period.value)),
  opensOn = computed(() =>
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "long",
    }).format(payrollOpensAt(period.value)),
  );
const adjustments = [
  { key: "bonus", label: "Tambahan" },
  { key: "absence", label: "Absen" },
  { key: "damage", label: "Kerusakan" },
  { key: "advance", label: "Kasbon" },
] as const;
const clean = computed(() =>
  slips.value.map((slip) => {
    const next = { ...slip };
    for (const { key } of adjustments) next[key] = Number(next[key]) || 0;
    return { ...next, total: slipTotal(next) };
  }),
);
const total = computed(() =>
  clean.value.reduce((sum, slip) => sum + slip.total, 0),
);
const monthName = (value: string) =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    month: "long",
    year: "numeric",
  }).format(new Date(value + "-15T12:00:00+07:00"));
const statusLabel = { draft: "Draf", final: "Terkunci", paid: "Dibayar" };
function show(payroll: Payroll) {
  current.value = payroll;
  slips.value = payroll.slips.map((slip) => ({ ...slip }));
}
async function changeBasis(event: Event) {
  const select = event.target as HTMLSelectElement,
    month = period.value;
  await basisTask.run(async () => {
    basis.value = await saveCommissionBasis(select.value as CommissionBasis);
    if (locked.value) return;
    const fresh = await getPayroll(month);
    if (month !== period.value) return;
    // Penyesuaian yang sedang diketik tidak ikut hilang.
    const typed = new Map(slips.value.map((slip) => [slip.employeeId, slip]));
    show(fresh);
    for (const slip of slips.value)
      for (const { key } of adjustments)
        slip[key] = typed.get(slip.employeeId)?.[key] ?? slip[key];
  }, "Cara menghitung komisi tersimpan.");
  select.value = basis.value;
}
function openPay() {
  payKey = crypto.randomUUID();
  confirm.value = "paid";
}
async function load() {
  if (!period.value) return;
  await task.run(async () => {
    const month = period.value;
    const [saves, places, chosen] = await Promise.all([
      listPayroll(),
      listLocations(),
      getCommissionBasis(),
    ]);
    basis.value = chosen;
    history.value = saves;
    // Tanpa fitur gaji server menolak bulan yang belum dikunci; riwayatnya tetap tampil.
    blocked.value = false;
    const payroll = await getPayroll(month).catch((error) => {
      if (error instanceof ApiError && error.code === "PLAN_FEATURE_REQUIRED")
        return undefined;
      throw error;
    });
    if (month !== period.value) return;
    blocked.value = !payroll;
    if (payroll) show(payroll);
    outlets.value = places.filter(
      (place) => place.kind === "outlet" && place.active,
    );
    pay.outletId ||= outlets.value[0]?.id || "";
  });
}
watch(period, () => {
  saveTask.success.value = "";
  saveTask.error.value = "";
  basisTask.success.value = "";
  basisTask.error.value = "";
  void load();
});
async function store(status: Payroll["status"]) {
  const month = monthName(period.value);
  const ok = await saveTask.run(
    async () => {
      if (status === "paid") {
        await payPayroll(period.value, pay.outletId, pay.method, payKey);
        return true;
      }
      const seen = total.value,
        fresh = await savePayroll(period.value, clean.value);
      show(fresh);
      if (status === "final") {
        // Hitungan di layar bisa tertinggal dari pekerjaan yang baru ditandai selesai.
        if (fresh.total !== seen)
          throw new Error(
            "Pekerjaan atau komponen gaji baru saja berubah. Hitungannya sudah diperbarui, periksa lagi sebelum mengunci.",
          );
        await lockPayroll(period.value, seen);
      }
      return true;
    },
    status === "draft"
      ? "Draf gaji tersimpan."
      : status === "final"
        ? `Gaji ${month} dikunci.`
        : `Gaji ${month} dibayar dan masuk pengeluaran.`,
  );
  if (ok) {
    confirm.value = "";
    await load();
  }
}
async function printSlip(slip: Slip) {
  paper.value = slip;
  await nextTick();
  await printNow();
  paper.value = undefined;
}
onMounted(load);
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Gaji</h1>
        <p>
          Gaji pokok ditambah komisi dari pekerjaan yang benar-benar selesai.
        </p>
      </div>
      <label
        >Bulan<input
          v-model="period"
          type="month"
          :max="dateKey().slice(0, 7)"
          required
      /></label>
    </header>
    <PlanFeatureNotice feature="payroll"
      >Gaji yang sudah dikunci tetap bisa dibuka.</PlanFeatureNotice
    >
    <p v-if="saveTask.success.value" class="success-message" role="status">
      {{ saveTask.success.value }}
    </p>
    <p
      v-if="saveTask.error.value && !confirm"
      class="notice"
      role="alert"
    >
      {{ saveTask.error.value }}
    </p>
    <AsyncState
      v-if="!blocked || task.busy.value"
      :loading="task.busy.value"
      :error="task.error.value"
      :empty="!slips.length"
      empty-title="Belum ada yang digaji"
      empty-text="Tambahkan karyawan dan komponen gajinya dulu."
      @retry="load"
    >
      <template #action
        ><RouterLink to="/staff" class="button secondary"
          >Buka karyawan</RouterLink
        ></template
      >
      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>
              {{ monthName(period) }}
              <span
                class="badge"
                :class="{
                  green: saved?.status === 'paid',
                  neutral: !saved || saved.status === 'draft',
                }"
                >{{ saved ? statusLabel[saved.status] : "Belum disimpan" }}</span
              >
            </h2>
            <p>Total {{ rupiah(total) }} untuk {{ slips.length }} orang</p>
          </div>
          <button
            v-if="!locked"
            class="icon-button"
            aria-label="Hitung ulang komisi"
            :disabled="task.busy.value"
            @click="load"
          >
            <RefreshCw :size="18" />
          </button>
        </div>
        <div class="bo-scroll">
          <table class="bo-table bo-cards">
            <thead>
              <tr>
                <th>Nama</th>
                <th class="num">Pokok</th>
                <th class="num">Komisi</th>
                <th v-for="a in adjustments" :key="a.key" class="num">
                  {{ a.label }}
                </th>
                <th class="num">Diterima</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(slip, index) in slips" :key="slip.employeeId">
                <td>
                  <div>
                    <strong>{{ slip.name }}</strong
                    ><small>{{ slip.items }} {{ unit }} selesai</small>
                  </div>
                </td>
                <td class="num" data-label="Pokok">{{ rupiah(slip.base) }}</td>
                <td class="num" data-label="Komisi">
                  {{ rupiah(slip.commission) }}
                </td>
                <td
                  v-for="a in adjustments"
                  :key="a.key"
                  class="num"
                  :data-label="a.label"
                >
                  <template v-if="locked">{{ rupiah(slip[a.key]) }}</template
                  ><input
                    v-else
                    v-model.number="slip[a.key]"
                    type="number"
                    min="0"
                    max="100000000"
                    inputmode="numeric"
                    :aria-label="a.label + ' ' + slip.name"
                  />
                </td>
                <td class="num" data-label="Diterima">
                  <strong :class="{ 'bo-low': clean[index]!.total < 0 }">{{
                    rupiah(clean[index]!.total)
                  }}</strong>
                </td>
                <td class="act">
                  <button
                    class="icon-button"
                    :aria-label="'Cetak slip ' + slip.name"
                    @click="printSlip(clean[index]!)"
                  >
                    <Printer :size="16" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="saved?.status !== 'paid'" class="bo-tools">
          <button
            v-if="!locked"
            class="button secondary"
            :disabled="saveTask.busy.value || !session.online"
            @click="store('draft')"
          >
            {{ saveTask.busy.value ? "Menyimpan…" : "Simpan draf" }}</button
          ><button
            v-if="saved?.status === 'draft'"
            class="button"
            style="margin-left: 0"
            :disabled="saveTask.busy.value || !session.online || !lockable"
            :aria-describedby="lockable ? undefined : 'gaji-belum'"
            @click="confirm = 'final'"
          >
            <Lock :size="16" />Kunci hitungan</button
          ><button
            v-if="saved?.status === 'final'"
            class="button"
            :disabled="saveTask.busy.value || !session.online"
            @click="openPay"
          >
            Tandai dibayar
          </button>
          <small v-if="!locked && !lockable" id="gaji-belum"
            >Bisa dikunci mulai {{ opensOn }}, setelah bulannya selesai.</small
          >
        </div>
      </section>
    </AsyncState>
    <section
      v-if="
        !task.busy.value && !task.error.value && session.hasFeature('payroll')
      "
      class="panel form-panel"
    >
      <label
        >Cara menghitung komisi per pekerjaan<select
          :value="basis"
          :disabled="
            basisTask.busy.value || saveTask.busy.value || !session.online
          "
          aria-describedby="komisi-dasar"
          @change="changeBasis"
        >
          <option value="service">Per layanan</option>
          <option value="item">Per barang</option>
        </select></label
      >
      <small id="komisi-dasar">
        {{
          basis === "service"
            ? "Sepatu dengan dua layanan dihitung dua kali."
            : "Sepatu dengan dua layanan dihitung sekali untuk petugasnya."
        }}
        Berlaku untuk semua gaji yang belum dikunci. Komisi persen tidak
        berubah.
      </small>
      <p v-if="basisTask.error.value" class="notice" role="alert">
        {{ basisTask.error.value }}
      </p>
      <p v-if="basisTask.success.value" class="success-message" role="status">
        {{ basisTask.success.value }}
      </p>
    </section>
    <section v-if="history.length" class="panel cm-panel">
      <div class="cm-panel-heading"><h2>Riwayat</h2></div>
      <button
        v-for="entry in history"
        :key="entry.id"
        type="button"
        class="button quiet"
        :aria-pressed="entry.id === period"
        @click="period = entry.id"
      >
        {{ monthName(entry.id) }} · {{ rupiah(entry.total) }} ·
        {{ statusLabel[entry.status] }}
      </button>
    </section>
    <p class="cm-note">
      <Info :size="16" /><span
        >Komisi persen dihitung dari harga barang sebelum potongan nota, dan
        order yang dibatalkan tidak dihitung. Potongan absen, kerusakan, dan
        kasbon diisi sendiri.</span
      >
    </p>
    <div
      v-if="confirm"
      class="modal-backdrop"
      @keydown.esc="!saveTask.busy.value && (confirm = '')"
    >
      <section
        v-dialog-focus
        class="modal-panel bo-stack"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gaji-judul"
      >
        <h2 id="gaji-judul">
          {{
            confirm === "final"
              ? "Kunci gaji " + monthName(period) + "?"
              : "Catat gaji sudah dibayar?"
          }}
        </h2>
        <p v-if="confirm === 'final'">
          Setelah dikunci, angka {{ rupiah(total) }} tidak bisa diubah lagi.
        </p>
        <template v-else>
          <p>
            {{ rupiah(total) }} masuk ke pengeluaran hari ini. Aplikasi hanya
            mencatat, uangnya tetap Anda kirim sendiri.
          </p>
          <label
            >Dibayar dari outlet<select v-model="pay.outletId">
              <option v-for="o in outlets" :key="o.id" :value="o.id">
                {{ o.name }}
              </option>
            </select></label
          ><label
            >Cara bayar<select v-model="pay.method">
              <option
                v-for="m in paymentMethods"
                :key="m.value"
                :value="m.value"
              >
                {{ m.label }}
              </option>
            </select></label
          >
        </template>
        <p v-if="saveTask.error.value" class="notice" role="alert">
          {{ saveTask.error.value }}
        </p>
        <div class="form-actions">
          <button
            class="button secondary"
            :disabled="saveTask.busy.value"
            @click="confirm = ''"
          >
            Belum</button
          ><button
            class="button"
            :disabled="saveTask.busy.value"
            @click="store(confirm as 'final' | 'paid')"
          >
            {{
              saveTask.busy.value
                ? "Menyimpan…"
                : confirm === "final"
                  ? "Ya, kunci"
                  : "Ya, sudah dibayar"
            }}
          </button>
        </div>
      </section>
    </div>
    <article v-if="paper" class="bo-slip-paper">
      <h1>{{ settings.name }}</h1>
      <p>Slip gaji {{ monthName(period) }}</p>
      <h2>{{ paper.name }}</h2>
      <dl class="cm-money-list">
        <div>
          <dt>Gaji pokok</dt>
          <dd>{{ rupiah(paper.base) }}</dd>
        </div>
        <div>
          <dt>Komisi {{ paper.items }} {{ unit }}</dt>
          <dd>{{ rupiah(paper.commission) }}</dd>
        </div>
        <div v-for="a in adjustments" :key="a.key">
          <dt>{{ a.key === "bonus" ? a.label : "Potongan " + a.label }}</dt>
          <dd>{{ a.key === "bonus" ? "" : "−" }}{{ rupiah(paper[a.key]) }}</dd>
        </div>
        <div class="cm-total">
          <dt>Diterima</dt>
          <dd>{{ rupiah(paper.total) }}</dd>
        </div>
      </dl>
      <p v-if="!locked">Draf, belum dikunci.</p>
    </article>
  </div>
</template>
