<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { Timestamp } from "firebase/firestore";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  UserRound,
  X,
} from "lucide-vue-next";
import {
  listCatalog,
  listLocations,
  listPromotions,
  createPosOrder,
  findPosOrder,
  getOpenShift,
  getPosOrder,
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
  PosOrderInput,
  Promotion,
  Shift,
} from "../domain/commerce";
import type { Customer } from "../domain/types";
import { backoffice } from "../data/backoffice";
import {
  defaultPointSettings,
  memberActive,
  memberDiscount,
  pointDiscount,
  pointsUsable,
  productLineId,
} from "../domain/backoffice";
import type { Employee, Membership } from "../domain/backoffice";
import {
  followUpOrder,
  readAutoPrint,
  saveAutoPrint,
} from "../lib/order-aftercare";
import { dateKey, dateTime, normalizePhone, rupiah } from "../domain/business";
import { errorText, useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import { vDialogFocus } from "../components/commerce-dialog";
import {
  channelLabel,
  manualMethodLabel,
} from "../lib/commerce-order-presentation";
import { cashSuggestions, halfPayment } from "../lib/counter-shortcuts";
import {
  addProduct,
  categoriesOf,
  emptyLine,
  filterCatalog,
  lineFromEntry,
  lineTotal,
  maxLines,
  type DraftLine,
} from "../lib/pos-cart";
import { appUpdate } from "../lib/app-update";
import { orderTag } from "../lib/order-number";
import {
  canRecreate,
  recreateCart,
  recreateNotes,
  replacementId,
} from "../lib/order-recreate";
import { useSession } from "../stores/session";
import PosItemDialog from "../components/PosItemDialog.vue";
import "../commerce-orders.css";
import "../pos.css";

const router = useRouter(),
  route = useRoute(),
  session = useSession(),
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
  savedOrder = ref(""),
  saving = ref(false),
  confirmation = ref(false);
let operationId: string = crypto.randomUUID(),
  attempted = false;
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
// Hak pelanggan terpilih: potongan member dan poin.
const employees = ref<Employee[]>([]),
  member = ref<Membership | null>(null),
  pointRate = ref({ ...defaultPointSettings }),
  pointBalance = ref(0),
  pointCount = ref(0);
const usablePoints = computed(() =>
  pointsUsable(pointBalance.value, rawSubtotal.value, pointRate.value),
);
watch(usablePoints, (value) => {
  if (pointCount.value > value) pointCount.value = value;
});
watch(
  () => customer.value?.id,
  async (id) => {
    member.value = null;
    pointBalance.value = 0;
    pointCount.value = 0;
    if (["member", "points"].includes(discountMode.value))
      discountMode.value = "none";
    if (!id) return;
    try {
      const [current, balance, rate] = await Promise.all([
        backoffice().getMembership(id),
        backoffice().getPoints(id),
        backoffice().getPointSettings(),
      ]);
      if (customer.value?.id !== id) return;
      pointBalance.value = balance?.balance || 0;
      pointRate.value = rate;
      if (memberActive(current)) {
        member.value = current;
        if (discountMode.value === "none") discountMode.value = "member";
      }
    } catch {
      // Tanpa data member, order tetap bisa dibuat dengan harga biasa.
    }
  },
);
const discountInput = computed<DiscountInput>(() => {
  if (discountMode.value === "member" && member.value)
    return memberDiscount(member.value, rawSubtotal.value);
  if (discountMode.value === "points" && Number(pointCount.value))
    return pointDiscount(Number(pointCount.value), pointRate.value);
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
// Katalog di kiri: jenis, kategori, pencarian, dan jumlah kartu yang tampil.
const kinds = [
  { value: "service", label: "Layanan" },
  { value: "bundle", label: "Paket" },
  { value: "product", label: "Produk" },
] as const;
const pageSize = 24;
const kind = ref<CatalogEntry["kind"]>("service"),
  category = ref(""),
  query = ref(""),
  shown = ref(pageSize);
const kindEntries = computed(() =>
  catalog.value.filter((entry) => entry.active && entry.kind === kind.value),
);
const categories = computed(() => categoriesOf(kindEntries.value));
const found = computed(() =>
  filterCatalog(kindEntries.value, query.value, category.value),
);
watch(kind, () => (category.value = ""));
watch([kind, category, query], () => (shown.value = pageSize));

// Panel pesanan di kanan. Di ponsel panel ini dibuka sebagai lembar penuh.
const tab = ref<"order" | "payment">("order"),
  sheet = ref(false),
  detailsOpen = ref(true),
  breakdown = ref(false),
  dialog = ref<{ line: DraftLine; editing: boolean } | null>(null);
const sheetClose = ref<HTMLButtonElement>(),
  sheetOpener = ref<HTMLButtonElement>();
const units = computed(() =>
  lines.value.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0),
);
async function setSheet(open: boolean) {
  sheet.value = open;
  await nextTick();
  (open ? sheetClose.value : sheetOpener.value)?.focus();
}
const wide = window.matchMedia("(min-width: 1001px)");
const closeSheet = () => (sheet.value = false);
onMounted(() => wide.addEventListener("change", closeSheet));
onBeforeUnmount(() => wide.removeEventListener("change", closeSheet));

function pick(entry: CatalogEntry) {
  submitError.value = "";
  tab.value = "order";
  if (entry.kind === "product") {
    const next = addProduct(lines.value, entry, crypto.randomUUID());
    if (next.length > maxLines) tooMany();
    else lines.value = next;
    return;
  }
  if (lines.value.length >= maxLines) return tooMany();
  dialog.value = {
    line: lineFromEntry(crypto.randomUUID(), entry, catalog.value),
    editing: false,
  };
}
function tooMany() {
  submitError.value = `Satu order memuat paling banyak ${maxLines} barang.`;
}
function addManual() {
  if (lines.value.length >= maxLines) return tooMany();
  dialog.value = { line: emptyLine(crypto.randomUUID()), editing: false };
}
function saveLine(line: DraftLine) {
  const index = lines.value.findIndex((entry) => entry.id === line.id);
  if (index < 0) lines.value.push(line);
  else lines.value[index] = line;
  dialog.value = null;
}
function clearLines() {
  lines.value = [];
}
// Keranjang kosong berarti order baru; order pengganti tetap memakai ID turunannya.
watch(
  () => lines.value.length,
  (length) => {
    if (length || source.value) return;
    operationId = crypto.randomUUID();
    attempted = false;
    savedOrder.value = "";
    submitError.value = "";
  },
);

// Status bayar wajib dipilih; nominal lunas selalu mengikuti total terbaru.
const payMode = ref<"" | "full" | "part" | "later">("");
function choosePay(mode: "full" | "part" | "later") {
  payMode.value = mode;
  pay(
    mode === "full"
      ? calculation.value.total
      : mode === "part"
        ? halfPayment(calculation.value.total)
        : 0,
  );
}
function pay(amount: number) {
  initialPayment.value = amount;
  tendered.value = amount;
}
async function load() {
  await task.run(async () => {
    const result = await Promise.all([
      listCatalog(),
      listLocations(),
      listPromotions(),
      backoffice().listEmployees(),
    ]);
    employees.value = result[3].filter((person) => person.active);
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
    if (route.query.salin) await recreate(String(route.query.salin));
    else if (route.query.customer)
      chooseCustomer(await getCustomer(String(route.query.customer)));
  });
}
// Membuat ulang order yang dibatalkan. Sumbernya order di server, jadi tetap bisa
// dilanjutkan walau halaman ini ditutup.
const source = ref<{ id: string; tag: string }>(),
  changes = ref<string[]>([]);
async function recreate(id: string) {
  if (source.value) return;
  if (!session.owner)
    throw new Error("Membuat ulang order hanya untuk pemilik toko.");
  const [old, next] = [await getPosOrder(id), await replacementId(id)];
  if (await findPosOrder(next)) return void router.replace(`/orders/${next}`);
  if (!old.cancelled || old.paid > 0)
    throw new Error(
      "Order lama harus dibatalkan dan uangnya dikembalikan dulu. Buka detail ordernya.",
    );
  if (!canRecreate(old))
    throw new Error(
      "Order ini berisi paket member. Jual lagi dari profil pelanggannya.",
    );
  const office = backoffice(),
    [work, mark, plans] = await Promise.all([
      office.listOrderWork(id),
      office.getFollowUp(id),
      office.listMemberPlans(),
    ]);
  // Aman diulang: stok dan poin hanya kembali sekali per order.
  await office.restoreOrder(id);
  const copy = recreateCart(
      old,
      catalog.value,
      promotions.value,
      plans.map((plan) => plan.name),
      () => crypto.randomUUID(),
    ),
    notesOfChange = [...copy.changes];
  chooseCustomer(await getCustomer(old.customerId));
  copy.lines.forEach((line, index) => {
    const worker =
      work.find((entry) => entry.lineIndex === index)?.employeeId ||
      mark?.workers[index];
    if (employees.value.some((person) => person.id === worker))
      line.workerId = worker!;
  });
  lines.value = copy.lines;
  notes.value = recreateNotes(old);
  if (outlets.value.some((outlet) => outlet.id === old.outletId))
    outletId.value = old.outletId;
  else notesOfChange.push(`${old.outletName} tidak aktif lagi, pilih outlet.`);
  channel.value = old.channel;
  if (dropPoints.value.some((point) => point.id === old.dropPointId))
    dropPointId.value = old.dropPointId;
  if (employees.value.length && !lines.value.some((line) => line.workerId))
    notesOfChange.push(
      "Petugas tidak ikut tersalin. Pilih lagi di barangnya bila perlu.",
    );
  if (old.deliveryAddress) deliveryAddress.value = old.deliveryAddress;
  deliveryFee.value = old.deliveryFee;
  if (old.dueAt.toMillis() > Date.now()) {
    dueDate.value = dateKey(old.dueAt.toMillis());
    dueTime.value = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
    }).format(old.dueAt.toMillis());
  } else notesOfChange.push("Janji selesai yang lama sudah lewat, pilih lagi.");
  discountMode.value = copy.mode;
  if (copy.mode === "promotion") promotionId.value = copy.discount.promotionId;
  if (copy.mode === "manual") {
    discountKind.value = copy.discount.kind;
    discountValue.value = copy.discount.value;
    discountLabel.value = copy.discount.label;
  }
  operationId = next;
  source.value = { id, tag: orderTag(old.number) };
  changes.value = notesOfChange;
  if (!wide.matches) sheet.value = true;
}
watch(
  () => calculation.value.total,
  (total) => {
    if (payMode.value === "full") pay(total);
  },
);
watch([tab, payMode, method], () => (submitError.value = ""));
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
// Daftar hasil langsung hilang setelah dipilih, jadi fokus papan ketik dipindahkan.
const changeCustomer = ref<HTMLButtonElement>();
async function pickCustomer(value: Customer) {
  chooseCustomer(value);
  await nextTick();
  changeCustomer.value?.focus();
}
function chooseCustomer(value: Customer) {
  customer.value = value;
  matches.value = [];
  searched.value = false;
  addingCustomer.value = false;
  search.value = "";
  if (!deliveryAddress.value) deliveryAddress.value = value.address || "";
}
let customerRequest = 0,
  customerTimer: ReturnType<typeof setTimeout> | undefined;
async function findCustomer() {
  clearTimeout(customerTimer);
  const request = ++customerRequest;
  searching.value = true;
  customerError.value = "";
  try {
    const { rows } = await listCustomers(search.value.trim());
    if (request !== customerRequest) return;
    matches.value = rows;
    searched.value = true;
  } catch (error) {
    if (request === customerRequest) customerError.value = errorText(error);
  } finally {
    if (request === customerRequest) searching.value = false;
  }
}
// Jeda singkat dan minimal dua huruf supaya tidak membaca database tiap ketukan.
watch(search, (value) => {
  clearTimeout(customerTimer);
  customerRequest++;
  searching.value = false;
  searched.value = false;
  matches.value = [];
  if (value.trim().length > 1) customerTimer = setTimeout(findCustomer, 350);
});
onBeforeUnmount(() => {
  clearTimeout(customerTimer);
  customerRequest++;
});
function startCustomer() {
  const value = search.value.trim();
  if (/^[+\d][\d\s-]*$/.test(value)) customerDraft.phone = value;
  else if (value) customerDraft.name = value;
  addingCustomer.value = true;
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
let stage: "order" | "payment" = "order";
function input(): PosOrderInput {
  stage = "order";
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
  if (!lines.value.length)
    throw new Error("Pilih layanan atau produk dari katalog dulu.");
  const cleanedLines = lines.value.map(({ catalogId, workerId, ...line }, index) => {
    if (line.kind === "service" && !line.serviceIds.length)
      throw new Error(
        `Pilih layanan untuk ${line.name || "item"} terlebih dahulu.`,
      );
    if (line.kind !== "service" && !catalogId)
      throw new Error("Pilih bundling atau produk dari katalog.");
    return {
      ...line,
      id: line.kind === "product" ? productLineId(catalogId, index) : line.id,
      name: line.name.trim(),
      notes: line.notes.trim(),
      quantity: Number(line.quantity),
      unitPrice: Number(line.unitPrice),
      unitCost: Number(line.unitCost),
    };
  });
  stage = "payment";
  if (!payMode.value)
    throw new Error("Pilih status bayar: lunas, DP, atau nanti.");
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
  const points = discountMode.value === "points" ? Number(pointCount.value) : 0;
  if (
    discountMode.value === "points" &&
    (!Number.isInteger(points) || points < 1 || points > usablePoints.value)
  )
    throw new Error(`Isi 1 sampai ${usablePoints.value} poin.`);
  posMoney(Number(initialPayment.value), "Pembayaran awal");
  if (payMode.value === "part" && !Number(initialPayment.value))
    throw new Error("Isi nominal DP lebih dari 0.");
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
    points,
    workers: lines.value.map((line) => line.workerId),
  };
}
function review() {
  submitError.value = "";
  try {
    input();
    confirmation.value = true;
  } catch (error) {
    tab.value = stage;
    if (stage === "order") detailsOpen.value = true;
    void nextTick(() => (submitError.value = errorText(error)));
  }
}
async function submit() {
  if (saving.value) return;
  saving.value = true;
  submitError.value = "";
  savedOrder.value = "";
  try {
    const order = input();
    if (source.value && !attempted && (await findPosOrder(operationId)))
      throw new Error(
        "Order lama sudah dibuat ulang di tempat lain. Buka penggantinya dari detail order lama.",
      );
    attempted = true;
    const id = await createPosOrder(order, operationId);
    // Nota tidak menunggu stok dan pembagian kerja.
    void followUpOrder(id);
    // Draf keranjang lain tidak ikut terhapus oleh order pengganti.
    if (!source.value || rawDraft() === ownDraft) dropDraft();
    confirmation.value = false;
    await router.push({
      path: `/orders/${id}`,
      query: {
        baru: "1",
        ...(autoPrint.receipt ? { nota: "1" } : {}),
        ...(autoPrint.label ? { label: "1" } : {}),
      },
    });
  } catch (error) {
    submitError.value = errorText(error);
    // Jawaban bisa hilang padahal ordernya sudah masuk: beri jalan ke ordernya.
    try {
      if (attempted && (await findPosOrder(operationId)))
        savedOrder.value = operationId;
    } catch {
      // Belum tersambung: cukup pesan galatnya.
    }
  } finally {
    saving.value = false;
  }
}
const autoPrint = reactive(readAutoPrint());
watch(autoPrint, (value) => saveAutoPrint({ ...value }));

// Draf keranjang di perangkat ini. Data pelanggan tidak ikut, hanya ID-nya.
const draftKey = `solekasir:draf:${session.activeStoreId}:${session.user?.uid}`;
interface Draft {
  lines: DraftLine[];
  notes: string;
  customerId: string;
  /** Ada bila order pernah dikirim, supaya pengulangan tidak menjadi order kedua. */
  operationId?: string;
  /** Ada bila keranjangnya salinan order batal. */
  source?: { id: string; tag: string };
}
const rawDraft = () => {
  try {
    return localStorage.getItem(draftKey) || "";
  } catch {
    return "";
  }
};
const readDraft = (): Draft | null => {
  try {
    return JSON.parse(rawDraft() || "null");
  } catch {
    return null;
  }
};
// Isi draf yang berasal dari keranjang ini; selain itu berarti draf lain.
let ownDraft = "";
const draft = ref(readDraft()),
  draftStatus = ref("");
function dropDraft() {
  draft.value = null;
  try {
    localStorage.removeItem(draftKey);
  } catch {
    // Tidak ada draf yang bisa dihapus.
  }
}
function saveDraft() {
  const value: Draft = {
    lines: lines.value,
    notes: notes.value,
    customerId: customer.value?.id || "",
    ...(attempted ? { operationId } : {}),
    ...(source.value ? { source: source.value } : {}),
  };
  try {
    const raw = JSON.stringify(value);
    localStorage.setItem(draftKey, raw);
    ownDraft = raw;
    draftStatus.value = "Draf disimpan di perangkat ini.";
    return true;
  } catch {
    draftStatus.value = "Perangkat menolak menyimpan draf.";
    return false;
  }
}
async function openDraft() {
  const saved = draft.value;
  if (!saved) return;
  draft.value = null;
  ownDraft = rawDraft();
  // Draf lain tidak boleh memakai ID pengganti dari keranjang sebelumnya.
  if (saved.source || source.value) {
    operationId = saved.source
      ? await replacementId(saved.source.id)
      : crypto.randomUUID();
    attempted = false;
  }
  if (saved.operationId) {
    operationId = saved.operationId;
    attempted = true;
  }
  source.value = saved.source;
  if (!saved.source) changes.value = [];
  lines.value = saved.lines;
  notes.value = saved.notes;
  if (saved.customerId)
    try {
      chooseCustomer(await getCustomer(saved.customerId));
    } catch {
      draftStatus.value = "Pelanggan draf tidak ditemukan, pilih lagi.";
    }
}
// Pembaruan aplikasi memuat ulang halaman: keranjang disimpan, lalu dibuka lagi.
const reopenKey = "solekasir:buka-draf";
onBeforeUnmount(
  appUpdate.guardCart(() => ({
    lines: lines.value.length,
    busy: saving.value || savingCustomer.value,
    replaces: !!rawDraft() && rawDraft() !== ownDraft,
    save() {
      if (!saveDraft()) return false;
      try {
        sessionStorage.setItem(reopenKey, draftKey);
      } catch {
        // Draf tetap tersimpan dan bisa dibuka lewat tombolnya.
      }
      return true;
    },
  })),
);
async function reopenDraft() {
  try {
    if (sessionStorage.getItem(reopenKey) !== draftKey) return;
    sessionStorage.removeItem(reopenKey);
  } catch {
    return;
  }
  if (!draft.value) return;
  draftStatus.value =
    "Keranjang dibuka lagi. Periksa jadwal, pengantaran, diskon, dan pembayaran.";
  await openDraft();
}
onMounted(async () => {
  await load();
  await reopenDraft();
});
</script>

<template>
  <div class="co-page pos-page">
    <h1 class="sr-only">Kasir</h1>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      @retry="load"
    >
      <form class="pos" novalidate @submit.prevent="review">
        <section
          class="pos-catalog"
          aria-label="Katalog"
          :inert="sheet || undefined"
        >
          <div class="pos-search">
            <Search :size="18" /><input
              v-model="query"
              type="search"
              placeholder="Ketik nama layanan atau produk"
              aria-label="Cari di katalog"
              @keydown.enter.prevent
            /><select
              v-if="categories.length"
              v-model="category"
              aria-label="Kategori katalog"
            >
              <option value="">Semua</option>
              <option v-for="name in categories" :key="name" :value="name">
                {{ name }}
              </option>
            </select>
          </div>
          <div class="pos-tabs" role="group" aria-label="Jenis katalog">
            <button
              v-for="entry in kinds"
              :key="entry.value"
              type="button"
              :aria-pressed="kind === entry.value"
              @click="kind = entry.value"
            >
              {{ entry.label }}
            </button>
          </div>
          <div
            v-if="categories.length"
            class="pos-chips"
            role="group"
            aria-label="Saring kategori"
          >
            <button
              type="button"
              :aria-pressed="!category"
              @click="category = ''"
            >
              Semua</button
            ><button
              v-for="name in categories"
              :key="name"
              type="button"
              :aria-pressed="category === name"
              @click="category = name"
            >
              {{ name }}
            </button>
          </div>
          <div v-if="found.length" class="pos-grid">
            <button
              v-for="entry in found.slice(0, shown)"
              :key="entry.id"
              type="button"
              class="pos-card"
              :title="entry.name"
              @click="pick(entry)"
            >
              <strong>{{ entry.name }}</strong
              ><small>{{ entry.category || "Tanpa kategori" }}</small
              ><b>{{ rupiah(entry.price) }}</b
              ><i aria-hidden="true"><Plus :size="17" /></i>
            </button>
          </div>
          <div v-else class="pos-empty">
            <strong>{{
              kindEntries.length ? "Tidak ada yang cocok" : "Katalog masih kosong"
            }}</strong>
            <p v-if="kindEntries.length">Coba kata atau kategori lain.</p>
            <p v-else>
              Isi dulu lewat
              <RouterLink to="/catalog" class="text-link"
                >Katalog & promosi</RouterLink
              >.
            </p>
          </div>
          <button
            v-if="found.length > shown"
            type="button"
            class="button secondary pos-more"
            @click="shown += pageSize"
          >
            Tampilkan {{ Math.min(pageSize, found.length - shown) }} lagi
          </button>
        </section>

        <aside
          class="pos-panel"
          :class="{ open: sheet }"
          aria-label="Pesanan"
          @keydown.esc="sheet && setSheet(false)"
        >
          <div class="pos-panel-head">
            <div class="pos-tabs" role="group" aria-label="Langkah transaksi">
              <button
                type="button"
                :aria-pressed="tab === 'order'"
                @click="tab = 'order'"
              >
                Pesanan<em v-if="lines.length">{{ lines.length }}</em></button
              ><button
                type="button"
                :aria-pressed="tab === 'payment'"
                @click="tab = 'payment'"
              >
                Pembayaran<i v-if="!payMode" class="pos-dot"
                  ><span class="sr-only">belum diisi</span></i
                >
              </button>
            </div>
            <button
              ref="sheetClose"
              type="button"
              class="icon-button pos-sheet-close"
              aria-label="Kembali ke katalog"
              @click="setSheet(false)"
            >
              <X :size="19" />
            </button>
          </div>

          <div v-show="tab === 'order'" class="pos-panel-body">
            <p v-if="draft && !lines.length" class="notice compact">
              Ada draf {{ draft.lines.length }} barang.
              <button type="button" class="text-link" @click="openDraft">
                Lanjutkan
              </button>
              <button type="button" class="text-link" @click="dropDraft">
                Buang
              </button>
            </p>
            <div v-if="source" class="notice compact" role="status">
              Pengganti order {{ source.tag }}, yang sudah dibatalkan. Periksa
              isinya, lalu pilih status bayar. Uang dari order lama tidak ikut
              pindah, jadi catat lagi yang Anda terima.
              <ul v-if="changes.length" class="pos-changes">
                <li v-for="change in changes" :key="change">{{ change }}</li>
              </ul>
            </div>
            <section class="pos-block">
              <button
                type="button"
                class="pos-customer"
                :aria-expanded="detailsOpen"
                @click="detailsOpen = !detailsOpen"
              >
                <span class="avatar"><UserRound :size="18" /></span
                ><span
                  ><strong>{{ customer?.name || "Pilih pelanggan" }}</strong
                  ><small>{{
                    customer
                      ? customer.phone + " · selesai " + dateTime(dueAt)
                      : "Data ini wajib sebelum order disimpan"
                  }}</small></span
                ><ChevronUp v-if="detailsOpen" :size="17" /><ChevronDown
                  v-else
                  :size="17"
                />
              </button>
              <div v-if="detailsOpen" class="pos-fields">
                <div v-if="customer" class="pos-chosen">
                  <p>
                    {{ customer.address || "Alamat belum dicatat"
                    }}<small v-if="customer.labels?.length">{{
                      customer.labels.join(" · ")
                    }}</small>
                  </p>
                  <button
                    ref="changeCustomer"
                    type="button"
                    class="button secondary"
                    @click="customer = undefined"
                  >
                    Ganti
                  </button>
                </div>
                <template v-else>
                  <label
                    >Pelanggan<input
                      v-model="search"
                      type="search"
                      autocomplete="off"
                      placeholder="Nama atau nomor WhatsApp"
                      @keydown.enter.prevent="findCustomer"
                  /></label>
                  <p v-if="searching" class="co-note" role="status">
                    Mencari pelanggan…
                  </p>
                  <div v-if="matches.length" class="co-matches">
                    <button
                      v-for="match in matches"
                      :key="match.id"
                      type="button"
                      class="co-match"
                      @click="pickCustomer(match)"
                    >
                      <strong>{{ match.name }}</strong
                      ><small>{{ match.phone }}</small>
                    </button>
                  </div>
                  <p
                    v-else-if="searched && !searching"
                    class="co-note"
                    role="status"
                  >
                    Nama atau nomor itu belum terdaftar.
                  </p>
                  <button
                    v-if="!addingCustomer"
                    type="button"
                    class="text-link"
                    @click="startCustomer"
                  >
                    <Plus :size="16" />Daftarkan pelanggan
                  </button>
                  <div v-else class="pos-subform">
                    <label
                      >Nama<input
                        v-model="customerDraft.name"
                        maxlength="160" /></label
                    ><label
                      >Nomor WhatsApp<input
                        v-model="customerDraft.phone"
                        inputmode="tel"
                        placeholder="08…" /></label
                    ><label
                      >Alamat (boleh kosong)<textarea
                        v-model="customerDraft.address"
                        rows="2"
                        maxlength="1000"
                      ></textarea></label
                    ><label
                      >Label, pisahkan dengan koma<input
                        v-model="customerDraft.labels"
                        maxlength="300"
                        placeholder="VIP, langganan"
                    /></label>
                    <div class="pos-actions">
                      <button
                        type="button"
                        class="button secondary"
                        @click="addingCustomer = false"
                      >
                        Batal</button
                      ><button
                        type="button"
                        class="button"
                        :disabled="savingCustomer"
                        @click="createCustomer"
                      >
                        {{ savingCustomer ? "Menyimpan…" : "Simpan pelanggan" }}
                      </button>
                    </div>
                  </div>
                </template>
                <p v-if="customerError" class="notice" role="alert">
                  {{ customerError }}
                </p>
                <p v-if="!outlets.length" class="notice">
                  Belum ada outlet aktif.
                  <RouterLink to="/locations" class="text-link"
                    >Kelola outlet</RouterLink
                  >
                </p>
                <label v-else
                  >Outlet<select v-model="outletId">
                    <option value="" disabled>Pilih outlet</option>
                    <option
                      v-for="outlet in outlets"
                      :key="outlet.id"
                      :value="outlet.id"
                    >
                      {{ outlet.name }}
                    </option>
                  </select></label
                >
                <label
                  >Barang diterima lewat<select v-model="channel">
                    <option value="outlet">Datang ke outlet</option>
                    <option value="pickup_delivery">Antar jemput</option>
                    <option value="drop_point">Drop point</option>
                  </select></label
                >
                <label v-if="channel === 'drop_point'"
                  >Drop point<select v-model="dropPointId">
                    <option value="" disabled>Pilih drop point</option>
                    <option
                      v-for="point in dropPoints"
                      :key="point.id"
                      :value="point.id"
                    >
                      {{ point.name }}
                    </option></select
                  ><small v-if="!dropPoints.length" class="field-help"
                    >Tambahkan drop point lewat menu Outlet.</small
                  ></label
                >
                <template v-if="channel === 'pickup_delivery'"
                  ><label
                    >Alamat jemput<textarea
                      v-model="deliveryAddress"
                      rows="2"
                      maxlength="1000"
                    ></textarea></label
                  ><label
                    >Ongkos antar jemput (Rp)<input
                      v-model.number="deliveryFee"
                      type="number"
                      min="0"
                      max="100000000"
                      step="1"
                      inputmode="numeric" /></label
                ></template>
                <div class="pos-field">
                  <span class="pos-label">Janji selesai</span>
                  <div
                    class="pos-chips wrap"
                    role="group"
                    aria-label="Pilihan cepat janji selesai"
                  >
                    <button
                      v-for="days in [0, 1, 3, 7]"
                      :key="days"
                      type="button"
                      :aria-pressed="
                        dueDate === dateKey(Date.now() + days * 86400000)
                      "
                      @click="dueDate = dateKey(Date.now() + days * 86400000)"
                    >
                      {{
                        days === 0
                          ? "Hari ini"
                          : days === 1
                            ? "Besok"
                            : days + " hari"
                      }}
                    </button>
                  </div>
                  <div class="pos-pair">
                    <input
                      v-model="dueDate"
                      type="date"
                      aria-label="Tanggal selesai"
                    /><input
                      v-model="dueTime"
                      type="time"
                      aria-label="Jam selesai (WIB)"
                    />
                  </div>
                </div>
              </div>
            </section>

            <template v-if="lines.length">
              <div class="pos-lines-head">
                <span class="pos-label">Barang ({{ lines.length }})</span
                ><button type="button" class="text-link" @click="clearLines">
                  Hapus semua
                </button>
              </div>
              <ul class="pos-lines">
                <li v-for="line in lines" :key="line.id">
                  <div>
                    <strong>{{ line.name }}</strong
                    ><button
                      type="button"
                      class="icon-button"
                      :aria-label="'Ubah ' + line.name"
                      @click="dialog = { line, editing: true }"
                    >
                      <Pencil :size="16" /></button
                    ><button
                      type="button"
                      class="icon-button"
                      :aria-label="'Hapus ' + line.name"
                      @click="
                        lines = lines.filter((entry) => entry.id !== line.id)
                      "
                    >
                      <Trash2 :size="16" />
                    </button>
                  </div>
                  <p>
                    {{
                      line.kind === "product"
                        ? "Produk"
                        : line.serviceNames.join(", ")
                    }}
                  </p>
                  <p v-if="line.notes">{{ line.notes }}</p>
                  <p v-if="line.workerId">
                    Dikerjakan
                    {{ employees.find((e) => e.id === line.workerId)?.name }}
                  </p>
                  <p class="pos-line-total">
                    <span>{{ line.quantity }} × {{ rupiah(line.unitPrice) }}</span
                    ><b>{{ rupiah(lineTotal(line)) }}</b>
                  </p>
                </li>
              </ul>
              <button
                type="button"
                class="button dashed full"
                @click="addManual"
              >
                <Plus :size="17" />Barang lain
              </button>
              <button type="button" class="text-link" @click="saveDraft">
                Simpan sebagai draf
              </button>
              <p v-if="draftStatus" class="co-note" role="status">
                {{ draftStatus }}
              </p>
            </template>
            <button
              v-else
              type="button"
              class="pos-cart-empty"
              @click="addManual"
            >
              <ShoppingCart :size="22" /><strong>Belum ada barang</strong
              ><span>Ketuk kartu di katalog, atau ketuk di sini.</span>
            </button>
          </div>

          <div v-show="tab === 'payment'" class="pos-panel-body">
            <section class="pos-block pos-fields">
              <div class="pos-field">
                <span class="pos-label">Status bayar</span>
                <div class="pos-tiles" role="group" aria-label="Status bayar">
                  <button
                    type="button"
                    :aria-pressed="payMode === 'full'"
                    @click="choosePay('full')"
                  >
                    <strong>Lunas</strong><small>Seluruh tagihan</small></button
                  ><button
                    type="button"
                    :aria-pressed="payMode === 'part'"
                    @click="choosePay('part')"
                  >
                    <strong>DP</strong><small>Sebagian dulu</small></button
                  ><button
                    type="button"
                    :aria-pressed="payMode === 'later'"
                    @click="choosePay('later')"
                  >
                    <strong>Nanti</strong><small>Saat diambil</small>
                  </button>
                </div>
              </div>
              <label v-if="payMode === 'part'"
                >Nominal DP (Rp)<input
                  v-model.number="initialPayment"
                  type="number"
                  min="1"
                  :max="calculation.total"
                  step="1"
                  inputmode="numeric"
                  @input="tendered = initialPayment"
              /></label>
              <template v-if="payMode === 'full' || payMode === 'part'">
                <div class="pos-field">
                  <span class="pos-label">Cara bayar</span>
                  <div
                    class="pos-chips wrap"
                    role="group"
                    aria-label="Cara bayar"
                  >
                    <button
                      v-for="entry in paymentMethods"
                      :key="entry.value"
                      type="button"
                      :aria-pressed="method === entry.value"
                      @click="method = entry.value"
                    >
                      {{ entry.label }}
                    </button>
                  </div>
                </div>
                <template v-if="method === 'tunai'">
                  <label
                    >Uang diterima (Rp)<input
                      v-model.number="tendered"
                      type="number"
                      :min="initialPayment"
                      max="100000000"
                      step="1"
                      inputmode="numeric"
                  /></label>
                  <div
                    v-if="initialPayment > 0"
                    class="pos-chips wrap"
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
                  <p class="notice compact" role="status">
                    {{
                      shiftBusy
                        ? "Memeriksa shift kasir…"
                        : shift
                          ? "Shift kasir terbuka. Uang ini masuk hitungan laci."
                          : "Shift kasir outlet ini belum dibuka."
                    }}
                    <template v-if="!shiftBusy && !shift"
                      ><RouterLink
                        to="/shifts"
                        target="_blank"
                        rel="noopener"
                        class="text-link"
                        >Buka shift</RouterLink
                      >
                      <button
                        type="button"
                        class="text-link"
                        @click="refreshShift"
                      >
                        Periksa lagi
                      </button></template
                    >
                  </p>
                  <p v-if="shiftError" class="notice" role="alert">
                    {{ shiftError }}
                  </p>
                </template>
                <p v-else class="co-note">
                  Pencatatan manual. Pastikan dana sudah masuk sebelum disimpan.
                </p>
              </template>
            </section>
            <section class="pos-block pos-fields">
              <label
                >Potongan harga<select v-model="discountMode">
                  <option value="none">Tidak ada</option>
                  <option v-if="member" value="member">
                    Member {{ member.planName }}
                  </option>
                  <option v-if="usablePoints" value="points">
                    Tukar poin ({{ pointBalance }})
                  </option>
                  <option value="promotion">Promo toko</option>
                  <option value="manual">Isi sendiri</option>
                </select></label
              >
              <label v-if="discountMode === 'points'"
                >Poin ditukar, paling banyak {{ usablePoints
                }}<input
                  v-model.number="pointCount"
                  type="number"
                  min="1"
                  :max="usablePoints"
                  step="1"
                  inputmode="numeric"
                /><small class="field-help"
                  >1 poin = {{ rupiah(pointRate.value) }}</small
                ></label
              >
              <label v-if="discountMode === 'promotion'"
                >Promo<select v-model="promotionId">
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
                  >Belum ada promo yang berlaku untuk belanja ini.</small
                ></label
              >
              <template v-if="discountMode === 'manual'">
                <div class="pos-pair">
                  <label
                    >Satuan<select v-model="discountKind">
                      <option value="fixed">Rupiah</option>
                      <option value="percent">Persen</option>
                    </select></label
                  ><label
                    >Besarnya<input
                      v-model.number="discountValue"
                      type="number"
                      min="0"
                      :max="discountKind === 'percent' ? 100 : 100000000"
                      step="1"
                      inputmode="numeric"
                  /></label>
                </div>
                <label
                  >Alasan (boleh kosong)<input
                    v-model="discountLabel"
                    maxlength="160"
                    placeholder="Misalnya pelanggan lama"
                /></label>
              </template>
              <label
                >Catatan order (boleh kosong)<textarea
                  v-model="notes"
                  rows="2"
                  maxlength="1000"
                ></textarea>
              </label>
              <fieldset class="pos-print">
                <legend>Cetak begitu tersimpan</legend>
                <label class="check-label"
                  ><input v-model="autoPrint.receipt" type="checkbox" />Nota</label
                ><label class="check-label"
                  ><input v-model="autoPrint.label" type="checkbox" />Label
                  barang</label
                >
              </fieldset>
            </section>
          </div>

          <footer class="pos-foot">
            <button
              type="button"
              class="pos-breakdown"
              :aria-expanded="breakdown"
              @click="breakdown = !breakdown"
            >
              <span>{{ units ? units + " unit" : "Keranjang kosong" }}</span
              ><span
                >Rincian<ChevronDown v-if="!breakdown" :size="15" /><ChevronUp
                  v-else
                  :size="15"
              /></span>
            </button>
            <dl v-if="breakdown">
              <div>
                <dt>Subtotal</dt>
                <dd>{{ rupiah(calculation.subtotal) }}</dd>
              </div>
              <div v-if="calculation.discount">
                <dt>Potongan</dt>
                <dd>−{{ rupiah(calculation.discount) }}</dd>
              </div>
              <div v-if="deliveryFee">
                <dt>Antar jemput</dt>
                <dd>{{ rupiah(Number(deliveryFee)) }}</dd>
              </div>
              <div>
                <dt>Dibayar sekarang</dt>
                <dd>{{ rupiah(Number(initialPayment) || 0) }}</dd>
              </div>
              <div>
                <dt>Sisa tagihan</dt>
                <dd>{{ rupiah(calculation.balance) }}</dd>
              </div>
            </dl>
            <p class="pos-total">
              <span>Total</span><strong>{{ rupiah(calculation.total) }}</strong>
            </p>
            <p v-if="change" class="pos-change">
              <span>Kembalian</span><b>{{ rupiah(change) }}</b>
            </p>
            <p v-if="submitError && !confirmation" class="notice" role="alert">
              {{ submitError }}
            </p>
            <button type="submit" class="button full pos-submit">
              <Check :size="18" />Simpan order
            </button>
          </footer>
        </aside>

        <button
          ref="sheetOpener"
          type="button"
          class="pos-bar"
          :inert="sheet || undefined"
          @click="setSheet(true)"
        >
          <span
            ><small>{{ units ? units + " unit" : "Keranjang kosong" }}</small
            ><strong>{{ rupiah(calculation.total) }}</strong></span
          ><span class="button">Lihat pesanan</span>
        </button>
      </form>
    </AsyncState>
    <PosItemDialog
      v-if="dialog"
      :key="dialog.line.id"
      :line="dialog.line"
      :catalog="catalog"
      :editing="dialog.editing"
      :workers="employees"
      @save="saveLine"
      @close="dialog = null"
    />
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
        <h2 id="co-create-title">Simpan order ini?</h2>
        <p>
          {{ customer?.name }} · {{ units }} unit ·
          {{ channelLabel(channel) }}
        </p>
        <div class="co-summary-line">
          <span>Total tagihan</span
          ><strong>{{ rupiah(calculation.total) }}</strong>
        </div>
        <div class="co-summary-line">
          <span>Dibayar sekarang</span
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
        <p v-if="submitError" class="notice" role="alert">
          {{ submitError }}
          <RouterLink
            v-if="savedOrder"
            :to="'/orders/' + savedOrder"
            class="text-link"
            >Buka order yang tersimpan</RouterLink
          >
        </p>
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
            {{ saving ? "Menyimpan…" : "Sudah pas, simpan" }}
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
