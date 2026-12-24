<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Timestamp } from "firebase/firestore";
import {
  ArrowLeft,
  Check,
  Download,
  MessageCircle,
  Pencil,
  Printer,
  RefreshCw,
  Tag,
  Truck,
  Wallet,
} from "lucide-vue-next";
import {
  cancelPosOrder,
  collectPosOrder,
  editPosOrder,
  findPosOrder,
  getOpenShift,
  getPosOrder,
  listPosEvents,
  listPosPayments,
  recordPosPayment,
  setPosStatus,
} from "../data/commerce";
import { orderTracks } from "../data/order-tracks";
import { trackActive } from "../domain/order-tracks";
import type { OrderTrack } from "../domain/order-tracks";
import { trackUrl } from "../lib/track-link";
import { getSettings } from "../data/repository";
import {
  defaultPrinterPreferences,
  getPrinterPreferences,
} from "../data/printer";
import type {
  PosOrder,
  PosOrderEdit,
  PosPayment,
  PosPaymentInput,
  Shift,
} from "../domain/commerce";
import { paymentMethods, posMessage, posMoney } from "../domain/commerce";
import { dateKey, dateTime, rupiah } from "../domain/business";
import { errorText, useSettings, useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import { vDialogFocus } from "../components/commerce-dialog";
import CommerceInvoice from "./CommerceInvoice.vue";
import OrderInvoiceLink from "../components/OrderInvoiceLink.vue";
import OrderTrackLink from "../components/OrderTrackLink.vue";
import { useSession } from "../stores/session";
import {
  channelLabel,
  commerceInvoiceSnapshot,
  manualMethodLabel,
  posStatusLabel,
  slipProblem,
} from "../lib/commerce-order-presentation";
import { downloadInvoicePDF, downloadInvoicePNG } from "../lib/invoice-export";
import { cashSuggestions } from "../lib/counter-shortcuts";
import { following, followUpOrder, printNow } from "../lib/order-aftercare";
import {
  canRecreate,
  recreateReason,
  replacementId,
} from "../lib/order-recreate";
import OrderLabels from "../components/OrderLabels.vue";
import { orderTag } from "../lib/order-number";
import ShippingSlip from "../components/ShippingSlip.vue";
import { backoffice } from "../data/backoffice";
import { memberActive, productOfLine } from "../domain/backoffice";
import type { Employee, FollowUp, Work } from "../domain/backoffice";
import "../commerce-orders.css";

const route = useRoute(),
  router = useRouter(),
  session = useSession(),
  settings = useSettings(),
  task = useTask(),
  mutation = useTask(),
  exportTask = useTask();
const order = ref<PosOrder>(),
  payments = ref<PosPayment[]>([]),
  events = ref<
    {
      id?: string;
      kind?: string;
      reason?: string;
      actor?: string;
      createdBy?: string;
      status?: string;
      before?: PosOrderEdit;
      after?: PosOrderEdit;
      createdAt?: PosOrder["createdAt"];
    }[]
  >([]);
const shift = ref<Shift | null>(null),
  printer = ref({ ...defaultPrinterPreferences }),
  printerError = ref(""),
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
  actionDialog = ref<
    "done" | "processing" | "collect" | "cancel" | "recreate"
  >(),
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
const voidablePayments = computed(() =>
  order.value?.collected
    ? []
    : payments.value.filter(
        (entry) =>
          entry.kind === "payment" &&
          entry.amount <= (order.value?.paid || 0) &&
          !payments.value.some(
            (other) => other.kind === "void" && other.refId === entry.id,
          ),
      ),
);
const cashChange = computed(() =>
  payment.kind === "payment" && payment.method === "tunai"
    ? Math.max(0, Number(payment.tendered) - Number(payment.amount))
    : 0,
);
const eventLabel = (kind = "") =>
  (
    ({
      create: "Order dibuat",
      status: "Progres diperbarui",
      collect: "Order diambil",
      cancel: "Order dibatalkan",
      edit: "Detail order diubah",
      payment: "Pembayaran dicatat",
      refund: "Pengembalian dana",
      void: "Pembayaran dikoreksi",
    }) as Record<string, string>
  )[kind] || "Order diperbarui";
const eventActorLabel = (actor?: string) =>
  actor && actor === session.user?.uid
    ? session.member?.name || "Petugas toko"
    : "Petugas toko";
// Pembagian kerja, stok, dan poin menempel di order lewat modul pengelolaan.
const work = ref<Work[]>([]),
  employees = ref<Employee[]>([]),
  workTask = useTask(),
  aftercare = ref(""),
  printKind = ref<"nota" | "label" | "resi">("nota");
// Tanda dari server: stok atau petugas order ini belum selesai dicatat.
const pending = ref<FollowUp | null>(null),
  recording = computed(() => following.has(actionId.value));
const pendingText = computed(() => {
  const mark = pending.value;
  if (!mark || order.value?.cancelled) return "";
  const missing = mark.workers.flatMap((employeeId, index) =>
    employeeId && !workOf(index) ? [order.value?.lines[index]?.name] : [],
  );
  return [
    mark.stock ? "Stok untuk order ini belum selesai dipotong." : "",
    missing.length
      ? `Petugas belum tersimpan untuk ${missing.join(", ")}. Bisa dipilih lagi di daftar barang.`
      : "",
  ]
    .filter(Boolean)
    .join(" ") || "Pencatatan stok dan petugas belum ditutup.";
});
async function retryFollowUp() {
  await followUpOrder(actionId.value);
}
const workOf = (index: number) =>
  work.value.find((entry) => entry.lineIndex === index);
const isJob = (line: PosOrder["lines"][number]) => line.kind !== "product";
const needsMembership = ref(false),
  endableMembership = ref(false),
  ending = ref(false);
async function loadWork(id: string) {
  try {
    // Halaman bisa tertutup tepat setelah batal atau ambil; sisanya ditagih di sini.
    const left = await backoffice().unsettled(order.value!);
    if (id !== actionId.value) return;
    if (left || aftercare.value !== "done") aftercare.value = left;
    const [jobs, people, mark] = await Promise.all([
      backoffice().listOrderWork(id),
      backoffice().listEmployees(),
      backoffice().getFollowUp(id),
    ]);
    if (id !== actionId.value) return;
    pending.value = mark;
    work.value = jobs;
    employees.value = people.filter((person) => person.active);
    const first = order.value?.lines[0];
    needsMembership.value = false;
    endableMembership.value = false;
    if (first?.kind === "product" && !productOfLine(first)) {
      const plan = (await backoffice().listMemberPlans()).find(
        (entry) => entry.id === first.id,
      );
      if (!plan) return;
      const current = order.value!,
        bought = current.createdAt.toMillis(),
        member = await backoffice().getMembership(current.customerId);
      if (id !== actionId.value) return;
      needsMembership.value =
        !current.cancelled &&
        (!member || bought > member.startsAt.toMillis()) &&
        bought + plan.days * 86400000 > Date.now();
      endableMembership.value =
        member?.orderId === id &&
        memberActive(member) &&
        (current.cancelled || current.balance > 0);
    }
  } catch (error) {
    workTask.error.value = errorText(error);
  }
}
async function assign(index: number, event: Event) {
  const employeeId = (event.target as HTMLSelectElement).value;
  if (!employeeId) return;
  await workTask.run(() =>
    backoffice().assignWork(actionId.value, index, employeeId),
  );
  const failed = workTask.error.value;
  // Petugas pengganti sudah dipilih, jadi tandanya bisa ditutup.
  if (!failed && pending.value) await followUpOrder(actionId.value);
  await loadWork(actionId.value);
  if (failed) workTask.error.value = failed;
}
async function finish(entry: Work) {
  if (
    (await workTask.run(async () => {
      await backoffice().finishWork(entry.id);
      return true;
    })) === true
  )
    await loadWork(actionId.value);
}
/** Susulan aman diulang: stok dan poin hanya bergerak sekali per order. */
async function runAftercare(action: string) {
  aftercare.value = "";
  try {
    const office = backoffice();
    if (action === "done")
      for (const entry of work.value.filter((job) => !job.done))
        await office.finishWork(entry.id);
    else if (action === "collect") await office.earnPoints(actionId.value);
    else if (action === "cancel") await office.restoreOrder(actionId.value);
  } catch {
    aftercare.value = action;
  }
}
async function retryAftercare() {
  await runAftercare(aftercare.value);
  await loadWork(actionId.value);
}
const aftercareText = computed(
  () =>
    (
      ({
        done: "Pekerjaan tim belum ikut ditandai selesai.",
        collect: "Poin pelanggan belum masuk.",
        cancel: "Stok, poin, dan pembagian kerja order ini belum dikembalikan.",
      }) as Record<string, string>
    )[aftercare.value],
);
async function activateMember() {
  if (
    (await workTask.run(async () => {
      await backoffice().activateMembership(actionId.value);
      return true;
    })) === true
  )
    needsMembership.value = false;
}
async function endMember() {
  if (!ending.value) {
    ending.value = true;
    return;
  }
  const ok = await workTask.run(async () => {
    await backoffice().endMembership(order.value!.customerId);
    return true;
  });
  ending.value = false;
  if (ok) endableMembership.value = false;
}
async function fetchOrder() {
  const id = actionId.value;
  const value = await getPosOrder(id);
  const [history, audit] = await Promise.all([
    listPosPayments(id),
    listPosEvents(id),
  ]);
  if (id !== actionId.value) return;
  order.value = value;
  payments.value = history;
  events.value = audit.sort(
    (a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0),
  );
  printerError.value = "";
  try {
    printer.value = await getPrinterPreferences();
  } catch (error) {
    printerError.value =
      errorText(error) + " Pratinjau memakai pengaturan bawaan.";
  }
  // Shift failure does not hide an otherwise readable order. The mutation validates cash again.
  try {
    shift.value = await getOpenShift(value.outletId);
  } catch {
    shift.value = null;
  }
}
// Tautan status untuk pelanggan; isinya diperbaiki tiap kali order dibuka.
const track = ref<OrderTrack | null>(null),
  trackError = ref(""),
  linkTask = useTask();
async function loadTrack() {
  const id = actionId.value;
  try {
    const value = await orderTracks().syncTrack(id);
    if (id !== actionId.value) return;
    track.value = value;
    trackError.value = "";
  } catch (error) {
    if (id === actionId.value) trackError.value = errorText(error);
  }
}
// Order pengganti dari "Batalkan dan buat ulang". undefined: belum diketahui.
const replacement = ref<PosOrder | null>();
async function loadReplacement() {
  const id = actionId.value;
  replacement.value = undefined;
  if (!order.value?.cancelled) return;
  try {
    const found = await findPosOrder(await replacementId(id));
    if (id === actionId.value) replacement.value = found;
  } catch (error) {
    mutation.error.value = errorText(error);
  }
}
async function load() {
  await task.run(fetchOrder);
  if (order.value)
    await Promise.all([
      loadWork(actionId.value),
      loadTrack(),
      loadReplacement(),
    ]);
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
  const reference = voidablePayments.value.find(
    (entry) => entry.id === payment.refId,
  );
  if (reference) {
    payment.amount = reference.amount;
    payment.method = reference.method;
    payment.tendered = reference.amount;
  }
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
  if (payment.kind !== "payment" && amount > order.value.paid)
    throw new Error("Nominal melebihi pembayaran bersih yang tercatat.");
  if (payment.kind !== "payment" && !session.owner)
    throw new Error("Pengembalian dana dan koreksi hanya bisa dicatat pemilik toko.");
  if (payment.kind !== "payment" && !payment.reason.trim())
    throw new Error("Isi alasan refund atau koreksi.");
  if (payment.kind === "void") {
    const reference = voidablePayments.value.find(
      (entry) => entry.id === payment.refId,
    );
    if (
      !reference ||
      reference.amount !== amount ||
      reference.method !== payment.method
    )
      throw new Error("Pilih pembayaran asli yang belum dikoreksi.");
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
    const points = await recordPosPayment(
      actionId.value,
      input,
      paymentOperation.value,
    );
    return { revoked: 0, short: 0, ...points };
  }, "Riwayat pembayaran diperbarui.");
  if (result) {
    if (result.revoked)
      mutation.success.value += ` ${result.revoked} poin pelanggan ditarik.`;
    if (result.short)
      mutation.success.value += ` ${result.short} poin sudah terpakai, jadi tidak bisa ditarik.`;
    paymentOpen.value = false;
    paymentConfirm.value = false;
    await load();
  } else await fetchOrder().catch(() => undefined);
}
function confirmAction(action: NonNullable<typeof actionDialog.value>) {
  actionDialog.value = action;
  reason.value = "";
  mutation.error.value = "";
  mutation.success.value = "";
}
async function commitAction() {
  const action = actionDialog.value;
  const result = await mutation.run(async () => {
    if (actionDialog.value === "collect") await collectPosOrder(actionId.value);
    else if (action === "cancel" || action === "recreate") {
      if (!reason.value.trim()) throw new Error("Isi alasan pembatalan.");
      await cancelPosOrder(
        actionId.value,
        action === "cancel"
          ? reason.value.trim()
          : recreateReason(reason.value, await replacementId(actionId.value)),
        true,
      );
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
    // Layar kasir mengembalikan stok dan poin order ini sebelum mengisi salinannya.
    if (action === "recreate")
      return router.push(`/orders/new?salin=${actionId.value}`);
    if (action) await runAftercare(action);
    await load();
  }
}
// Ubah jadwal, catatan, dan alamat antar. Barang dan harga tidak bisa diubah.
const editOpen = ref(false),
  conflict = ref(false),
  editForm = reactive({ date: "", time: "", notes: "", address: "" });
let editVersion = 0,
  editOperation = "";
const clock = (value: PosOrder["dueAt"]) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value.toMillis());
function openEdit() {
  const current = order.value!;
  Object.assign(editForm, {
    date: dateKey(current.dueAt.toMillis()),
    time: clock(current.dueAt),
    notes: current.notes,
    address: current.deliveryAddress,
  });
  editVersion = current.version;
  editOperation = crypto.randomUUID();
  conflict.value = false;
  mutation.error.value = "";
  mutation.success.value = "";
  editOpen.value = true;
}
async function saveEdit() {
  const ok = await mutation.run(async () => {
    const current = order.value!,
      same =
        editForm.date === dateKey(current.dueAt.toMillis()) &&
        editForm.time === clock(current.dueAt),
      due = Date.parse(`${editForm.date}T${editForm.time}:00+07:00`);
    if (!Number.isFinite(due)) throw new Error("Isi tanggal dan jam selesai.");
    await editPosOrder(
      actionId.value,
      {
        dueAt: same ? current.dueAt : Timestamp.fromMillis(due),
        notes: editForm.notes,
        deliveryAddress: editForm.address,
      },
      editVersion,
      editOperation,
    );
    return true;
  }, "Perubahan order tersimpan.");
  if (ok) {
    editOpen.value = false;
    await load();
  } else {
    // Periksa apakah galatnya karena order sudah diubah dari perangkat lain.
    try {
      const latest = await getPosOrder(actionId.value);
      conflict.value = latest.version !== editVersion;
    } catch {
      conflict.value = false;
    }
  }
}
async function reloadEdit() {
  void loadTrack();
  await fetchOrder().catch((error) => {
    mutation.error.value = errorText(error);
  });
  if (order.value && order.value.version !== editVersion) {
    if (order.value.cancelled || order.value.collected) editOpen.value = false;
    else openEdit();
  }
}
/** Baris riwayat hanya memuat isian yang benar-benar berubah. */
function changes(entry: { before?: PosOrderEdit; after?: PosOrderEdit }) {
  const { before, after } = entry;
  if (!before || !after) return [];
  return [
    {
      label: "Estimasi",
      from: dateTime(before.dueAt),
      to: dateTime(after.dueAt),
      changed: before.dueAt.toMillis() !== after.dueAt.toMillis(),
    },
    {
      label: "Catatan",
      from: before.notes || "kosong",
      to: after.notes || "kosong",
      changed: before.notes !== after.notes,
    },
    {
      label: "Alamat antar",
      from: before.deliveryAddress || "kosong",
      to: after.deliveryAddress || "kosong",
      changed: before.deliveryAddress !== after.deliveryAddress,
    },
  ].filter((row) => row.changed);
}
async function exportInvoice(format: "png" | "pdf") {
  await exportTask.run(async () => {
    const [current, store] = await Promise.all([
      getPosOrder(actionId.value),
      getSettings(),
    ]);
    printer.value = await getPrinterPreferences();
    const snapshot = commerceInvoiceSnapshot(
      current,
      store,
      printer.value.showTerms,
    );
    if (format === "png") await downloadInvoicePNG(snapshot);
    else await downloadInvoicePDF(snapshot);
  }, "Nota sudah diunduh.");
}
async function printInvoice(kind: "nota" | "label" | "resi" = "nota") {
  await exportTask.run(async () => {
    await fetchOrder();
    settings.value = await getSettings();
    printer.value = await getPrinterPreferences();
    showInvoice.value = true;
    // Alamat bisa baru saja dikosongkan atau order dibatalkan dari perangkat lain.
    const problem = kind === "resi" ? slipProblem(order.value!) : "";
    if (problem) throw new Error(problem);
    printKind.value = kind;
    await nextTick();
    await printNow();
    printKind.value = "nota";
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
    channelLabel(current.channel),
    `Estimasi: ${dateTime(current.dueAt)}`,
    "",
    ...current.lines.map(
      (line) =>
        `${line.name} × ${line.quantity}\n${line.serviceNames.join(", ")}\n${rupiah(line.quantity * line.unitPrice)}`,
    ),
    "",
    `Subtotal: ${rupiah(current.subtotal)}`,
    ...(current.deliveryFee
      ? [`Antar jemput: ${rupiah(current.deliveryFee)}`]
      : []),
    `Diskon: ${rupiah(current.discount)}`,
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
  `https://wa.me/${order.value!.customerPhone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
// Kabar singkat memakai template dari Pengaturan toko, sesuai tahap order.
const update = computed(() => {
  const current = order.value;
  if (!current || current.cancelled || current.collected) return null;
  const ready = current.status === "done";
  const link = trackActive(track.value) ? trackUrl(track.value!.token) : "";
  const text = posMessage(
    current,
    settings.value,
    ready ? "ready" : "received",
    link,
  ).trim();
  const template = ready
    ? settings.value.readyTemplate
    : settings.value.receivedTemplate;
  return text
    ? {
        label: ready ? "Kabari siap diambil" : "Kabari sudah diterima",
        text,
        needsLink: !link && template.includes("{link}"),
      }
    : null;
});
/** Pesannya memakai {link}, jadi tautan dibuat dulu sebelum WhatsApp dibuka. */
async function prepareUpdate(event: MouseEvent) {
  if (!update.value?.needsLink) return;
  event.preventDefault();
  const id = actionId.value;
  const made = await linkTask.run(
    () => orderTracks().publishTrack(id),
    "Tautan status siap. Jika WhatsApp belum terbuka, tekan tombolnya sekali lagi.",
  );
  if (!made || id !== actionId.value) return;
  track.value = made;
  await nextTick();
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
// Selesai dikerjakan di belakang layar: baca ulang petugas dan tandanya.
watch(recording, (busy) => {
  if (!busy && order.value) void loadWork(actionId.value);
});
watch(
  actionId,
  () => {
    order.value = undefined;
    pending.value = null;
    aftercare.value = "";
    track.value = null;
    trackError.value = "";
    linkTask.success.value = "";
    linkTask.error.value = "";
    showInvoice.value = !!route.query.baru;
    paymentOpen.value = false;
    editOpen.value = false;
    actionDialog.value = undefined;
    void load().then(async () => {
      const { baru, nota, label } = route.query;
      if (!baru && !nota && !label) return;
      if (baru && order.value)
        mutation.success.value = "Order tersimpan. Ini notanya.";
      // Hapus penanda supaya muat ulang halaman tidak mencetak lagi.
      history.replaceState(history.state, "", route.path);
      if (nota && order.value) await printInvoice();
      if (label && order.value) await printInvoice("label");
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
        <p v-if="recording" class="notice compact" role="status">
          Stok dan petugas sedang dicatat…
        </p>
        <p v-else-if="pendingText" class="notice" role="alert">
          {{ pendingText }}
          <button
            type="button"
            class="text-link"
            :disabled="!session.online"
            @click="retryFollowUp"
          >
            Coba lagi
          </button>
        </p>
        <p v-if="aftercare" class="notice" role="alert">
          {{ aftercareText }}
          <button
            type="button"
            class="text-link"
            :disabled="!session.online"
            @click="retryAftercare"
          >
            Coba lagi
          </button>
        </p>
        <p v-if="needsMembership" class="notice">
          Pembelian member ini belum diaktifkan.
          <button
            type="button"
            class="text-link"
            :disabled="workTask.busy.value || order.balance > 0"
            @click="activateMember"
          >
            Aktifkan
          </button>
        </p>
        <p
          v-if="endableMembership"
          class="notice"
        >
          Uang order ini sudah dikembalikan atau ordernya batal, tetapi
          membership pelanggan masih aktif.
          <button
            v-if="session.owner"
            type="button"
            class="text-link"
            :disabled="workTask.busy.value"
            @click="endMember"
          >
            {{ ending ? "Ya, akhiri membership" : "Akhiri membership" }}
          </button>
          <template v-else>Minta pemilik toko mengakhirinya.</template>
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
              @click="printInvoice('label')"
            >
              <Tag :size="17" />Cetak label</button
            ><button
              v-if="order.channel === 'pickup_delivery'"
              type="button"
              class="button secondary"
              :disabled="exportTask.busy.value || !!slipProblem(order)"
              :aria-describedby="slipProblem(order) ? 'co-slip-problem' : undefined"
              @click="printInvoice('resi')"
            >
              <Truck :size="17" />Cetak resi</button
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
                linkTask.busy.value ? "Menyiapkan tautan…" : update.label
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
          <p v-if="printerError" class="notice" role="alert">
            {{ printerError }}
          </p>
          <p
            v-if="order.channel === 'pickup_delivery' && slipProblem(order)"
            id="co-slip-problem"
            class="co-note"
          >
            Resi belum bisa dicetak. {{ slipProblem(order) }}
          </p>
          <p class="co-note">
            Cetak melalui dialog perangkat. WhatsApp membuka pesan untuk Anda
            periksa dan kirim sendiri.
          </p>
          <p v-if="copyStatus" class="notice compact" role="status">
            {{ copyStatus }}
          </p>
          <p v-if="linkTask.success.value" class="notice compact" role="status">
            {{ linkTask.success.value }}
          </p>
          <p v-if="linkTask.error.value" class="notice" role="alert">
            {{ linkTask.error.value }}
          </p>
          <p v-if="exportTask.error.value" class="notice" role="alert">
            {{ exportTask.error.value }}
          </p>
          <p v-if="exportTask.success.value" role="status" class="co-note">
            {{ exportTask.success.value }}
          </p>
          <OrderTrackLink
            v-model="track"
            :order="order"
            :error="trackError"
            @retry="loadTrack"
          />
          <OrderInvoiceLink :order="order" :settings="settings" />
          <div class="co-print-area co-invoice-wrap">
            <OrderLabels v-if="printKind === 'label'" :order="order" />
            <ShippingSlip
              v-else-if="printKind === 'resi'"
              :order="order"
              :settings="settings"
              :format="printer.format"
            />
            <template v-else>
              <div
                v-for="copy in printer.copies"
                :key="copy"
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
            </template>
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
              <p v-if="order.customerAddress">{{ order.customerAddress }}</p>
              <div v-if="order.customerLabels?.length" class="co-pills">
                <span
                  v-for="label in order.customerLabels"
                  :key="label"
                  class="badge neutral"
                  >{{ label }}</span
                >
              </div>
              <dl class="co-detail-facts">
                <div>
                  <dt>Jalur penerimaan</dt>
                  <dd>{{ channelLabel(order.channel) }}</dd>
                </div>
                <div>
                  <dt>Estimasi selesai</dt>
                  <dd>{{ dateTime(order.dueAt) }}</dd>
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
                        (line.kind === "product" ? "Produk" : "Layanan")
                      }}<span v-if="line.kind === 'bundle'">
                        · Harga paket</span
                      >
                    </p>
                    <p>{{ line.quantity }} × {{ rupiah(line.unitPrice) }}</p>
                    <p v-if="line.notes">{{ line.notes }}</p>
                    <div
                      v-if="isJob(line) && (employees.length || workOf(index))"
                      class="co-worker"
                    >
                      <span v-if="workOf(index)?.done" class="badge green"
                        >Dikerjakan {{ workOf(index)!.employeeName }}</span
                      ><template v-else-if="!order.cancelled"
                        ><select
                          :aria-label="'Petugas untuk ' + line.name"
                          :value="workOf(index)?.employeeId || ''"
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
                        ><button
                          v-if="workOf(index)"
                          type="button"
                          class="text-link"
                          :disabled="workTask.busy.value"
                          @click="finish(workOf(index)!)"
                        >
                          Sudah dikerjakan
                        </button></template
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
              <div
                v-if="session.owner && (!order.cancelled || order.paid > 0)"
                class="co-actions"
              >
                <button
                  class="button secondary"
                  type="button"
                  :disabled="mutation.busy.value || order.paid <= 0"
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
            <section class="panel co-section">
              <h2>Aktivitas order</h2>
              <p v-if="!events.length" class="co-note">
                Belum ada aktivitas yang tercatat.
              </p>
              <ul v-else class="co-history">
                <li v-for="(entry, index) in events" :key="entry.id || index">
                  <div>
                    <strong>{{ eventLabel(entry.kind) }}</strong>
                    <p v-if="entry.reason">{{ entry.reason }}</p>
                    <p v-for="row in changes(entry)" :key="row.label">
                      {{ row.label }}: {{ row.from }} → {{ row.to }}
                    </p>
                    <small v-if="entry.actor || entry.createdBy"
                      >Petugas:
                      {{
                        eventActorLabel(entry.actor || entry.createdBy)
                      }}</small
                    >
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
                  :disabled="mutation.busy.value || order.paid > 0"
                  @click="confirmAction('cancel')"
                >
                  Batalkan order
                </button>
                <button
                  v-if="canRecreate(order)"
                  type="button"
                  class="text-link danger-text"
                  :disabled="
                    mutation.busy.value ||
                    recording ||
                    !session.online ||
                    order.paid > 0
                  "
                  @click="confirmAction('recreate')"
                >
                  Batalkan dan buat ulang
                </button>
                <p v-if="order.paid > 0" class="co-note">
                  Kembalikan atau koreksi pembayaran sebelum membatalkan order.
                  Untuk order pengganti, uangnya dicatat lagi di sana.
                </p></template
              >
              <p v-else-if="!session.owner && !order.collected" class="co-note">
                Pembatalan dan pengembalian uang dicatat oleh pemilik toko.
              </p></template
            >
            <template v-else>
              <p class="notice compact">Order dibatalkan.</p>
              <RouterLink
                v-if="replacement"
                :to="'/orders/' + replacement.id"
                class="button secondary"
                >Buka penggantinya, {{ orderTag(replacement.number) }}</RouterLink
              >
              <p v-else-if="order.paid > 0" class="co-note">
                Order ini masih menyimpan {{ rupiah(order.paid) }}.
                {{
                  session.owner
                    ? "Catat refund atau koreksinya di Riwayat pembayaran."
                    : "Minta pemilik toko mencatat refundnya."
                }}
              </p>
              <RouterLink
                v-else-if="
                  replacement === null && session.owner && canRecreate(order)
                "
                :to="'/orders/new?salin=' + order.id"
                class="button secondary"
                >Buat ulang order ini</RouterLink
              >
            </template>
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
            ><label v-if="payment.kind === 'void'"
              >Pembayaran asli<select
                v-model="payment.refId"
                required
                @change="chooseReference"
              >
                <option value="" disabled>Pilih pembayaran</option>
                <option
                  v-for="entry in voidablePayments"
                  :key="entry.id"
                  :value="entry.id"
                >
                  {{ dateTime(entry.createdAt) }} ·
                  {{ manualMethodLabel(entry.method) }} ·
                  {{ rupiah(entry.amount) }}
                </option>
              </select></label
            ><label
              >Nominal (Rp)<input
                v-model.number="payment.amount"
                type="number"
                min="1"
                :max="payment.kind === 'payment' ? order?.balance : order?.paid"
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
          Barang, harga, dan pembayaran tidak berubah. Nilai lama tetap tercatat
          di aktivitas order.
        </p>
        <form class="co-main" @submit.prevent="saveEdit">
          <div class="form-grid">
            <label
              >Tanggal selesai<input
                v-model="editForm.date"
                type="date"
                required /></label
            ><label
              >Jam<input v-model="editForm.time" type="time" required
            /></label>
          </div>
          <label v-if="order?.channel === 'pickup_delivery'"
            >Alamat antar jemput<textarea
              v-model="editForm.address"
              maxlength="1000"
              required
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
                  : actionDialog === "recreate"
                    ? "Batalkan dan buat ulang?"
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
                  : actionDialog === "recreate"
                    ? "Order ini dibatalkan dan tetap tersimpan. Isinya dibuka di layar kasir untuk dibetulkan, dengan harga dan promo yang berlaku hari ini. Kalau berhenti di tengah jalan, lanjutkan kapan saja dari halaman ini."
                  : "Perubahan progres dan alasannya akan dicatat dalam aktivitas order."
          }}
        </p>
        <label
          v-if="
            actionDialog === 'cancel' ||
            actionDialog === 'recreate' ||
            actionDialog === 'processing'
          "
          >Alasan<textarea v-model="reason" maxlength="900" />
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
