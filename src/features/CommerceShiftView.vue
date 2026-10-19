<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { Wallet, DoorOpen, RefreshCw, Info, ArrowRight } from "lucide-vue-next";
import {
  listLocations,
  listPosShifts,
  getOpenShift,
  openPosShift,
  closePosShift,
} from "../data/commerce";
import type { Location, Shift } from "../domain/commerce";
import { dateTime, rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import "../commerce-management.css";
const session = useSession(),
  task = useTask(),
  saveTask = useTask();
const locations = ref<Location[]>([]),
  outletId = ref(""),
  loadedOutletId = ref(""),
  current = ref<Shift | null>(null),
  history = ref<Shift[]>([]),
  confirming = ref(false);
const form = reactive({ openingCash: 0, countedCash: 0, notes: "" }),
  operationId = ref(crypto.randomUUID());
const outlets = computed(() =>
  locations.value.filter((l) => l.kind === "outlet"),
);
const selectedOutlet = computed(() =>
  outlets.value.find((l) => l.id === loadedOutletId.value),
);
const expected = computed(() =>
  current.value
    ? current.value.openingCash + current.value.cashIn - current.value.cashOut
    : 0,
);
const difference = computed(() => Number(form.countedCash) - expected.value);
const mayClose = computed(
  () =>
    !!current.value &&
    (session.owner || current.value.openedBy === session.user?.uid),
);
const closedHistory = computed(() =>
  history.value.filter((s) => s.status === "closed"),
);
async function load(initial = false) {
  await task.run(async () => {
    if (initial || !locations.value.length)
      locations.value = await listLocations();
    if (!outletId.value)
      outletId.value =
        outlets.value.find((o) => o.active)?.id || outlets.value[0]?.id || "";
    const selected = outletId.value;
    if (selected)
      [current.value, history.value] = await Promise.all([
        getOpenShift(selected),
        listPosShifts(selected),
      ]);
    else {
      current.value = null;
      history.value = [];
    }
    loadedOutletId.value = selected;
    confirming.value = false;
    form.notes = "";
    form.countedCash = 0;
    operationId.value = crypto.randomUUID();
  });
}
async function save() {
  if (!confirming.value) {
    confirming.value = true;
    return;
  }
  const ok = await saveTask.run(
    async () => {
      if (current.value)
        await closePosShift(
          current.value.id,
          form.countedCash,
          form.notes.trim(),
        );
      else
        await openPosShift(
          {
            outletId: loadedOutletId.value,
            openingCash: form.openingCash,
            notes: form.notes.trim(),
          },
          operationId.value,
        );
      return true;
    },
    current.value
      ? "Shift berhasil ditutup. Hasil hitung tersimpan di riwayat."
      : "Shift berhasil dibuka. Transaksi tunai sudah bisa dicatat.",
  );
  if (ok) {
    form.openingCash = 0;
    await load();
  }
}
function person(uid: string) {
  return uid === session.user?.uid
    ? session.member?.name || "Anda"
    : "Petugas · " + uid.slice(0, 8);
}
onMounted(() => {
  void load(true);
});
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <span class="eyebrow">UANG LACI, TERCATAT RAPI</span>
        <h1>Shift kasir</h1>
        <p>Buka laci, catat transaksi, lalu cocokkan uang saat tutup.</p>
      </div>
      <button
        class="button secondary"
        :disabled="task.busy.value || saveTask.busy.value"
        @click="load(true)"
      >
        <RefreshCw :size="17" />Perbarui
      </button>
    </header>
    <p v-if="saveTask.success.value" class="success-message" role="status">
      {{ saveTask.success.value }}
    </p>
    <section class="panel cm-panel">
      <form class="cm-toolbar" @submit.prevent="load()">
        <label
          >Outlet<select
            v-model="outletId"
            required
            :disabled="saveTask.busy.value || task.busy.value"
          >
            <option value="" disabled>Pilih outlet</option>
            <option v-for="o in outlets" :key="o.id" :value="o.id">
              {{ o.name }}{{ o.active ? "" : " · Nonaktif" }}
            </option>
          </select></label
        ><button
          class="button secondary"
          :disabled="!outletId || task.busy.value || saveTask.busy.value"
        >
          Tampilkan shift
        </button>
      </form>
    </section>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      :empty="!outlets.length"
      empty-title="Tambahkan outlet terlebih dahulu"
      empty-text="Shift dan penerimaan tunai dicatat per outlet."
      @retry="load(true)"
      ><template #action
        ><RouterLink v-if="session.owner" to="/locations" class="button"
          >Kelola outlet<ArrowRight :size="16" /></RouterLink
      ></template>
      <div class="cm-two-columns">
        <section class="panel cm-panel">
          <div class="cm-panel-heading">
            <div>
              <span class="cm-kicker">{{ selectedOutlet?.name }}</span>
              <h2>
                {{
                  current ? "Shift sedang berjalan" : "Belum ada shift terbuka"
                }}
              </h2>
              <p>
                {{
                  current
                    ? "Dibuka " +
                      dateTime(current.openedAt) +
                      " oleh " +
                      person(current.openedBy)
                    : "Masukkan uang modal yang benar-benar ada di laci."
                }}
              </p>
            </div>
            <span class="cm-record-icon"><Wallet :size="22" /></span>
          </div>
          <dl v-if="current" class="cm-money-list">
            <div>
              <dt>Saldo awal</dt>
              <dd>{{ rupiah(current.openingCash) }}</dd>
            </div>
            <div>
              <dt>Tunai masuk</dt>
              <dd>+ {{ rupiah(current.cashIn) }}</dd>
            </div>
            <div>
              <dt>Tunai keluar</dt>
              <dd>− {{ rupiah(current.cashOut) }}</dd>
            </div>
            <div class="cm-total">
              <dt>Seharusnya di laci</dt>
              <dd>{{ rupiah(expected) }}</dd>
            </div>
          </dl>
          <p v-if="current?.notes" class="field-help" style="margin-top: 16px">
            Catatan buka: {{ current.notes }}
          </p>
          <RouterLink
            v-if="current"
            :to="{ path: '/orders/new', query: { outletId: current.outletId } }"
            class="button"
            style="margin-top: 22px"
            ><DoorOpen :size="17" />Catat transaksi</RouterLink
          >
          <p v-if="!current && !selectedOutlet?.active" class="cm-note">
            Outlet nonaktif. Aktifkan outlet untuk membuka shift baru.
          </p>
        </section>
        <section
          v-if="(!current && selectedOutlet?.active) || mayClose"
          class="panel cm-panel cm-editor"
        >
          <div class="cm-panel-heading">
            <div>
              <span class="cm-kicker">{{
                current ? "HITUNG SEBELUM TUTUP" : "MULAI SHIFT"
              }}</span>
              <h2>{{ current ? "Tutup kasir" : "Buka kasir" }}</h2>
            </div>
          </div>
          <form @submit.prevent="save">
            <div class="form-grid">
              <label v-if="!current" class="span-2"
                >Saldo awal laci (Rp)<input
                  v-model.number="form.openingCash"
                  type="number"
                  min="0"
                  max="100000000"
                  step="1"
                  inputmode="numeric"
                  required
                  :disabled="confirming" /></label
              ><label v-else class="span-2"
                >Uang fisik hasil hitung (Rp)<input
                  v-model.number="form.countedCash"
                  type="number"
                  min="0"
                  max="100000000"
                  step="1"
                  inputmode="numeric"
                  required
                  :disabled="confirming" /></label
              ><label class="span-2"
                >Catatan {{ current ? "penutupan" : "pembukaan" }}
                <small class="cm-muted">Opsional</small
                ><textarea
                  v-model="form.notes"
                  maxlength="1000"
                  placeholder="Contoh: Selisih karena uang receh belum ditemukan"
                  :disabled="confirming"
                />
              </label>
            </div>
            <dl v-if="current" class="cm-money-list" style="margin: 18px 0">
              <div>
                <dt>Selisih hitung</dt>
                <dd
                  :class="
                    difference === 0
                      ? 'cm-amount-positive'
                      : 'cm-amount-negative'
                  "
                >
                  {{ difference > 0 ? "+" : "" }}{{ rupiah(difference) }}
                </dd>
              </div>
            </dl>
            <div v-if="confirming" class="cm-confirm">
              <strong>{{
                current
                  ? "Tutup shift dengan uang fisik " +
                    rupiah(form.countedCash) +
                    "?"
                  : "Buka shift dengan saldo awal " +
                    rupiah(form.openingCash) +
                    "?"
              }}</strong>
              <p>
                {{
                  current
                    ? "Saldo akhir dihitung ulang saat disimpan. Transaksi tunai berikutnya memerlukan shift baru."
                    : "Satu outlet hanya bisa memiliki satu shift terbuka di seluruh perangkat."
                }}
              </p>
            </div>
            <p v-if="saveTask.error.value" class="form-error" role="alert">
              {{ saveTask.error.value }}
            </p>
            <div class="form-actions">
              <button
                v-if="confirming"
                type="button"
                class="button secondary"
                :disabled="saveTask.busy.value"
                @click="confirming = false"
              >
                Periksa lagi</button
              ><button
                class="button"
                :disabled="
                  !session.online ||
                  saveTask.busy.value ||
                  loadedOutletId !== outletId
                "
              >
                {{
                  saveTask.busy.value
                    ? "Menyimpan…"
                    : confirming
                      ? "Ya, " + (current ? "tutup shift" : "buka shift")
                      : current
                        ? "Periksa penutupan"
                        : "Buka shift"
                }}
              </button>
            </div>
          </form>
        </section>
        <p v-else-if="current" class="cm-note">
          <Info :size="17" /><span
            >Shift ini dibuka petugas lain. Pembuka shift atau owner dapat
            menutup dan mencatat hasil hitung.</span
          >
        </p>
      </div>
      <section class="panel cm-panel">
        <div class="cm-panel-heading">
          <div>
            <span class="cm-kicker">REKONSILIASI LACI</span>
            <h2>Riwayat shift · {{ selectedOutlet?.name }}</h2>
            <p>Saldo dan selisih dicatat saat penutupan.</p>
          </div>
          <span class="badge neutral"
            >{{ closedHistory.length }} shift ditutup</span
          >
        </div>
        <div v-if="closedHistory.length" class="cm-table-scroll">
          <table class="cm-table">
            <thead>
              <tr>
                <th>Dibuka / ditutup</th>
                <th>Petugas</th>
                <th class="cm-number">Seharusnya</th>
                <th class="cm-number">Hasil hitung</th>
                <th class="cm-number">Selisih</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in closedHistory" :key="s.id">
                <td>
                  {{ dateTime(s.openedAt)
                  }}<small>{{ dateTime(s.closedAt || undefined) }}</small
                  ><small v-if="s.notes">{{ s.notes }}</small>
                </td>
                <td>
                  {{ person(s.openedBy)
                  }}<small>Tutup: {{ person(s.closedBy) }}</small>
                </td>
                <td class="cm-number">{{ rupiah(s.expectedCash) }}</td>
                <td class="cm-number">{{ rupiah(s.countedCash) }}</td>
                <td
                  class="cm-number"
                  :class="
                    s.difference === 0
                      ? 'cm-amount-positive'
                      : 'cm-amount-negative'
                  "
                >
                  {{ s.difference > 0 ? "+" : "" }}{{ rupiah(s.difference) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="cm-empty-inline">
          Belum ada shift yang ditutup di outlet ini.
        </p>
      </section>
    </AsyncState>
    <p class="cm-note">
      <Info :size="17" /><span
        >Hanya pembayaran, refund, koreksi, dan pengeluaran tunai yang
        memengaruhi laci. Transfer, QRIS, e-wallet, dan kartu dicatat manual di
        luar laci.</span
      >
    </p>
  </div>
</template>
