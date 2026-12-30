<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  ArrowLeft,
  Check,
  Download,
  MessageCircle,
  Pencil,
  Printer,
  RefreshCw,
  Tag,
  Wallet,
} from "lucide-vue-next";
import {
  cancelPosOrder,
  collectPosOrder,
  editPosOrder,
  getOpenShift,
  getPosOrder,
  listOrderLinks,
  listPosEvents,
  listPosPayments,
  recordPosPayment,
  setPosStatus,
  shareOrderLink,
} from "../data/commerce";
import { getSettings } from "../data/repository";
import {
  defaultPrinterPreferences,
  getPrinterPreferences,
} from "../data/printer";
import type {
  PosEvent,
  PosOrder,
  PosPayment,
  PosPaymentInput,
  Shift,
} from "../domain/commerce";
import {
  channelLabels,
  paymentMethods,
  posMessage,
  posMoney,
  refundable,
} from "../domain/commerce";
import { linkActive, linkUrl } from "../domain/order-links";
import type { OrderLink } from "../domain/order-links";
import { dateKey, dateTime, rupiah } from "../domain/business";
import { ApiError } from "../lib/api";
import { Timestamp } from "../lib/time";
import { whatsAppUrl } from "../lib/whatsapp";
import { errorText, useSettings, useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import { vDialogFocus } from "../components/commerce-dialog";
import CommerceInvoice from "./CommerceInvoice.vue";
import { useSession } from "../stores/session";
import {
  commerceInvoiceSnapshot,
  manualMethodLabel,
  posStatusLabel,
  sameItem,
} from "../lib/commerce-order-presentation";
import { downloadInvoicePDF, downloadInvoicePNG } from "../lib/invoice-export";
import { cashSuggestions } from "../lib/counter-shortcuts";
import { printNow } from "../lib/order-aftercare";
import OrderLinkBox from "../components/OrderLinkBox.vue";
import OrderLabels from "../components/OrderLabels.vue";
import {
  assignWork,
  finishWork,
  listEmployees,
  listOrderWork,
} from "../data/backoffice";
import type { Employee, Work } from "../domain/backoffice";
import "../commerce-orders.css";

const route = useRoute(),
  session = useSession(),
  settings = useSettings(),
  task = useTask(),
  mutation = useTask(),
  exportTask = useTask();
const order = ref<PosOrder>(),
  payments = ref<PosPayment[]>([]),
  events = ref<PosEvent[]>([]),
  warnings = ref<string[]>([]);
const shift = ref<Shift | null>(null),
  printer = ref({ ...defaultPrinterPreferences }),
  showInvoice = ref(false),
  copyStatus = ref("");
const paymentOpen = ref(false),
  paymentConfirm = ref(false),
  paymentOperation = ref(crypto.randomUUID());
const payment = reactive<PosPaymentInput>({
  kind: "payment",
  amount: 0,
  method: "tunai",
  tendered: 0,
  reason: "",
  refId: "",
});
const paymentError = ref(""),
  actionDialog = ref<"done" | "processing" | "collect" | "cancel">(),
  reason = ref("");
const actionId = computed(() => String(route.params.id));
const canCollect = computed(
  () =>
    !!order.value &&
    !order.value.cancelled &&
    !order.value.collected &&
    order.value.status === "done" &&
    order.value.balance === 0,
);
/** Pembayaran yang masih bisa dikembalikan atau dikoreksi, sesuai jenis yang dibuka. */
const refundablePayments = computed(() =>
  payments.value.filter((entry) => refundable(entry, payments.value) > 0),
);
const voidablePayments = computed(() =>
  order.value?.collected
    ? []
    : refundablePayments.value.filter(
        (entry) => refundable(entry, payments.value) === entry.amount,
      ),
);
const references = computed(() =>
  payment.kind === "void" ? voidablePayments.value : refundablePayments.value,
);
const reference = computed(() =>
  references.value.find((entry) => entry.id === payment.refId),
);
const amountLimit = computed(() =>
  payment.kind === "payment"
    ? order.value?.balance || 0
    : reference.value
      ? refundable(reference.value, payments.value)
      : 0,
);
const cashChange = computed(() =>
  payment.kind === "payment" && payment.method === "tunai"
    ? Math.max(0, Number(payment.tendered) - Number(payment.amount))
    : 0,
);
const work = ref<Work[]>([]),
  employees = ref<Employee[]>([]),
  workTask = useTask(),
  printLabels = ref(false);
const workOf = (index: number) =>
  work.value.find((entry) => entry.lineIndex === index);
/** Satu barang satu petugas: petugas dipilih di baris pertama barangnya. */
function crew(index: number) {
  const rows = sameItem(order.value?.lines || [], index);
  return {
    first: rows[0] === index,
    count: rows.length,
    name: rows.map(workOf).find(Boolean)?.employeeName || "",
    employeeId: rows.map(workOf).find(Boolean)?.employeeId || "",
    started: rows.some((row) => workOf(row)?.done),
  };
}
const isJob = (line: PosOrder["lines"][number]) =>
  line.kind === "service" || line.kind === "bundle";
async function loadWork(id: string) {
  try {
    const [jobs, people] = await Promise.all([
      listOrderWork(id),
      listEmployees(),
    ]);
    if (id !== actionId.value) return;
    work.value = jobs;
    employees.value = people.filter((person) => person.active);
  } catch (error) {
    if (id === actionId.value) workTask.error.value = errorText(error);
  }
}
async function assign(index: number, event: Event) {
  const employeeId = (event.target as HTMLSelectElement).value;
  if (!employeeId) return;
  await workTask.run(() => assignWork(actionId.value, index, employeeId));
  const failed = workTask.error.value;
  await loadWork(actionId.value);
  if (failed) workTask.error.value = failed;
}
async function finish(entry: Work) {
  if (
    (await workTask.run(async () => {
      await finishWork(entry.orderId, entry.lineIndex);
      return true;
    })) === true
  )
    await loadWork(actionId.value);
}
async function fetchOrder() {
  const id = actionId.value;
  const value = await getPosOrder(id);
  const [history, audit] = await Promise.all([
    listPosPayments(id),
    // Catatan aktivitas hanya dibuka server untuk pemilik.
    session.owner ? listPosEvents(id) : Promise.resolve([]),
  ]);
  if (id !== actionId.value) return;
  order.value = value;
  payments.value = history;
  events.value = newestFirst(audit);
  printer.value = getPrinterPreferences();
  // Shift failure does not hide an otherwise readable order. The mutation validates cash again.
  try {
    shift.value = await getOpenShift(value.outletId);
  } catch {
    shift.value = null;
  }
}
async function load() {
  await task.run(fetchOrder);
  if (order.value)
    await Promise.all([loadWork(actionId.value), loadLinks()]);
}
// Link untuk pelanggan: nota dan status.
const links = reactive<Partial<Record<OrderLink["kind"], OrderLink>>>({}),
  linkError = ref(""),
  linkTask = useTask();
async function loadLinks() {
  const id = actionId.value;
  try {
    const found = await listOrderLinks(id);
    if (id !== actionId.value) return;
    links.receipt = found.find((entry) => entry.kind === "receipt");
    links.tracking = found.find((entry) => entry.kind === "tracking");
    linkError.value = "";
  } catch (error) {
    if (id === actionId.value) linkError.value = errorText(error);
  }
}
/** Link yang dibuat atau dicabut ikut tercatat di aktivitas order. */
async function loadEvents() {
  const id = actionId.value;
  if (!session.owner) return;
  const found = await listPosEvents(id).catch(() => undefined);
  if (found && id === actionId.value) events.value = newestFirst(found);
}
const newestFirst = (rows: PosEvent[]) =>
  rows.sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
// Ubah jadwal, catatan, dan alamat antar. Barang dan harga tidak bisa diubah.
const editOpen = ref(false),
  conflict = ref(false),
  editForm = reactive({ date: "", time: "", notes: "", address: "" });
let editVersion = 0;
const dayOf = (value: PosOrder["dueAt"]) =>
  value ? dateKey(value.toMillis()) : "";
const clock = (value: PosOrder["dueAt"]) =>
  value
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
      }).format(value.toMillis())
    : "";
function openEdit() {
  const current = order.value!;
  Object.assign(editForm, {
    date: dayOf(current.dueAt),
    time: clock(current.dueAt),
    notes: current.notes,
    address: current.deliveryAddress,
  });
  editVersion = current.version;
  conflict.value = false;
  mutation.error.value = "";
  mutation.success.value = "";
  editOpen.value = true;
}
function editedDueAt(current: PosOrder) {
  const { date, time } = editForm;
  // Detik estimasi lama tidak tampil di formulir, jadi nilainya dipakai utuh.
  if (date === dayOf(current.dueAt) && time === clock(current.dueAt))
    return current.dueAt;
  const due = Date.parse(`${date}T${time}:00+07:00`);
  if (!Number.isFinite(due)) throw new Error("Isi tanggal dan jam selesai.");
  if (due < Date.now()) throw new Error("Pilih estimasi yang belum lewat.");
  return Timestamp.fromMillis(due);
}
async function saveEdit() {
  const ok = await mutation.run(async () => {
    const current = order.value!,
      edit = {
        dueAt: editedDueAt(current),
        notes: editForm.notes.trim(),
        deliveryAddress: editForm.address.trim(),
      };
    if (current.channel === "pickup_delivery" && !edit.deliveryAddress)
      throw new Error("Isi alamat antar jemput.");
    if (
      edit.dueAt === current.dueAt &&
      edit.notes === current.notes &&
      edit.deliveryAddress === current.deliveryAddress
    )
      throw new Error("Belum ada yang diubah.");
    try {
      await editPosOrder(actionId.value, edit, editVersion);
    } catch (error) {
      conflict.value =
        error instanceof ApiError && error.code === "ORDER_CHANGED";
      throw error;
    }
    return true;
  }, "Perubahan order tersimpan.");
  if (!ok) return;
  editOpen.value = false;
  await load();
}
async function reloadEdit() {
  try {
    await fetchOrder();
  } catch (error) {
    mutation.error.value = errorText(error);
    return;
  }
  if (order.value?.cancelled || order.value?.collected) editOpen.value = false;
  else openEdit();
}
function openPayment(kind: PosPaymentInput["kind"]) {
  Object.assign(payment, {
    kind,
    amount: kind === "payment" ? order.value?.balance || 0 : 0,
    method: "tunai",
    tendered: 0,
    reason: "",
    refId: "",
  });
  paymentOperation.value = crypto.randomUUID();
  paymentError.value = "";
  mutation.error.value = "";
  mutation.success.value = "";
  paymentOpen.value = true;
  paymentConfirm.value = false;
}
function chooseReference() {
  if (!reference.value) return;
  payment.amount = amountLimit.value;
  payment.method = reference.value.method;
  payment.tendered = amountLimit.value;
}
async function refreshShift() {
  await mutation.run(async () => {
    if (order.value) shift.value = await getOpenShift(order.value.outletId);
  });
}
function validatePayment(): PosPaymentInput {
  if (!order.value) throw new Error("Order belum dimuat.");
  const amount = posMoney(Number(payment.amount));
  if (amount <= 0) throw new Error("Nominal harus lebih dari nol.");
  if (payment.kind === "payment" && amount > order.value.balance)
    throw new Error("Pembayaran melebihi sisa tagihan.");
  if (payment.kind !== "payment" && !session.owner)
    throw new Error("Pengembalian dana dan koreksi hanya bisa dicatat pemilik toko.");
  if (payment.kind !== "payment" && !payment.reason.trim())
    throw new Error("Isi alasan refund atau koreksi.");
  if (payment.kind !== "payment") {
    if (!reference.value) throw new Error("Pilih pembayaran asalnya.");
    if (amount > amountLimit.value)
      throw new Error("Nominal melebihi sisa pembayaran yang dipilih.");
  }
  if (payment.method === "tunai" && !shift.value)
    throw new Error(
      "Buka shift kasir outlet ini sebelum mencatat pergerakan uang tunai.",
    );
  if (payment.kind === "payment" && payment.method === "tunai") {
    posMoney(Number(payment.tendered), "Uang diterima");
    if (Number(payment.tendered) < amount)
      throw new Error("Uang diterima kurang dari nominal pembayaran.");
  }
  return {
    ...payment,
    amount,
    tendered:
      payment.kind === "payment" && payment.method === "tunai"
        ? Number(payment.tendered)
        : amount,
    reason: payment.reason.trim(),
  };
}
function reviewPayment() {
  paymentError.value = "";
  try {
    validatePayment();
    paymentConfirm.value = true;
  } catch (error) {
    paymentError.value = errorText(error);
  }
}
async function savePayment() {
  paymentError.value = "";
  const result = await mutation.run(async () => {
    const input = validatePayment();
    await recordPosPayment(actionId.value, input, paymentOperation.value);
    return true;
  }, "Riwayat pembayaran diperbarui.");
  if (result) {
    paymentOpen.value = false;
    paymentConfirm.value = false;
    await load();
  }
}
function confirmAction(action: "done" | "processing" | "collect" | "cancel") {
  actionDialog.value = action;
  reason.value = "";
  mutation.error.value = "";
  mutation.success.value = "";
}
async function commitAction() {
  const result = await mutation.run(async () => {
    if (actionDialog.value === "collect") await collectPosOrder(actionId.value);
    else if (actionDialog.value === "cancel") {
      if (!reason.value.trim()) throw new Error("Isi alasan pembatalan.");
      await cancelPosOrder(actionId.value, reason.value.trim());
    } else {
      if (actionDialog.value === "processing" && !reason.value.trim())
        throw new Error("Isi alasan mengembalikan order ke Diproses.");
      await setPosStatus(
        actionId.value,
        actionDialog.value === "done" ? "done" : "processing",
        reason.value.trim(),
      );
    }
    return true;
  }, "Status order sudah diubah.");
  if (result) {
    actionDialog.value = undefined;
    await load();
  }
}
async function exportInvoice(format: "png" | "pdf") {
  await exportTask.run(async () => {
    const current = await getPosOrder(actionId.value);
    printer.value = getPrinterPreferences();
    const snapshot = commerceInvoiceSnapshot(
      current,
      await getSettings(),
      printer.value.showTerms,
    );
    if (format === "png") await downloadInvoicePNG(snapshot);
    else await downloadInvoicePDF(snapshot);
  }, "Nota sudah diunduh.");
}
async function printInvoice(labels = false) {
  await exportTask.run(async () => {
    await fetchOrder();
    settings.value = await getSettings();
    showInvoice.value = true;
    printLabels.value = labels;
    await nextTick();
    await printNow();
    printLabels.value = false;
  });
}
const receiptText = computed(() => {
  const current = order.value;
  if (!current) return "";
  return [
    settings.value.name,
    `Nota ${current.number}`,
    `Pelanggan: ${current.customerName}`,
    `Outlet: ${current.outletName}`,
    [
      channelLabels[current.channel],
      current.dropPointName,
      current.deliveryAddress,
    ]
      .filter(Boolean)
      .join(": "),
    `Estimasi: ${current.dueAt ? dateTime(current.dueAt) : "menyusul"}`,
    "",
    ...current.lines.map(
      (line) =>
        `${line.name} × ${line.quantity}\n${line.serviceNames.join(", ")}\n${rupiah(line.quantity * line.unitPrice)}`,
    ),
    "",
    `Subtotal: ${rupiah(current.subtotal)}`,
    `Diskon: ${rupiah(current.discount)}`,
    current.deliveryFee ? `Antar jemput: ${rupiah(current.deliveryFee)}` : "",
    `Total: ${rupiah(current.total)}`,
    `Pembayaran bersih: ${rupiah(current.paid)}`,
    `Sisa: ${rupiah(current.balance)}`,
    `Status: ${posStatusLabel(current)}`,
    ...(current.notes ? [`Catatan: ${current.notes}`] : []),
    printer.value.showTerms ? settings.value.terms : "",
    "Terima kasih.",
  ]
    .filter(Boolean)
    .join("\n");
});
const whatsappUrl = (text: string) =>
  whatsAppUrl(order.value!.customerPhone, text);
// Kabar singkat memakai template dari Pengaturan toko, sesuai tahap order.
const update = computed(() => {
  const current = order.value;
  if (!current || current.cancelled || current.collected) return null;
  const ready = current.status === "done",
    link = linkActive(links.tracking) ? linkUrl(links.tracking!) : "",
    template = ready
      ? settings.value.readyTemplate
      : settings.value.receivedTemplate;
  const text = posMessage(
    current,
    settings.value,
    ready ? "ready" : "received",
    link,
  ).trim();
  return text
    ? {
        label: ready ? "Kabari siap diambil" : "Kabari sudah diterima",
        text,
        needsLink: !link && template.includes("{link}"),
      }
    : null;
});
/** Pesannya memakai {link}, jadi link status dibuat dulu sebelum WhatsApp dibuka. */
async function prepareUpdate(event: MouseEvent) {
  if (!update.value?.needsLink) return;
  event.preventDefault();
  const id = actionId.value;
  const made = await linkTask.run(
    () => shareOrderLink(id, "tracking"),
    "Link status siap. Jika WhatsApp belum terbuka, tekan tombolnya sekali lagi.",
  );
  if (!made || id !== actionId.value) return;
  links.tracking = made;
  void loadEvents();
  if (update.value)
    window.open(whatsappUrl(update.value.text), "_blank", "noopener,noreferrer");
}
async function copyReceipt() {
  try {
    await navigator.clipboard.writeText(receiptText.value);
    copyStatus.value = "Nota sudah disalin. Tinggal tempel di chat.";
  } catch {
    copyStatus.value =
      "Penyalinan otomatis tidak tersedia. Unduh nota PNG atau PDF.";
  }
}
watch(
  actionId,
  () => {
    order.value = undefined;
    work.value = [];
    warnings.value = [];
    showInvoice.value = !!route.query.baru;
    paymentOpen.value = false;
    actionDialog.value = undefined;
    editOpen.value = false;
    links.receipt = links.tracking = undefined;
    linkError.value = linkTask.error.value = linkTask.success.value = "";
    void load().then(async () => {
      const { baru, nota, label } = route.query;
      if (!baru && !nota && !label) return;
      if (baru && order.value)
        mutation.success.value = "Order tersimpan. Ini notanya.";
      const { orderWarnings, ...state } = history.state || {};
      if (baru && Array.isArray(orderWarnings))
        warnings.value = orderWarnings.map(String);
      // Hapus penanda supaya muat ulang halaman tidak mencetak lagi.
      history.replaceState(state, "", route.path);
      if (nota && order.value) await printInvoice();
      if (label && order.value) await printInvoice(true);
    });
  },
  { immediate: true },
);
// Tahap yang sedang berjalan; 4 berarti seluruh tahap selesai.
const steps = [
  { label: "Diterima", hint: "Nota dibuat" },
  { label: "Diproses", hint: "Sedang dikerjakan" },
  { label: "Selesai", hint: "Siap diambil" },
  { label: "Diambil", hint: "Diserahkan ke pelanggan" },
];
const stage = computed(() =>
  order.value?.collected ? 4 : order.value?.status === "done" ? 3 : 1,
);
</script>
<template>
  <div class="co-page">
    <section class="page-heading">
      <div>
        <RouterLink to="/orders" class="text-link"
          ><ArrowLeft :size="16" /> Kembali ke order</RouterLink
        >
        <h1>Detail order</h1>
        <p v-if="order" class="co-document-number">{{ order.number }}</p>
        <p v-if="order">
          Dibuat {{ dateTime(order.createdAt) }} · {{ order.outletName }}
        </p>
      </div>
      <div class="co-actions">
        <button
          type="button"
          class="button secondary"
          :disabled="task.busy.value || mutation.busy.value"
          @click="load"
        >
          <RefreshCw :size="17" />Perbarui</button
        ><button
          v-if="order"
          type="button"
          class="button"
          @click="showInvoice = !showInvoice"
        >
          <Printer :size="17" />{{
            showInvoice ? "Tutup nota" : "Nota & printer"
          }}
        </button>
      </div>
    </section>
    <AsyncState
      :loading="task.busy.value && !order"
      :error="task.error.value"
      @retry="load"
      ><template v-if="order">
        <p v-if="mutation.success.value" class="notice compact" role="status">
          {{ mutation.success.value }}
        </p>
        <p
          v-for="warning in warnings"
          :key="warning"
          class="notice"
          role="alert"
        >
          {{ warning }}
        </p>
        <p
          v-if="
            mutation.error.value && !actionDialog && !paymentOpen && !editOpen
          "
          class="notice"
          role="alert"
        >
          {{ mutation.error.value }}
        </p>
        <section v-if="showInvoice" class="panel co-section co-invoice-panel">
          <div class="panel-heading">
            <div>
              <h2>Nota & printer</h2>
              <p>
                {{ printer.format.toUpperCase() }} ·
                {{ printer.copies }} salinan
              </p>
            </div>
            <RouterLink to="/printer" class="text-link"
              >Pengaturan printer</RouterLink
            >
          </div>
          <div class="co-actions">
            <button
              type="button"
              class="button"
              :disabled="exportTask.busy.value"
              @click="printInvoice()"
            >
              <Printer :size="17" />Cetak nota</button
            ><button
              type="button"
              class="button secondary"
              :disabled="exportTask.busy.value"
              @click="printInvoice(true)"
            >
              <Tag :size="17" />Cetak label</button
            ><button
              type="button"
              class="button secondary"
              :disabled="exportTask.busy.value"
              @click="exportInvoice('png')"
            >
              <Download :size="17" />PNG</button
            ><button
              type="button"
              class="button secondary"
              :disabled="exportTask.busy.value"
              @click="exportInvoice('pdf')"
            >
              <Download :size="17" />PDF</button
            ><a
              v-if="update"
              :href="whatsappUrl(update.text)"
              target="_blank"
              rel="noopener noreferrer"
              class="button secondary"
              :aria-disabled="linkTask.busy.value"
              @click="prepareUpdate"
              ><MessageCircle :size="17" />{{
                linkTask.busy.value ? "Menyiapkan link…" : update.label
              }}</a
            ><a
              :href="whatsappUrl(receiptText)"
              target="_blank"
              rel="noopener noreferrer"
              class="button secondary"
              ><MessageCircle :size="17" />Kirim nota lengkap</a
            ><button
              type="button"
              class="button secondary"
              @click="copyReceipt"
            >
              Salin nota
            </button>
          </div>
          <p class="co-note">
            Cetak melalui dialog perangkat. WhatsApp membuka pesan untuk Anda
            periksa dan kirim sendiri.
          </p>
          <p v-if="copyStatus" class="notice compact" role="status">
            {{ copyStatus }}
          </p>
          <p v-if="exportTask.error.value" class="notice" role="alert">
            {{ exportTask.error.value }}
          </p>
          <p v-if="exportTask.success.value" role="status" class="co-note">
            {{ exportTask.success.value }}
          </p>
          <p v-if="linkTask.success.value" class="notice compact" role="status">
            {{ linkTask.success.value }}
          </p>
          <p v-if="linkTask.error.value" class="notice" role="alert">
            {{ linkTask.error.value }}
          </p>
          <p v-if="linkError" class="notice" role="alert">
            Link pelanggan belum terbaca. {{ linkError }}
            <button type="button" class="text-link" @click="loadLinks">
              Coba lagi
            </button>
          </p>
          <template v-else
            ><OrderLinkBox
              v-model="links.tracking"
              kind="tracking"
              :order="order"
              @changed="loadEvents" /><OrderLinkBox
              v-model="links.receipt"
              kind="receipt"
              :order="order"
              @changed="loadEvents"
          /></template>
          <div class="co-print-area co-invoice-wrap">
            <OrderLabels v-if="printLabels" :order="order" />
            <div
              v-for="copy in printer.copies"
              :key="copy"
              v-show="!printLabels"
              class="co-print-copy"
              :class="{ 'co-print-only': copy > 1 }"
            >
              <CommerceInvoice
                :order="order"
                :settings="settings"
                :format="printer.format"
                :show-terms="printer.showTerms"
              />
            </div>
          </div>
        </section>
        <ol
          v-if="!order.cancelled"
          class="panel ws-steps"
          aria-label="Tahapan order"
        >
          <li
            v-for="(step, index) in steps"
            :key="step.label"
            :class="{ done: index < stage, current: index === stage }"
            :aria-current="index === stage ? 'step' : undefined"
          >
            <span><Check v-if="index < stage" :size="15" /></span>
            <strong>{{ step.label }}</strong
            ><small>{{ step.hint }}</small>
          </li>
        </ol>
        <div class="co-layout co-layout-detail">
          <div class="co-main">
            <section class="panel co-section">
              <div class="panel-heading">
                <div>
                  <h2>{{ order.customerName }}</h2>
                  <p>{{ order.customerPhone }}</p>
                </div>
                <span
                  class="badge"
                  :class="{
                    green: order.status === 'done' && !order.cancelled,
                    neutral: order.cancelled,
                  }"
                  >{{ posStatusLabel(order) }}</span
                >
              </div>
              <dl class="co-detail-facts">
                <div>
                  <dt>Jalur penerimaan</dt>
                  <dd>{{ channelLabels[order.channel] }}</dd>
                </div>
                <div>
                  <dt>Estimasi selesai</dt>
                  <dd>{{ order.dueAt ? dateTime(order.dueAt) : "Belum ditentukan" }}</dd>
                </div>
                <div v-if="order.dropPointName">
                  <dt>Drop point</dt>
                  <dd>{{ order.dropPointName }}</dd>
                </div>
                <div v-if="order.deliveryAddress">
                  <dt>Alamat antar jemput</dt>
                  <dd>{{ order.deliveryAddress }}</dd>
                </div>
                <div v-if="order.notes">
                  <dt>Catatan</dt>
                  <dd>{{ order.notes }}</dd>
                </div>
              </dl>
              <div
                v-if="!order.cancelled && !order.collected"
                class="co-actions"
              >
                <button
                  type="button"
                  class="button secondary"
                  :disabled="mutation.busy.value || !session.online"
                  @click="openEdit"
                >
                  <Pencil :size="16" />{{
                    order.channel === "pickup_delivery"
                      ? "Ubah jadwal, alamat, catatan"
                      : "Ubah jadwal & catatan"
                  }}
                </button>
              </div>
            </section>
            <section class="panel co-section">
              <h2>Barang, layanan & produk</h2>
              <div>
                <article
                  v-for="(line, index) in order.lines"
                  :key="line.id"
                  class="co-detail-line"
                >
                  <div class="co-line-copy">
                    <strong>{{ line.name }}</strong>
                    <p>
                      {{
                        line.serviceNames.join(", ") ||
                        (line.kind === "product"
                          ? "Produk"
                          : line.kind === "membership"
                            ? "Paket member"
                            : "Layanan")
                      }}<span v-if="line.kind === 'bundle'">
                        · Harga paket</span
                      >
                    </p>
                    <p>
                      {{ line.quantity }} × {{ rupiah(line.unitPrice)
                      }}<span
                        v-if="
                          line.catalogPrice !== undefined &&
                          line.catalogPrice !== line.unitPrice
                        "
                      >
                        · harga katalog {{ rupiah(line.catalogPrice) }}</span
                      >
                    </p>
                    <p v-if="line.notes">{{ line.notes }}</p>
                    <div
                      v-if="isJob(line) && (employees.length || workOf(index))"
                      class="co-worker"
                    >
                      <span v-if="workOf(index)?.done" class="badge green"
                        >Dikerjakan {{ workOf(index)!.employeeName }}</span
                      ><template v-else-if="!order.cancelled"
                        ><select
                          v-if="crew(index).first && !crew(index).started"
                          :aria-label="
                            crew(index).count > 1
                              ? `Petugas untuk ${crew(index).count} layanan pada barang ini`
                              : 'Petugas untuk ' + line.name
                          "
                          :value="crew(index).employeeId"
                          :disabled="workTask.busy.value || !session.online"
                          @change="assign(index, $event)"
                        >
                          <option value="" disabled>Pilih petugas</option>
                          <option
                            v-for="person in employees"
                            :key="person.id"
                            :value="person.id"
                          >
                            {{ person.name }}
                          </option></select
                        ><span v-else-if="crew(index).name"
                          >Petugas {{ crew(index).name }}</span
                        ><button
                          v-if="workOf(index)"
                          type="button"
                          class="text-link"
                          :disabled="workTask.busy.value"
                          @click="finish(workOf(index)!)"
                        >
                          Sudah dikerjakan
                        </button>
                        <small v-if="crew(index).first && crew(index).count > 1"
                          >Untuk semua layanan pada barang ini</small
                        ></template
                      >
                    </div>
                  </div>
                  <strong>{{ rupiah(line.quantity * line.unitPrice) }}</strong>
                </article>
              </div>
              <p v-if="workTask.error.value" class="notice" role="alert">
                {{ workTask.error.value }}
              </p>
            </section>
            <section class="panel co-section">
              <div class="panel-heading">
                <h2>Riwayat pembayaran</h2>
                <span class="badge" :class="{ green: order.balance === 0 }">{{
                  order.balance === 0 ? "Lunas" : "Belum lunas"
                }}</span>
              </div>
              <p v-if="!payments.length" class="co-note">
                Belum ada pembayaran. DP atau pelunasan akan tercatat di sini.
              </p>
              <ul v-else class="co-history">
                <li v-for="entry in payments" :key="entry.id">
                  <div>
                    <strong
                      >{{
                        entry.kind === "payment"
                          ? "Pembayaran"
                          : entry.kind === "refund"
                            ? "Refund"
                            : "Koreksi pembayaran"
                      }}
                      · {{ manualMethodLabel(entry.method) }}</strong
                    >
                    <p>{{ dateTime(entry.createdAt) }}</p>
                    <p v-if="entry.reason">{{ entry.reason }}</p>
                    <small
                      v-if="
                        entry.kind === 'payment' && entry.method === 'tunai'
                      "
                      >Diterima {{ rupiah(entry.tendered) }} · Kembali
                      {{ rupiah(entry.change) }}</small
                    >
                  </div>
                  <strong
                    >{{ entry.kind === "payment" ? "+" : "−"
                    }}{{ rupiah(entry.amount) }}</strong
                  >
                </li>
              </ul>
              <div v-if="session.owner && !order.cancelled" class="co-actions">
                <button
                  class="button secondary"
                  type="button"
                  :disabled="mutation.busy.value || !refundablePayments.length"
                  @click="openPayment('refund')"
                >
                  Catat refund</button
                ><button
                  class="button secondary"
                  type="button"
                  :disabled="mutation.busy.value || !voidablePayments.length"
                  @click="openPayment('void')"
                >
                  Koreksi pembayaran
                </button>
              </div>
            </section>
            <section v-if="session.owner" class="panel co-section">
              <h2>Aktivitas order</h2>
              <p v-if="!events.length" class="co-note">
                Belum ada aktivitas yang tercatat.
              </p>
              <ul v-else class="co-history">
                <li v-for="entry in events" :key="entry.id">
                  <div>
                    <strong>{{ entry.label }}</strong>
                    <p v-if="entry.reason">{{ entry.reason }}</p>
                    <p v-for="change in entry.changes" :key="change">
                      {{ change }}
                    </p>
                    <small v-if="entry.actor">Petugas: {{ entry.actor }}</small>
                  </div>
                  <small>{{ dateTime(entry.createdAt) }}</small>
                </li>
              </ul>
            </section>
          </div>
          <aside class="panel co-summary">
            <h2>Tagihan</h2>
            <div class="co-summary-line">
              <span>Subtotal</span><strong>{{ rupiah(order.subtotal) }}</strong>
            </div>
            <div v-if="order.discount" class="co-summary-line">
              <span>{{ order.discountInput?.label || "Diskon" }}</span
              ><strong>−{{ rupiah(order.discount) }}</strong>
            </div>
            <div v-if="order.deliveryFee" class="co-summary-line">
              <span>Antar jemput</span
              ><strong>{{ rupiah(order.deliveryFee) }}</strong>
            </div>
            <div class="co-summary-line">
              <span>Total</span><strong>{{ rupiah(order.total) }}</strong>
            </div>
            <div class="co-summary-line">
              <span>Pembayaran bersih</span
              ><strong>{{ rupiah(order.paid) }}</strong>
            </div>
            <div class="ws-total">
              <span>{{ order.balance ? "Sisa tagihan" : "Sudah lunas" }}</span
              ><strong>{{ rupiah(order.balance || order.total) }}</strong>
            </div>
            <template v-if="!order.cancelled"
              ><button
                v-if="order.balance > 0 && !order.collected"
                type="button"
                class="button"
                :disabled="mutation.busy.value"
                @click="openPayment('payment')"
              >
                <Wallet :size="18" />Catat pembayaran</button
              ><template v-if="!order.collected"
                ><button
                  v-if="order.status === 'processing'"
                  type="button"
                  class="button secondary"
                  :disabled="mutation.busy.value"
                  @click="confirmAction('done')"
                >
                  <Check :size="17" />Tandai selesai</button
                ><button
                  v-else
                  type="button"
                  class="button secondary"
                  :disabled="mutation.busy.value || !canCollect"
                  @click="confirmAction('collect')"
                >
                  Tandai sudah diambil
                </button>
                <p
                  v-if="order.status === 'done' && order.balance > 0"
                  class="co-note"
                >
                  Lunasi tagihan sebelum pengambilan.
                </p>
                <button
                  v-if="session.owner && order.status === 'done'"
                  type="button"
                  class="text-link"
                  @click="confirmAction('processing')"
                >
                  Kembalikan ke Diproses
                </button></template
              >
              <p v-else class="co-note">
                Barang telah diserahkan kepada pelanggan.
              </p>
              <template v-if="session.owner && !order.collected"
                ><button
                  type="button"
                  class="text-link danger-text"
                  :disabled="mutation.busy.value"
                  @click="confirmAction('cancel')"
                >
                  Batalkan order
                </button>
                <p v-if="order.paid > 0" class="co-note">
                  Kembalikan atau koreksi pembayaran sebelum membatalkan order.
                </p></template
              ></template
            >
            <p v-else class="notice compact">Order dibatalkan.</p>
          </aside>
        </div>
      </template></AsyncState>

    <div
      v-if="paymentOpen"
      class="modal-backdrop"
      @keydown.esc="!mutation.busy.value && (paymentOpen = false)"
    >
      <section
        v-dialog-focus
        class="modal-panel co-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="co-payment-title"
      >
        <h2 id="co-payment-title">
          {{
            payment.kind === "payment"
              ? "Catat pembayaran"
              : payment.kind === "refund"
                ? "Catat pengembalian dana"
                : "Koreksi pembayaran keliru"
          }}
        </h2>
        <p class="co-note">
          {{
            payment.kind === "void"
              ? "Koreksi membalik penuh pembayaran yang dipilih. Riwayat asli tetap tersimpan."
              : "Pencatatan manual. Pastikan dana sudah diterima atau dikembalikan."
          }}
        </p>
        <p v-if="payment.kind === 'refund' && order?.collected" class="co-note">
          Poin dari order ini ikut berkurang sebanding dengan uang yang
          dikembalikan. Poin yang pernah ditukar tidak kembali.
        </p>
        <form
          class="co-main"
          @submit.prevent="paymentConfirm ? savePayment() : reviewPayment()"
        >
          <template v-if="!paymentConfirm"
            ><label v-if="payment.kind !== 'payment'"
              >Pembayaran asli<select
                v-model="payment.refId"
                required
                @change="chooseReference"
              >
                <option value="" disabled>Pilih pembayaran</option>
                <option
                  v-for="entry in references"
                  :key="entry.id"
                  :value="entry.id"
                >
                  {{ dateTime(entry.createdAt) }} ·
                  {{ manualMethodLabel(entry.method) }} ·
                  {{ rupiah(refundable(entry, payments)) }}
                </option>
              </select></label
            ><label
              >Nominal (Rp)<input
                v-model.number="payment.amount"
                type="number"
                min="1"
                :max="amountLimit"
                step="1"
                :disabled="payment.kind === 'void'"
                required /></label
            ><label
              >Metode pembayaran<select
                v-model="payment.method"
                :disabled="payment.kind === 'void'"
              >
                <option
                  v-for="entry in paymentMethods"
                  :key="entry.value"
                  :value="entry.value"
                >
                  {{ entry.label }}
                </option>
              </select></label
            ><label
              v-if="payment.kind === 'payment' && payment.method === 'tunai'"
              >Uang diterima (Rp)<input
                v-model.number="payment.tendered"
                type="number"
                :min="payment.amount"
                max="100000000"
                step="1"
                required /></label>
            <div
              v-if="payment.kind === 'payment' && payment.method === 'tunai'"
              class="ws-quick"
              role="group"
              aria-label="Uang diterima"
            >
              <button
                v-for="amount in cashSuggestions(Number(payment.amount))"
                :key="amount"
                type="button"
                :aria-pressed="Number(payment.tendered) === amount"
                @click="payment.tendered = amount"
              >
                {{
                  amount === Number(payment.amount) ? "Uang pas" : rupiah(amount)
                }}
              </button>
            </div
            ><label v-if="payment.kind !== 'payment'"
              >Alasan<textarea
                v-model="payment.reason"
                required
                maxlength="1000"
              />
            </label>
            <p
              v-if="payment.method === 'tunai' && !shift"
              class="notice compact"
            >
              Shift kasir outlet ini belum terbuka.
              <RouterLink
                to="/shifts"
                target="_blank"
                rel="noopener"
                class="text-link"
                >Buka kasir</RouterLink
              >
            </p>
            <button
              v-if="payment.method === 'tunai'"
              type="button"
              class="button secondary"
              :disabled="mutation.busy.value"
              @click="refreshShift"
            >
              Periksa shift kasir
            </button></template
          ><template v-else
            ><div class="co-summary-line">
              <span>{{
                payment.kind === "payment"
                  ? "Pembayaran"
                  : payment.kind === "refund"
                    ? "Refund"
                    : "Koreksi"
              }}</span
              ><strong>{{ rupiah(Number(payment.amount)) }}</strong>
            </div>
            <p>{{ manualMethodLabel(payment.method) }}</p>
            <p v-if="payment.reason">{{ payment.reason }}</p>
            <div
              v-if="payment.kind === 'payment' && payment.method === 'tunai'"
              class="co-summary-line"
            >
              <span>Kembalian</span><strong>{{ rupiah(cashChange) }}</strong>
            </div>
            <p class="notice compact">
              Transaksi ini akan ditambahkan ke riwayat pembayaran.
            </p></template
          >
          <p
            v-if="paymentError || mutation.error.value"
            class="notice"
            role="alert"
          >
            {{ paymentError || mutation.error.value }}
          </p>
          <div class="form-actions">
            <button
              type="button"
              class="button secondary"
              :disabled="mutation.busy.value"
              @click="
                paymentConfirm
                  ? (paymentConfirm = false)
                  : (paymentOpen = false)
              "
            >
              {{ paymentConfirm ? "Periksa lagi" : "Batal" }}</button
            ><button
              type="submit"
              class="button"
              :disabled="mutation.busy.value"
            >
              {{
                mutation.busy.value
                  ? "Menyimpan…"
                  : paymentConfirm
                    ? "Ya, simpan pencatatan"
                    : "Tinjau pembayaran"
              }}
            </button>
          </div>
        </form>
      </section>
    </div>
    <div
      v-if="editOpen"
      class="modal-backdrop"
      @keydown.esc="!mutation.busy.value && (editOpen = false)"
    >
      <section
        v-dialog-focus
        class="modal-panel co-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="co-edit-title"
      >
        <h2 id="co-edit-title">Ubah detail order</h2>
        <p class="co-note">
          Barang, harga, dan pembayaran tidak berubah. Perubahannya tercatat di
          aktivitas order.
        </p>
        <form class="co-main" novalidate @submit.prevent="saveEdit">
          <div class="form-grid">
            <label
              >Tanggal selesai<input v-model="editForm.date" type="date" /></label
            ><label
              >Jam (WIB)<input v-model="editForm.time" type="time"
            /></label>
          </div>
          <label v-if="order?.channel === 'pickup_delivery'"
            >Alamat antar jemput<textarea
              v-model="editForm.address"
              maxlength="1000"
            />
          </label>
          <label
            >Catatan<textarea v-model="editForm.notes" maxlength="1000" />
          </label>
          <p v-if="mutation.error.value" class="notice" role="alert">
            {{ mutation.error.value }}
            <button
              v-if="conflict"
              type="button"
              class="text-link"
              :disabled="mutation.busy.value"
              @click="reloadEdit"
            >
              Muat isi terbaru
            </button>
          </p>
          <div class="form-actions">
            <button
              type="button"
              class="button secondary"
              :disabled="mutation.busy.value"
              @click="editOpen = false"
            >
              Batal</button
            ><button
              type="submit"
              class="button"
              :disabled="mutation.busy.value || !session.online"
            >
              {{ mutation.busy.value ? "Menyimpan…" : "Simpan perubahan" }}
            </button>
          </div>
        </form>
      </section>
    </div>
    <div
      v-if="actionDialog"
      class="modal-backdrop"
      @keydown.esc="!mutation.busy.value && (actionDialog = undefined)"
    >
      <section
        v-dialog-focus
        class="modal-panel co-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="co-action-title"
      >
        <h2 id="co-action-title">
          {{
            actionDialog === "done"
              ? "Selesaikan pengerjaan?"
              : actionDialog === "processing"
                ? "Kembalikan ke Diproses?"
                : actionDialog === "collect"
                  ? "Konfirmasi pengambilan"
                  : "Batalkan order?"
          }}
        </h2>
        <p>
          {{
            actionDialog === "done"
              ? "Pastikan semua barang dan layanan dalam order telah selesai."
              : actionDialog === "collect"
                ? "Pastikan barang sudah diserahkan dan tagihan telah lunas."
                : actionDialog === "cancel"
                  ? "Order yang dibatalkan tetap tersimpan untuk riwayat usaha."
                  : "Perubahan progres dan alasannya akan dicatat dalam aktivitas order."
          }}
        </p>
        <label v-if="actionDialog === 'cancel' || actionDialog === 'processing'"
          >Alasan<textarea v-model="reason" maxlength="1000" />
        </label>
        <p
          v-if="actionDialog === 'collect' && !canCollect"
          class="notice"
          role="alert"
        >
          Order harus selesai dan tagihan lunas sebelum pengambilan.
        </p>
        <p
          v-if="actionDialog === 'cancel' && (order?.paid || 0) > 0"
          class="notice"
        >
          Kembalikan atau koreksi pembayaran sebelum membatalkan order.
        </p>
        <p v-if="mutation.error.value" class="notice" role="alert">
          {{ mutation.error.value }}
        </p>
        <div class="form-actions">
          <button
            type="button"
            class="button secondary"
            :disabled="mutation.busy.value"
            @click="actionDialog = undefined"
          >
            Kembali</button
          ><button
            type="button"
            class="button"
            :disabled="
              mutation.busy.value ||
              (actionDialog === 'collect' && !canCollect) ||
              (actionDialog === 'cancel' && (order?.paid || 0) > 0)
            "
            @click="commitAction"
          >
            {{ mutation.busy.value ? "Menyimpan…" : "Ya, konfirmasi" }}
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
