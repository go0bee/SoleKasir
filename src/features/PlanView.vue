<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { Check, ExternalLink, RefreshCw, X } from "lucide-vue-next";
import {
  buySubscription,
  getBilling,
  listInvoices,
  refreshInvoice,
} from "../data/billing";
import {
  canCheckout,
  daysLeft,
  featureLabels,
  invoiceLabels,
  longDate,
  outletLimit,
  periodLabels,
  subscriptionPhase,
} from "../domain/billing";
import type { Billing, Invoice, Period } from "../domain/billing";
import { listLocations } from "../data/commerce";
import { planFeatures } from "../domain/subscriptions";
import { dateKey, dateTime, rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import "../commerce-management.css";
import "../backoffice.css";
const session = useSession(),
  task = useTask(),
  payTask = useTask(),
  checkTask = useTask(),
  historyTask = useTask();
const billing = ref<Billing>(),
  invoices = ref<Invoice[]>([]),
  cursor = ref<unknown>(),
  hasMore = ref(false),
  period = ref<Period>("month"),
  chosenId = ref(""),
  checking = ref(false),
  leaving = ref(false),
  paid = ref<Invoice>(),
  closed = ref(false),
  activeOutlets = ref(0),
  now = ref(Date.now());
let gone = false;
const timer = setInterval(() => {
  now.value = Date.now();
}, 5000);
onUnmounted(() => {
  gone = true;
  clearInterval(timer);
});

const sub = computed(() => billing.value?.subscription),
  phase = computed(() => sub.value && subscriptionPhase(sub.value, now.value));
const phaseLabel = {
  endless: "Aktif",
  active: "Aktif",
  ending: "Segera habis",
  grace: "Masa tenggang",
  ended: "Habis",
  suspended: "Ditangguhkan",
};
const hasYear = computed(() =>
  billing.value?.plans.some((plan) =>
    plan.offers.some((offer) => offer.period === "year"),
  ),
);
const offers = computed(() =>
  (billing.value?.plans || []).map((plan) => ({
    plan,
    offer: plan.offers.find((offer) => offer.period === period.value),
  })),
);
const chosen = computed(() =>
  offers.value.find(({ plan, offer }) => offer && plan.id === chosenId.value),
);
/** Outlet aktif yang harus ditutup dulu agar paket pilihan bisa dibeli. */
const surplus = computed(() => {
  const max = chosen.value?.plan.maxOutlets;
  return max ? Math.max(0, activeOutlets.value - max) : 0;
});
const open = computed(() => {
  const invoice = billing.value?.openInvoice;
  return invoice && canCheckout(invoice, now.value) ? invoice : undefined;
});
const clock = (invoice: Invoice) =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(invoice.expiresAt!.toMillis());

// Diingat di perangkat: alamat kembali tidak membuktikan tagihan mana yang dibayar.
const lastKey = () => "solekasir:tagihan:" + session.activeStoreId;
function remember(id: string) {
  try {
    if (id) localStorage.setItem(lastKey(), id);
    else localStorage.removeItem(lastKey());
  } catch {
    // Penyimpanan diblokir: tagihan yang masih terbuka tetap diketahui server.
  }
}
function remembered() {
  try {
    return localStorage.getItem(lastKey()) || "";
  } catch {
    return "";
  }
}

/** Hanya untuk petunjuk lebih awal; server tetap memeriksa saat membayar. */
async function countOutlets() {
  try {
    activeOutlets.value = (await listLocations()).filter(
      (place) => place.kind === "outlet" && place.active,
    ).length;
  } catch (cause) {
    console.error("Jumlah outlet belum terbaca:", cause);
  }
}
async function load() {
  await task.run(async () => {
    billing.value = await getBilling();
  });
}
const loadInvoices = (more = false) =>
  historyTask.run(async () => {
    const page = await listInvoices(more ? cursor.value : undefined);
    invoices.value = more ? [...invoices.value, ...page.rows] : page.rows;
    cursor.value = page.cursor;
    hasMore.value = page.hasMore;
  });
/** Menanyakan pembayaran; `tries` lebih dari satu saat pembeli baru kembali. */
async function check(id: string, tries = 1) {
  if (checking.value) return;
  checking.value = true;
  closed.value = false;
  await checkTask.run(async () => {
    let invoice = await refreshInvoice(id);
    while (invoice.status === "pending" && --tries > 0 && !gone) {
      await new Promise((done) => setTimeout(done, 3000));
      if (!gone) invoice = await refreshInvoice(id);
    }
    if (gone) return;
    if (invoice.status === "paid") {
      paid.value = invoice;
      chosenId.value = "";
      remember("");
      await session.reloadSubscription();
    } else if (invoice.status !== "pending") {
      closed.value = true;
      remember("");
    }
    await Promise.all([load(), loadInvoices()]);
  });
  checking.value = false;
}
function choose(id: string) {
  chosenId.value = id;
  paid.value = undefined;
  closed.value = false;
  payTask.error.value = "";
}
function go(invoice: Invoice) {
  if (!canCheckout(invoice))
    throw new Error("Halaman bayar sudah tertutup. Buat pembayaran baru.");
  remember(invoice.id);
  leaving.value = true;
  window.location.assign(invoice.checkoutUrl);
}
async function pay() {
  const selected = chosen.value;
  if (!selected?.offer) return;
  const { plan, offer } = selected;
  await payTask.run(async () => {
    // Kalimat masa berlaku tampil bersama tombol ini bila termsRequired.
    go(await buySubscription(plan.id, offer.period, offer.termsRequired));
  });
}
const resume = (invoice: Invoice) => payTask.run(async () => go(invoice));
/** Safari mengembalikan halaman lama dari ingatannya saat tombol kembali dipakai. */
function restored(event: PageTransitionEvent) {
  if (!event.persisted) return;
  leaving.value = false;
  void start();
}
async function start() {
  await Promise.all([load(), loadInvoices(), countOutlets()]);
  const id = remembered() || billing.value?.openInvoice?.id;
  if (id && session.online) await check(id, 5);
}
onMounted(() => {
  window.addEventListener("pageshow", restored);
  void start();
});
onUnmounted(() => window.removeEventListener("pageshow", restored));
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Langganan</h1>
        <p>Paket SoleKasir untuk toko ini.</p>
      </div>
    </header>
    <p v-if="paid" class="success-message" role="status">
      Pembayaran diterima. Paket {{ paid.planName }} berlaku sampai
      {{ longDate(paid.paidUntil) }}.
    </p>
    <p v-else-if="closed" class="notice" role="status">
      Tagihan itu sudah tertutup dan belum dibayar. Pilih paket untuk membuat
      pembayaran baru.
    </p>
    <AsyncState
      :loading="task.busy.value && !billing"
      :error="billing ? '' : task.error.value"
      @retry="start"
    >
      <template v-if="billing && sub && phase">
        <section class="panel cm-panel bo-stack">
          <div class="bo-badges">
            <span
              class="badge"
              :class="{ green: phase === 'active' || phase === 'endless' }"
              >{{ phaseLabel[phase] }}</span
            ><span v-if="sub.trial" class="badge neutral">Masa coba</span>
          </div>
          <h2>{{ sub.plan ? "Paket " + sub.plan.name : "Semua fitur" }}</h2>
          <p v-if="phase === 'endless'">
            Toko ini berjalan tanpa batas masa aktif, jadi tidak ada yang perlu
            diperpanjang.
          </p>
          <p v-else-if="phase === 'grace'">
            Berakhir {{ longDate(sub.expiresOn) }}. Toko masih bisa dipakai
            sampai {{ longDate(sub.worksUntil) }}, setelah itu data hanya bisa
            dilihat.
          </p>
          <p v-else-if="phase === 'ended'">
            {{
              sub.expiresOn
                ? "Berakhir " + longDate(sub.expiresOn) + "."
                : "Belum ada masa aktif."
            }}
            Data toko aman dan masih bisa dilihat. Pilih paket untuk mulai
            mencatat lagi.
          </p>
          <template v-else>
            <p>
              <strong class="bo-plan-days">{{ daysLeft(sub, now) }}</strong>
              hari lagi
            </p>
            <p>Berlaku sampai {{ longDate(sub.expiresOn) }}.</p>
          </template>
        </section>

        <section
          v-if="checking || open || checkTask.error.value"
          class="panel cm-panel bo-stack"
          aria-live="polite"
        >
          <h2>
            {{ checking ? "Memeriksa pembayaran…" : "Pembayaran belum selesai" }}
          </h2>
          <p v-if="checkTask.error.value" class="form-error" role="alert">
            {{ checkTask.error.value }}
          </p>
          <template v-if="open">
            <p>
              Paket {{ open.planName }} {{ periodLabels[open.period] }},
              {{ rupiah(open.amount) }}. Halaman bayar tutup
              {{ clock(open) }} WIB.
            </p>
            <p v-if="!checking" class="field-help">
              Sudah membayar? Jangan bayar lagi, periksa dulu di sini.
            </p>
            <div class="inline-actions">
              <button
                class="button"
                :disabled="payTask.busy.value || leaving || !session.online"
                @click="resume(open)"
              >
                <ExternalLink :size="17" />Lanjutkan bayar</button
              ><button
                class="button secondary"
                :disabled="checking || !session.online"
                @click="check(open.id)"
              >
                <RefreshCw :size="17" />Periksa pembayaran
              </button>
            </div>
          </template>
        </section>

        <template v-if="billing.canPay && offers.length">
          <div class="bo-plan-head">
            <h2>Pilih paket</h2>
            <div
              v-if="hasYear"
              class="cm-tabs"
              role="group"
              aria-label="Lama langganan"
            >
              <button
                v-for="(label, value) in periodLabels"
                :key="value"
                :aria-pressed="period === value"
                :disabled="payTask.busy.value || leaving"
                @click="
                  period = value;
                  choose('');
                "
              >
                {{ label }}
              </button>
            </div>
          </div>
          <p v-if="!billing.live" class="notice compact">
            Mode uji: pembayaran di sini tidak memakai uang sungguhan.
          </p>
          <div class="bo-plans">
            <section
              v-for="{ plan, offer } in offers"
              :key="plan.id"
              class="panel cm-panel bo-stack"
              :class="{ chosen: chosenId === plan.id }"
            >
              <div class="bo-badges">
                <h3>{{ plan.name }}</h3>
                <span
                  v-if="plan.id === sub.plan?.id"
                  class="badge neutral"
                  >{{ sub.trial ? "Sedang dicoba" : "Paket sekarang" }}</span
                >
              </div>
              <p v-if="offer">
                <strong class="bo-plan-price">{{ rupiah(offer.amount) }}</strong>
                / {{ periodLabels[offer.period] }}
              </p>
              <p v-else class="cm-muted">
                Tidak dijual untuk {{ periodLabels[period] }}.
              </p>
              <p v-if="plan.description">{{ plan.description }}</p>
              <ul class="bo-features one">
                <li><Check :size="17" />{{ outletLimit(plan.maxOutlets) }}</li>
                <li
                  v-for="feature in planFeatures"
                  :key="feature"
                  :class="{ off: !plan.features.includes(feature) }"
                >
                  <component
                    :is="plan.features.includes(feature) ? Check : X"
                    :size="17"
                  /><span
                    ><span
                      v-if="!plan.features.includes(feature)"
                      class="sr-only"
                      >Tidak termasuk: </span
                    >{{ featureLabels[feature] }}</span
                  >
                </li>
              </ul>
              <button
                class="button"
                :class="{ secondary: chosenId !== plan.id }"
                :aria-pressed="chosenId === plan.id"
                :disabled="!offer || payTask.busy.value || leaving"
                @click="choose(plan.id)"
              >
                Pilih {{ plan.name }}
              </button>
            </section>
          </div>
          <section
            v-if="chosen?.offer"
            class="panel cm-panel bo-stack"
            aria-live="polite"
          >
            <h2>
              {{ chosen.plan.name }} {{ periodLabels[chosen.offer.period] }},
              {{ rupiah(chosen.offer.amount) }}
            </h2>
            <p>
              Jika dibayar hari ini, langganan berlaku sampai
              <strong>{{ longDate(chosen.offer.paidUntil) }}</strong
              >.
              <template
                v-if="
                  sub.plan &&
                  !sub.trial &&
                  sub.plan.id !== chosen.plan.id &&
                  (phase === 'active' || phase === 'ending')
                "
                >Sisa hari paket {{ sub.plan.name }} sudah dihitung ulang
                menurut harga paket baru.</template
              >
            </p>
            <p v-if="chosen.offer.termsRequired" class="notice compact">
              Paket {{ chosen.plan.name }} mulai berlaku hari ini,
              {{ longDate(dateKey(now)) }}, begitu pembayaran diterima.
            </p>
            <div v-if="surplus" class="notice" role="status">
              <p>
                Paket {{ chosen.plan.name }} hanya untuk
                {{ chosen.plan.maxOutlets }} outlet aktif, sedangkan toko ini
                punya {{ activeOutlets }}. Sebelum membayar:
              </p>
              <ol class="bo-steps">
                <li>
                  Tutup shift yang masih terbuka di outlet yang tidak dipakai,
                  di <RouterLink to="/shifts" class="text-link">Shift kasir</RouterLink>.
                </li>
                <li>
                  {{
                    session.readOnly ? "Tutup" : "Nonaktifkan"
                  }}
                  {{ surplus }} outlet di
                  <RouterLink to="/locations" class="text-link"
                    >Outlet & drop point</RouterLink
                  >.
                </li>
                <li>Kembali ke sini, lalu bayar.</li>
              </ol>
            </div>
            <p v-else class="field-help">
              Anda akan dibawa ke halaman pembayaran Fintar, lalu kembali ke
              sini.
            </p>
            <p v-if="payTask.error.value" class="form-error" role="alert">
              {{ payTask.error.value }}
            </p>
            <div class="form-actions">
              <button
                class="button"
                :disabled="
                  payTask.busy.value ||
                  leaving ||
                  checking ||
                  surplus > 0 ||
                  !session.online
                "
                @click="pay"
              >
                {{
                  payTask.busy.value || leaving
                    ? "Membuka halaman bayar…"
                    : "Bayar " + rupiah(chosen.offer.amount)
                }}
              </button>
            </div>
          </section>
          <p
            v-else-if="payTask.error.value"
            class="form-error"
            role="alert"
          >
            {{ payTask.error.value }}
          </p>
        </template>
        <p v-else-if="phase !== 'endless'" class="notice">
          Pembayaran online belum tersedia. Hubungi pengelola SoleKasir untuk
          memperpanjang.
        </p>

        <section
          v-if="invoices.length || historyTask.error.value"
          class="panel"
        >
          <div class="panel-heading"><h2>Riwayat tagihan</h2></div>
          <p v-if="historyTask.error.value" class="notice" role="alert">
            {{ historyTask.error.value }}
          </p>
          <div class="bo-scroll">
            <table class="bo-table bo-cards">
              <thead>
                <tr>
                  <th>Paket</th>
                  <th>Dibuat</th>
                  <th class="num">Jumlah</th>
                  <th>Status</th>
                  <th>Berlaku sampai</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="invoice in invoices" :key="invoice.id">
                  <td>
                    <strong
                      >{{ invoice.planName }}
                      {{ periodLabels[invoice.period] }}</strong
                    ><small v-if="!invoice.live">Mode uji</small>
                  </td>
                  <td data-label="Dibuat">{{ dateTime(invoice.createdAt) }}</td>
                  <td class="num" data-label="Jumlah">
                    {{ rupiah(invoice.amount) }}
                  </td>
                  <td data-label="Status">
                    <span
                      class="badge"
                      :class="{
                        green: invoice.status === 'paid',
                        neutral:
                          invoice.status === 'expired' ||
                          invoice.status === 'failed',
                      }"
                      >{{ invoiceLabels[invoice.status] }}</span
                    >
                  </td>
                  <td data-label="Berlaku sampai">
                    {{ invoice.paidUntil ? longDate(invoice.paidUntil) : "—" }}
                  </td>
                  <td class="act">
                    <button
                      v-if="invoice.status !== 'paid'"
                      class="button quiet"
                      :disabled="checking || !session.online"
                      @click="check(invoice.id)"
                    >
                      Periksa
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="hasMore" class="pagination">
            <button
              class="button secondary"
              :disabled="historyTask.busy.value"
              @click="loadInvoices(true)"
            >
              {{ historyTask.busy.value ? "Memuat…" : "Muat berikutnya" }}
            </button>
          </div>
        </section>
      </template>
    </AsyncState>
  </div>
</template>
