<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Timestamp } from "firebase/firestore";
import {
  ArrowLeft,
  Plus,
  Search,
  Trash2,
  Minus,
  Check,
  UserRound,
} from "lucide-vue-next";
import {
  listCatalog,
  listLocations,
  listPromotions,
  createPosOrder,
  getOpenShift,
} from "../data/commerce";
import { getCustomer, listCustomers, saveCustomer } from "../data/repository";
import {
  calculatePosTotals,
  emptyDiscount,
  paymentMethods,
  promotionApplies,
  posMoney,
} from "../domain/commerce";
import type {
  CatalogEntry,
  DiscountInput,
  Location,
  OrderLine,
  PosOrderInput,
  Promotion,
  Shift,
} from "../domain/commerce";
import type { Customer } from "../domain/types";
import { dateKey, dateTime, normalizePhone, rupiah } from "../domain/business";
import { errorText, useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import { vDialogFocus } from "../components/commerce-dialog";
import {
  channelLabel,
  manualMethodLabel,
} from "../lib/commerce-order-presentation";
import {
  cashSuggestions,
  halfPayment,
  hasCondition,
  itemConditions,
  toggleCondition,
} from "../lib/counter-shortcuts";
import "../commerce-orders.css";

type DraftLine = OrderLine & { catalogId: string };
const router = useRouter(),
  route = useRoute(),
  task = useTask();
const catalog = ref<CatalogEntry[]>([]),
  locations = ref<Location[]>([]),
  promotions = ref<Promotion[]>([]);
const customer = ref<Customer>(),
  search = ref(""),
  matches = ref<Customer[]>([]),
  searched = ref(false),
  searching = ref(false),
  customerError = ref("");
const addingCustomer = ref(false),
  savingCustomer = ref(false),
  customerDraft = reactive({ name: "", phone: "", address: "", labels: "" });
const lines = ref<DraftLine[]>([]),
  outletId = ref(""),
  channel = ref<PosOrderInput["channel"]>("outlet"),
  dropPointId = ref(""),
  deliveryAddress = ref(""),
  deliveryFee = ref(0);
const dueDate = ref(dateKey(Date.now() + 3 * 86400000)),
  dueTime = ref("17:00"),
  notes = ref("");
const discountMode = ref("none"),
  discountKind = ref<DiscountInput["kind"]>("fixed"),
  discountValue = ref(0),
  discountLabel = ref(""),
  promotionId = ref("");
const initialPayment = ref(0),
  method = ref<PosOrderInput["method"]>("tunai"),
  tendered = ref(0);
const shift = ref<Shift | null>(null),
  shiftBusy = ref(false),
  shiftError = ref(""),
  submitError = ref(""),
  saving = ref(false),
  confirmation = ref(false);
const operationId = crypto.randomUUID();
const outlets = computed(() =>
  locations.value.filter(
    (location) => location.kind === "outlet" && location.active,
  ),
);
const dropPoints = computed(() =>
  locations.value.filter(
    (location) => location.kind === "drop_point" && location.active,
  ),
);
const services = computed(() =>
  catalog.value.filter((entry) => entry.active && entry.kind === "service"),
);
const bundles = computed(() =>
  catalog.value.filter((entry) => entry.active && entry.kind === "bundle"),
);
const products = computed(() =>
  catalog.value.filter((entry) => entry.active && entry.kind === "product"),
);
const rawSubtotal = computed(() =>
  lines.value.reduce(
    (sum, line) =>
      sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
    0,
  ),
);
const eligiblePromotions = computed(() =>
  promotions.value.filter((promotion) =>
    promotionApplies(promotion, rawSubtotal.value, dateKey()),
  ),
);
const discountInput = computed<DiscountInput>(() => {
  if (discountMode.value === "manual")
    return {
      kind: discountKind.value,
      value: Number(discountValue.value),
      label: discountLabel.value.trim() || "Diskon",
      promotionId: "",
    };
  const promotion = promotions.value.find(
    (entry) => entry.id === promotionId.value,
  );
  if (discountMode.value === "promotion" && promotion)
    return {
      kind: promotion.kind,
      value: promotion.value,
      label: promotion.name,
      promotionId: promotion.id,
    };
  return emptyDiscount();
});
const calculation = computed(() => {
  const subtotal = rawSubtotal.value;
  const discount =
    discountInput.value.kind === "percent"
      ? Math.floor((subtotal * (Number(discountInput.value.value) || 0)) / 100)
      : Number(discountInput.value.value) || 0;
  const total = Math.max(
    0,
    subtotal - discount + (Number(deliveryFee.value) || 0),
  );
  return {
    subtotal,
    discount,
    total,
    balance: Math.max(0, total - (Number(initialPayment.value) || 0)),
  };
});
const dueAt = computed(() => {
  const timestamp = Date.parse(`${dueDate.value}T${dueTime.value}:00+07:00`);
  return Number.isFinite(timestamp)
    ? Timestamp.fromMillis(timestamp)
    : undefined;
});
const change = computed(() =>
  method.value === "tunai"
    ? Math.max(
        0,
        (Number(tendered.value) || 0) - (Number(initialPayment.value) || 0),
      )
    : 0,
);
function addLine(kind: OrderLine["kind"] = "service") {
  if (lines.value.length >= 20) return;
  lines.value.push({
    id: crypto.randomUUID(),
    kind,
    name: "",
    quantity: 1,
    serviceIds: [],
    serviceNames: [],
    unitPrice: 0,
    unitCost: 0,
    notes: "",
    catalogId: "",
  });
}
function selectServices(line: DraftLine) {
  const selected = services.value.filter((entry) =>
    line.serviceIds.includes(entry.id),
  );
  line.serviceNames = selected.map((entry) => entry.name);
  line.unitPrice = selected.reduce((sum, entry) => sum + entry.price, 0);
  line.unitCost = selected.reduce((sum, entry) => sum + entry.cost, 0);
}
function selectCatalog(line: DraftLine) {
  const entry = catalog.value.find(
    (candidate) =>
      candidate.id === line.catalogId && candidate.kind === line.kind,
  );
  if (!entry) {
    line.serviceIds = [];
    line.serviceNames = [];
    line.unitPrice = 0;
    line.unitCost = 0;
    return;
  }
  line.unitPrice = entry.price;
  line.unitCost = entry.cost;
  line.serviceIds = line.kind === "bundle" ? [...entry.serviceIds] : [];
  line.serviceNames = line.serviceIds.map(
    (id) =>
      catalog.value.find((service) => service.id === id)?.name ||
      "Layanan paket",
  );
  if (line.kind === "product") line.name = entry.name;
}
const kinds: { value: OrderLine["kind"]; label: string }[] = [
  { value: "service", label: "Layanan" },
  { value: "bundle", label: "Paket" },
  { value: "product", label: "Produk" },
];
function setKind(line: DraftLine, kind: OrderLine["kind"]) {
  if (line.kind === kind) return;
  if (line.kind === "product") line.name = "";
  line.kind = kind;
  changeKind(line);
}
function pay(amount: number) {
  initialPayment.value = amount;
  tendered.value = amount;
}
function changeQuantity(line: DraftLine, step: number) {
  line.quantity = Math.min(
    999,
    Math.max(1, (Number(line.quantity) || 0) + step),
  );
}
function changeKind(line: DraftLine) {
  line.catalogId = "";
  line.serviceIds = [];
  line.serviceNames = [];
  line.unitPrice = 0;
  line.unitCost = 0;
}
async function load() {
  await task.run(async () => {
    const result = await Promise.all([
      listCatalog(),
      listLocations(),
      listPromotions(),
    ]);
    catalog.value = result[0];
    locations.value = result[1];
    promotions.value = result[2];
    if (!outletId.value)
      outletId.value =
        outlets.value.find(
          (outlet) => outlet.id === String(route.query.outletId || ""),
        )?.id ||
        outlets.value[0]?.id ||
        "";
    if (route.query.customer)
      chooseCustomer(await getCustomer(String(route.query.customer)));
    if (!lines.value.length) addLine();
  });
}
let shiftRequest = 0;
async function refreshShift() {
  const id = outletId.value;
  const request = ++shiftRequest;
  shift.value = null;
  shiftError.value = "";
  shiftBusy.value = !!id;
  if (!id) return;
  try {
    const result = await getOpenShift(id);
    if (request === shiftRequest) shift.value = result;
  } catch (error) {
    if (request === shiftRequest) shiftError.value = errorText(error);
  } finally {
    if (request === shiftRequest) shiftBusy.value = false;
  }
}
watch(outletId, refreshShift);
watch(channel, () => {
  if (channel.value !== "pickup_delivery") deliveryFee.value = 0;
});
function chooseCustomer(value: Customer) {
  customer.value = value;
  matches.value = [];
  searched.value = false;
  addingCustomer.value = false;
  if (!deliveryAddress.value) deliveryAddress.value = value.address || "";
}
async function findCustomer() {
  if (searching.value) return;
  searching.value = true;
  customerError.value = "";
  try {
    matches.value = (await listCustomers(search.value.trim())).rows;
    searched.value = true;
  } catch (error) {
    customerError.value = errorText(error);
  } finally {
    searching.value = false;
  }
}
async function createCustomer() {
  if (savingCustomer.value) return;
  savingCustomer.value = true;
  customerError.value = "";
  try {
    if (!customerDraft.name.trim()) throw new Error("Isi nama pelanggan.");
    const id = await saveCustomer({
      name: customerDraft.name.trim(),
      phone: normalizePhone(customerDraft.phone),
      notes: "",
      address: customerDraft.address.trim(),
      labels: [
        ...new Set(
          customerDraft.labels
            .split(",")
            .map((label) => label.trim())
            .filter(Boolean),
        ),
      ],
    });
    chooseCustomer(await getCustomer(id));
  } catch (error) {
    customerError.value = errorText(error);
  } finally {
    savingCustomer.value = false;
  }
}
function input(): PosOrderInput {
  if (!customer.value) throw new Error("Pilih pelanggan terlebih dahulu.");
  if (!outlets.value.some((outlet) => outlet.id === outletId.value))
    throw new Error(
      "Pilih outlet aktif. Tambahkan outlet melalui menu Outlet jika belum ada.",
    );
  if (
    channel.value === "drop_point" &&
    !dropPoints.value.some((point) => point.id === dropPointId.value)
  )
    throw new Error("Pilih drop point aktif.");
  if (channel.value === "pickup_delivery" && !deliveryAddress.value.trim())
    throw new Error("Isi alamat antar jemput.");
  const timestamp = Date.parse(`${dueDate.value}T${dueTime.value}:00+07:00`);
  if (!Number.isFinite(timestamp) || timestamp < Date.now() - 60000)
    throw new Error("Pilih estimasi selesai yang belum lewat.");
  const cleanedLines = lines.value.map(({ catalogId, ...line }) => {
    if (line.kind === "service" && !line.serviceIds.length)
      throw new Error(
        `Pilih layanan untuk ${line.name || "item"} terlebih dahulu.`,
      );
    if (line.kind !== "service" && !catalogId)
      throw new Error("Pilih bundling atau produk dari katalog.");
    return {
      ...line,
      name: line.name.trim(),
      notes: line.notes.trim(),
      quantity: Number(line.quantity),
      unitPrice: Number(line.unitPrice),
      unitCost: Number(line.unitCost),
    };
  });
  const calculated = calculatePosTotals(
    cleanedLines,
    discountInput.value,
    Number(deliveryFee.value),
  );
  if (
    discountMode.value === "promotion" &&
    !eligiblePromotions.value.some(
      (promotion) => promotion.id === promotionId.value,
    )
  )
    throw new Error(
      "Pilih promo yang berlaku untuk subtotal dan tanggal hari ini.",
    );
  posMoney(Number(initialPayment.value), "Pembayaran awal");
  if (Number(initialPayment.value) > calculated.total)
    throw new Error("Pembayaran awal melebihi total tagihan.");
  if (initialPayment.value > 0 && method.value === "tunai") {
    if (shiftBusy.value)
      throw new Error("Tunggu pemeriksaan shift kasir selesai.");
    if (!shift.value)
      throw new Error("Buka shift kasir outlet ini sebelum menerima tunai.");
    posMoney(Number(tendered.value), "Uang diterima");
    if (Number(tendered.value) < Number(initialPayment.value))
      throw new Error("Uang tunai diterima kurang dari pembayaran awal.");
  }
  return {
    customer: customer.value,
    lines: cleanedLines,
    outletId: outletId.value,
    channel: channel.value,
    dropPointId: channel.value === "drop_point" ? dropPointId.value : "",
    deliveryAddress:
      channel.value === "pickup_delivery" ? deliveryAddress.value.trim() : "",
    deliveryFee: Number(deliveryFee.value),
    dueAt: Timestamp.fromMillis(timestamp),
    discountInput: discountInput.value,
    notes: notes.value.trim(),
    initialPayment: Number(initialPayment.value),
    method: method.value,
    tendered:
      method.value === "tunai" && Number(initialPayment.value) > 0
        ? Number(tendered.value)
        : Number(initialPayment.value),
  };
}
function review() {
  submitError.value = "";
  try {
    input();
    confirmation.value = true;
  } catch (error) {
    submitError.value = errorText(error);
  }
}
async function submit() {
  if (saving.value) return;
  saving.value = true;
  submitError.value = "";
  try {
    const id = await createPosOrder(input(), operationId);
    confirmation.value = false;
    await router.push(`/orders/${id}`);
  } catch (error) {
    submitError.value = errorText(error);
  } finally {
    saving.value = false;
  }
}
onMounted(load);
</script>

<template>
  <div class="co-page">
    <section class="page-heading">
      <div>
        <RouterLink to="/orders" class="text-link"
          ><ArrowLeft :size="16" /> Kembali ke order</RouterLink
        >
        <h1>Buat order</h1>
        <p>Satu nota untuk semua barang, layanan, dan produk.</p>
      </div>
    </section>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      @retry="load"
    >
      <form class="co-layout co-form has-mobile-total" @submit.prevent="review">
        <div class="co-main">
          <section class="panel co-section">
            <div class="co-title">
              <span class="co-number">1</span>
              <h2>Pelanggan</h2>
            </div>
            <div v-if="customer" class="co-selected-customer">
              <div>
                <strong>{{ customer.name }}</strong>
                <p>{{ customer.phone }}</p>
                <p v-if="customer.address">{{ customer.address }}</p>
                <small v-if="customer.labels?.length">{{
                  customer.labels.join(" · ")
                }}</small>
              </div>
              <button
                type="button"
                class="button secondary"
                @click="customer = undefined"
              >
                Ganti
              </button>
            </div>
            <template v-else
              ><div class="co-actions">
                <input
                  v-model="search"
                  placeholder="Cari nama atau nomor WhatsApp"
                  aria-label="Cari pelanggan"
                  @keydown.enter.prevent="findCustomer"
                /><button
                  type="button"
                  class="button secondary"
                  :disabled="searching"
                  @click="findCustomer"
                >
                  <Search :size="18" />{{ searching ? "Mencari…" : "Cari" }}
                </button>
              </div>
              <div v-if="matches.length" class="co-matches">
                <button
                  v-for="match in matches"
                  :key="match.id"
                  type="button"
                  class="co-match"
                  @click="chooseCustomer(match)"
                >
                  <strong>{{ match.name }}</strong
                  ><small
                    >{{ match.phone
                    }}<span v-if="match.address">
                      · {{ match.address }}</span
                    ></small
                  >
                </button>
              </div>
              <p v-else-if="searched" class="co-note">
                Pelanggan belum ditemukan. Tambahkan pelanggan baru di bawah.
              </p>
              <button
                type="button"
                class="text-link"
                @click="addingCustomer = !addingCustomer"
              >
                <Plus :size="16" />{{
                  addingCustomer ? "Tutup form pelanggan" : "Pelanggan baru"
                }}
              </button>
              <div v-if="addingCustomer" class="co-fields">
                <label
                  >Nama pelanggan<input
                    v-model="customerDraft.name"
                    maxlength="160" /></label
                ><label
                  >Nomor WhatsApp<input
                    v-model="customerDraft.phone"
                    inputmode="tel"
                    placeholder="08…" /></label
                ><label class="co-full"
                  >Alamat <small class="field-help">Opsional</small
                  ><textarea
                    v-model="customerDraft.address"
                    maxlength="1000"
                  /></label
                ><label class="co-full"
                  >Label khusus
                  <small class="field-help"
                    >Pisahkan dengan koma, misalnya VIP, langganan</small
                  ><input
                    v-model="customerDraft.labels"
                    maxlength="300" /></label
                ><button
                  class="button secondary"
                  type="button"
                  :disabled="savingCustomer"
                  @click="createCustomer"
                >
                  <UserRound :size="17" />{{
                    savingCustomer ? "Menyimpan…" : "Simpan pelanggan"
                  }}
                </button>
              </div>
            </template>
            <p v-if="customerError" class="notice" role="alert">
              {{ customerError }}
            </p>
          </section>

          <section class="panel co-section">
            <div class="co-title">
              <span class="co-number">2</span>
              <h2>Penerimaan & estimasi</h2>
            </div>
            <p v-if="!outlets.length" class="notice">
              Belum ada outlet aktif.
              <RouterLink to="/locations" class="text-link"
                >Kelola outlet</RouterLink
              >
            </p>
            <div class="co-fields">
              <label
                >Outlet<select v-model="outletId" required>
                  <option value="" disabled>Pilih outlet</option>
                  <option
                    v-for="outlet in outlets"
                    :key="outlet.id"
                    :value="outlet.id"
                  >
                    {{ outlet.name }}
                  </option>
                </select></label
              ><label
                >Jalur pesanan<select v-model="channel">
                  <option value="outlet">Datang ke outlet</option>
                  <option value="pickup_delivery">Antar jemput</option>
                  <option value="drop_point">Drop point</option>
                </select></label
              ><label v-if="channel === 'drop_point'" class="co-full"
                >Drop point<select v-model="dropPointId" required>
                  <option value="" disabled>Pilih drop point</option>
                  <option
                    v-for="point in dropPoints"
                    :key="point.id"
                    :value="point.id"
                  >
                    {{ point.name }}
                  </option></select
                ><small v-if="!dropPoints.length" class="field-help"
                  >Belum ada drop point aktif. Tambahkan lewat menu
                  Outlet.</small
                ></label
              ><template v-if="channel === 'pickup_delivery'"
                ><label class="co-full"
                  >Alamat antar jemput<textarea
                    v-model="deliveryAddress"
                    required
                    maxlength="1000"
                  /></label
                ><label
                  >Biaya antar jemput (Rp)<input
                    v-model.number="deliveryFee"
                    type="number"
                    min="0"
                    max="100000000"
                    step="1"
                    required /></label
              ></template>
            </div>
            <div>
              <p class="co-note" style="margin-bottom: 8px">
                Estimasi selesai untuk seluruh order
              </p>
              <div class="co-pills">
                <button
                  v-for="days in [0, 1, 3, 7]"
                  :key="days"
                  type="button"
                  class="co-pill"
                  :class="{
                    active: dueDate === dateKey(Date.now() + days * 86400000),
                  }"
                  @click="dueDate = dateKey(Date.now() + days * 86400000)"
                >
                  {{ days === 0 ? "Hari ini" : days + " hari" }}
                </button>
              </div>
            </div>
            <div class="co-fields">
              <label
                >Tanggal selesai<input
                  v-model="dueDate"
                  type="date"
                  required /></label
              ><label
                >Waktu selesai (WIB)<input
                  v-model="dueTime"
                  type="time"
                  required
              /></label>
            </div>
          </section>

          <section class="panel co-section">
            <div class="panel-heading">
              <div class="co-title">
                <span class="co-number">3</span>
                <div>
                  <h2>Barang & layanan</h2>
                  <p>
                    {{ lines.length }} dari maksimal 20 item
                  </p>
                </div>
              </div>
            </div>
            <div v-if="!catalog.length" class="notice">
              Katalog masih kosong.
              <RouterLink to="/catalog" class="text-link"
                >Tambahkan layanan, bundling, atau produk</RouterLink
              >
              sebelum membuat order.
            </div>
            <ol v-else class="ws-items">
              <li v-for="(line, index) in lines" :key="line.id" class="ws-item">
                <div class="ws-item-head">
                  <strong>Item {{ index + 1 }}</strong>
                  <div
                    class="cm-tabs"
                    role="group"
                    :aria-label="'Jenis item ' + (index + 1)"
                  >
                    <button
                      v-for="kind in kinds"
                      :key="kind.value"
                      type="button"
                      :aria-pressed="line.kind === kind.value"
                      @click="setKind(line, kind.value)"
                    >
                      {{ kind.label }}
                    </button>
                  </div>
                  <button
                    type="button"
                    class="icon-button"
                    :aria-label="'Hapus item ' + (index + 1)"
                    :disabled="lines.length === 1"
                    @click="lines.splice(index, 1)"
                  >
                    <Trash2 :size="18" />
                  </button>
                </div>
                <label v-if="line.kind !== 'product'"
                  >Nama barang<input
                    v-model="line.name"
                    required
                    maxlength="160"
                    placeholder="Contoh: Nike Air Force 1 putih"
                /></label>
                <fieldset v-if="line.kind === 'service'" class="ws-options">
                  <legend>Layanan, boleh lebih dari satu</legend>
                  <div>
                    <label
                      v-for="service in services"
                      :key="service.id"
                      class="ws-option"
                      ><input
                        v-model="line.serviceIds"
                        type="checkbox"
                        :value="service.id"
                        :disabled="
                          !line.serviceIds.includes(service.id) &&
                          line.serviceIds.length >= 10
                        "
                        @change="selectServices(line)"
                      /><span>{{ service.name }}</span><Check :size="17" /><small>{{ rupiah(service.price) }}</small></label
                    >
                  </div>
                  <p v-if="!services.length" class="co-note">
                    Belum ada layanan aktif di katalog.
                  </p>
                </fieldset>
                <fieldset v-else class="ws-options">
                  <legend>
                    {{ line.kind === "bundle" ? "Paket" : "Produk" }}
                  </legend>
                  <div>
                    <label
                      v-for="entry in line.kind === 'bundle'
                        ? bundles
                        : products"
                      :key="entry.id"
                      class="ws-option"
                      ><input
                        v-model="line.catalogId"
                        type="radio"
                        :name="'katalog-' + line.id"
                        :value="entry.id"
                        required
                        @change="selectCatalog(line)"
                      /><span>{{ entry.name }}</span><Check :size="17" /><small>{{ rupiah(entry.price) }}</small></label
                    >
                  </div>
                  <p
                    v-if="!(line.kind === 'bundle' ? bundles : products).length"
                    class="co-note"
                  >
                    Belum ada {{ line.kind === "bundle" ? "paket" : "produk" }}
                    aktif di katalog.
                  </p>
                  <p
                    v-if="line.kind === 'bundle' && line.serviceNames.length"
                    class="co-note"
                  >
                    Termasuk {{ line.serviceNames.join(", ") }}.
                  </p>
                </fieldset>
                <div class="ws-item-row">
                  <label :for="'jumlah-' + line.id"
                    >Jumlah
                    <div class="ws-stepper">
                      <button
                        type="button"
                        :aria-label="'Kurangi jumlah item ' + (index + 1)"
                        :disabled="line.quantity <= 1"
                        @click.prevent="changeQuantity(line, -1)"
                      >
                        <Minus :size="16" /></button
                      ><input
                        :id="'jumlah-' + line.id"
                        v-model.number="line.quantity"
                        type="number"
                        required
                        min="1"
                        max="999"
                        step="1"
                        inputmode="numeric"
                      /><button
                        type="button"
                        :aria-label="'Tambah jumlah item ' + (index + 1)"
                        :disabled="line.quantity >= 999"
                        @click.prevent="changeQuantity(line, 1)"
                      >
                        <Plus :size="16" />
                      </button></div></label
                  ><label
                    >Harga per unit (Rp)<input
                      v-model.number="line.unitPrice"
                      type="number"
                      required
                      min="0"
                      max="100000000"
                      step="1"
                      inputmode="numeric" /></label>
                </div>
                <div class="ws-notes">
                  <label
                    >Kondisi dan catatan barang<input
                      v-model="line.notes"
                      maxlength="1000"
                      placeholder="Ketuk pilihan di bawah atau ketik sendiri"
                  /></label>
                  <div
                    v-if="line.kind !== 'product'"
                    class="ws-quick"
                    role="group"
                    :aria-label="'Kondisi barang item ' + (index + 1)"
                  >
                    <button
                      v-for="condition in itemConditions"
                      :key="condition"
                      type="button"
                      :aria-pressed="hasCondition(line.notes, condition)"
                      @click="line.notes = toggleCondition(line.notes, condition)"
                    >
                      {{ condition }}
                    </button>
                  </div>
                </div>
                <p class="ws-item-total">
                  <span
                    >{{ line.quantity || 0 }} ×
                    {{ rupiah(Number(line.unitPrice) || 0) }}</span
                  ><strong>{{
                    rupiah(
                      (Number(line.quantity) || 0) *
                        (Number(line.unitPrice) || 0),
                    )
                  }}</strong>
                </p>
              </li>
            </ol>
            <div class="co-actions">
              <button
                type="button"
                class="button secondary"
                :disabled="lines.length >= 20"
                @click="addLine()"
              >
                <Plus :size="17" />Tambah item
              </button>
            </div>
          </section>

          <section class="panel co-section">
            <div class="co-title">
              <span class="co-number">4</span>
              <h2>Diskon & pembayaran</h2>
            </div>
            <label
              >Diskon<select v-model="discountMode">
                <option value="none">Tanpa diskon</option>
                <option value="manual">Diskon manual</option>
                <option value="promotion">Pakai promo</option>
              </select></label
            >
            <div v-if="discountMode === 'manual'" class="co-fields">
              <label
                >Jenis diskon<select v-model="discountKind">
                  <option value="fixed">Nominal rupiah</option>
                  <option value="percent">Persentase</option>
                </select></label
              ><label
                >{{
                  discountKind === "percent"
                    ? "Persentase (%)"
                    : "Nominal (Rp)"
                }}<input
                  v-model.number="discountValue"
                  type="number"
                  min="0"
                  :max="discountKind === 'percent' ? 100 : 100000000"
                  step="1"
                  required /></label
              ><label class="co-full"
                >Nama diskon <small class="field-help">Opsional</small
                ><input
                  v-model="discountLabel"
                  maxlength="160"
                  placeholder="Contoh: Diskon pelanggan"
              /></label>
            </div>
            <label v-if="discountMode === 'promotion'"
              >Promo yang berlaku<select v-model="promotionId" required>
                <option value="" disabled>Pilih promo</option>
                <option
                  v-for="promotion in eligiblePromotions"
                  :key="promotion.id"
                  :value="promotion.id"
                >
                  {{ promotion.name
                  }}{{ promotion.code ? " · " + promotion.code : "" }} ·
                  {{
                    promotion.kind === "percent"
                      ? promotion.value + "%"
                      : rupiah(promotion.value)
                  }}
                </option></select
              ><small v-if="!eligiblePromotions.length" class="field-help"
                >Belum ada promo aktif yang memenuhi minimum belanja saat
                ini.</small
              ></label
            >
            <div class="co-fields">
              <label
                >Pembayaran awal / DP (Rp)<input
                  v-model.number="initialPayment"
                  type="number"
                  min="0"
                  :max="calculation.total"
                  step="1"
                  required
                /><small class="field-help"
                  >Isi 0 untuk bayar nanti.</small
                ></label
              >
              <div class="ws-pay-full ws-quick">
                <button
                  type="button"
                  :aria-pressed="!initialPayment"
                  @click="pay(0)"
                >
                  Bayar nanti
                </button>
                <button
                  type="button"
                  :disabled="!calculation.total"
                  :aria-pressed="
                    initialPayment > 0 &&
                    initialPayment < calculation.total &&
                    initialPayment === halfPayment(calculation.total)
                  "
                  @click="pay(halfPayment(calculation.total))"
                >
                  DP 50%
                </button>
                <button
                  type="button"
                  :disabled="!calculation.total"
                  :aria-pressed="
                    initialPayment > 0 && initialPayment === calculation.total
                  "
                  @click="pay(calculation.total)"
                >
                  Lunas
                </button>
              </div>
              <template v-if="initialPayment > 0"
                ><label
                  >Metode pembayaran<select v-model="method">
                    <option
                      v-for="entry in paymentMethods"
                      :key="entry.value"
                      :value="entry.value"
                    >
                      {{ entry.label }}
                    </option>
                  </select></label
                ><label v-if="method === 'tunai'"
                  >Uang diterima (Rp)<input
                    v-model.number="tendered"
                    type="number"
                    :min="initialPayment"
                    max="100000000"
                    step="1"
                    required /></label
              ></template>
            </div>
            <div
              v-if="initialPayment > 0 && method === 'tunai'"
              class="ws-quick"
              role="group"
              aria-label="Uang diterima"
            >
              <button
                v-for="amount in cashSuggestions(Number(initialPayment))"
                :key="amount"
                type="button"
                :aria-pressed="tendered === amount"
                @click="tendered = amount"
              >
                {{
                  amount === Number(initialPayment)
                    ? "Uang pas"
                    : rupiah(amount)
                }}
              </button>
            </div>
            <p class="co-note">
              Semua metode dicatat manual. Pastikan dana telah diterima sebelum
              menyimpan pembayaran.
            </p>
            <p
              v-if="initialPayment > 0 && method === 'tunai'"
              class="notice compact"
              role="status"
            >
              {{
                shiftBusy
                  ? "Memeriksa shift kasir…"
                  : shift
                    ? "Shift aktif di outlet ini. Pembayaran masuk ke uang laci."
                    : "Shift kasir belum dibuka untuk outlet ini."
              }}
              <RouterLink
                v-if="!shiftBusy && !shift"
                to="/shifts"
                target="_blank"
                rel="noopener"
                class="text-link"
                >Buka kasir</RouterLink
              >
            </p>
            <button
              v-if="initialPayment > 0 &amp;&amp; method === 'tunai'"
              type="button"
              class="button secondary"
              :disabled="shiftBusy"
              @click="refreshShift"
            >
              Periksa shift kasir
            </button>
            <p v-if="shiftError" class="notice" role="alert">
              {{ shiftError }}
            </p>
            <label
              >Catatan order <small class="field-help">Opsional</small
              ><textarea v-model="notes" maxlength="1000" />
            </label>
          </section>
        </div>
        <aside class="panel co-summary">
          <h2>Ringkasan</h2>
          <p>{{ customer?.name || "Pelanggan belum dipilih" }}</p>
          <p class="co-note">
            {{
              lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0)
            }}
            unit · {{ channelLabel(channel) }}
          </p>
          <ul class="ws-cart">
            <li v-for="(line, index) in lines" :key="line.id">
              <span>{{ line.name || "Item " + (index + 1) }}</span
              ><strong>{{
                rupiah(
                  (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
                )
              }}</strong
              ><small
                >{{ line.quantity || 0 }} ×
                {{
                  line.kind === "product"
                    ? "Produk"
                    : line.serviceNames.join(", ") || "Belum ada layanan"
                }}</small
              >
            </li>
          </ul>
          <div class="co-summary-line">
            <span>Subtotal</span
            ><strong>{{ rupiah(calculation.subtotal) }}</strong>
          </div>
          <div v-if="calculation.discount" class="co-summary-line">
            <span>Diskon</span
            ><strong>−{{ rupiah(calculation.discount) }}</strong>
          </div>
          <div v-if="deliveryFee" class="co-summary-line">
            <span>Antar jemput</span
            ><strong>{{ rupiah(Number(deliveryFee)) }}</strong>
          </div>
          <div class="ws-total on-brand">
            <span>Total</span><strong>{{ rupiah(calculation.total) }}</strong>
          </div>
          <div class="co-summary-line">
            <span>Pembayaran awal</span
            ><strong>{{ rupiah(Number(initialPayment) || 0) }}</strong>
          </div>
          <div class="co-summary-line">
            <span>Sisa tagihan</span
            ><strong>{{ rupiah(calculation.balance) }}</strong>
          </div>
          <div
            v-if="method === 'tunai' && initialPayment > 0"
            class="co-summary-line"
          >
            <span>Kembalian</span><strong>{{ rupiah(change) }}</strong>
          </div>
          <p class="co-note">Estimasi {{ dateTime(dueAt) }}</p>
          <p v-if="submitError && !confirmation" class="notice" role="alert">
            {{ submitError }}
          </p>
          <button
            type="submit"
            class="button ws-submit"
            :disabled="saving || !lines.length"
          >
            Tinjau & buat order<span>{{ rupiah(calculation.total) }}</span>
          </button>
          <p class="co-note">Order baru dimulai dengan status Diproses.</p>
        </aside>
        <div class="ws-mobile-total on-brand">
          <span
            ><small>Total</small
            ><strong>{{ rupiah(calculation.total) }}</strong></span
          >
          <button type="submit" class="button" :disabled="saving">
            Tinjau order
          </button>
        </div>
      </form>
    </AsyncState>
    <div
      v-if="confirmation"
      class="modal-backdrop"
      @keydown.esc="!saving && (confirmation = false)"
    >
      <section
        v-dialog-focus
        role="dialog"
        aria-modal="true"
        aria-labelledby="co-create-title"
        class="modal-panel co-dialog"
      >
        <h2 id="co-create-title">Buat order ini?</h2>
        <p>
          {{ customer?.name }} · {{ lines.length }} item ·
          {{ channelLabel(channel) }}
        </p>
        <div class="co-summary-line">
          <span>Total tagihan</span
          ><strong>{{ rupiah(calculation.total) }}</strong>
        </div>
        <div class="co-summary-line">
          <span>Pembayaran awal</span
          ><strong
            >{{ rupiah(Number(initialPayment))
            }}<span v-if="initialPayment > 0">
              · {{ manualMethodLabel(method) }}</span
            ></strong
          >
        </div>
        <p class="co-note">
          Estimasi selesai {{ dateTime(dueAt) }}. Pastikan barang, layanan, dan
          pembayaran sudah sesuai.
        </p>
        <p v-if="submitError" class="notice" role="alert">{{ submitError }}</p>
        <div class="form-actions">
          <button
            type="button"
            class="button secondary"
            :disabled="saving"
            @click="confirmation = false"
          >
            Periksa lagi</button
          ><button
            type="button"
            class="button"
            :disabled="saving"
            @click="submit"
          >
            {{ saving ? "Menyimpan…" : "Ya, buat order" }}
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
