import type { Timestamp } from "../lib/time";
import type { Settings } from "./types";
import { dateTime, rupiah } from "./business";
export type PosMethod =
  | "tunai"
  | "transfer"
  | "qris"
  | "ewallet"
  | "debit"
  | "credit"
  | "other";
export const paymentMethods: {
  value: PosMethod;
  label: string;
}[] = [
  { value: "tunai", label: "Tunai" },
  { value: "transfer", label: "Transfer bank" },
  { value: "qris", label: "QRIS" },
  { value: "ewallet", label: "E-Wallet" },
  { value: "debit", label: "Kartu debit" },
  { value: "credit", label: "Kartu kredit" },
  { value: "other", label: "Lainnya" },
];
export const PAYMENT_METHODS = paymentMethods;
export const methodLabels = Object.fromEntries(
  paymentMethods.map((m) => [m.value, m.label]),
) as Record<PosMethod, string>;
export interface CatalogEntry {
  id: string;
  kind: "service" | "bundle" | "product";
  name: string;
  description: string;
  category: string;
  price: number;
  cost: number;
  active: boolean;
  serviceIds: string[];
}
export interface Location {
  id: string;
  kind: "outlet" | "drop_point";
  name: string;
  address: string;
  phone: string;
  active: boolean;
}
export interface Promotion {
  id: string;
  name: string;
  code: string;
  kind: "fixed" | "percent";
  value: number;
  minimum: number;
  startsOn: string;
  endsOn: string;
  active: boolean;
}
export const channelLabels = {
  outlet: "Datang ke outlet",
  pickup_delivery: "Antar jemput",
  drop_point: "Drop point",
};
export type Channel = keyof typeof channelLabels;
export interface OrderLine {
  id: string;
  /** `membership` adalah penjualan paket member. */
  kind: CatalogEntry["kind"] | "membership";
  name: string;
  quantity: number;
  serviceIds: string[];
  serviceNames: string[];
  unitPrice: number;
  /** Harga katalog saat order dibuat; berbeda bila harganya diubah pemilik. */
  catalogPrice?: number;
  /** Layanan dengan nomor yang sama adalah satu barang, jadi satu petugas. */
  itemGroup?: number;
  notes: string;
}
export const maxOrderLines = 20;
export interface DiscountInput {
  kind: "fixed" | "percent";
  value: number;
  label: string;
  promotionId: string;
  /** Potongan dari hak pelanggan; besarnya ditentukan server. */
  member?: boolean;
  points?: number;
}
export const emptyDiscount = (): DiscountInput => ({
  kind: "fixed",
  value: 0,
  label: "",
  promotionId: "",
});
export interface PosOrder {
  id: string;
  number: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  /** Kosong pada daftar order; hanya terisi saat satu order dibuka. */
  lines: OrderLine[];
  outletId: string;
  outletName: string;
  channel: Channel;
  dropPointName: string;
  deliveryAddress: string;
  deliveryFee: number;
  dueAt: Timestamp | null;
  status: "processing" | "done";
  collected: boolean;
  cancelled: boolean;
  subtotal: number;
  discount: number;
  discountInput: DiscountInput;
  total: number;
  costTotal: number;
  paid: number;
  balance: number;
  notes: string;
  /** Naik tiap kali order berubah; dikirim balik saat mengubah order. */
  version: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
export interface PosPayment {
  id: string;
  orderId: string;
  kind: "payment" | "refund" | "void";
  amount: number;
  method: PosMethod;
  tendered: number;
  change: number;
  reason: string;
  /** Pembayaran asal dari refund atau koreksi. */
  refId: string;
  shiftId: string;
  createdAt: Timestamp;
}
export interface PosEvent {
  id: string;
  kind:
    | "create"
    | "status"
    | "collect"
    | "cancel"
    | "work"
    | "edit"
    | "link"
    | PosPayment["kind"];
  label: string;
  reason: string;
  /** Isi yang berubah, satu kalimat per baris. */
  changes: string[];
  actor: string;
  createdAt: Timestamp;
}
export const expenseCategories = {
  bahan: "Bahan & perlengkapan",
  gaji: "Gaji",
  sewa: "Sewa tempat",
  utilitas: "Listrik, air & internet",
  transport: "Transport",
  perawatan: "Perawatan alat",
  promosi: "Promosi",
  lainnya: "Lainnya",
} as const;
export type ExpenseCategory = keyof typeof expenseCategories;
export const expenseCategoryName = (value: string) =>
  expenseCategories[value as ExpenseCategory] || value;
export interface PosExpense {
  id: string;
  description: string;
  amount: number;
  method: PosMethod;
  outletId: string;
  outletName: string;
  shiftId: string;
  createdAt: Timestamp;
  category: ExpenseCategory;
}
export interface Shift {
  id: string;
  outletId: string;
  outletName: string;
  /** Nama kasir yang membuka. */
  openedBy: string;
  openedAt: Timestamp;
  openingCash: number;
  cashIn: number;
  cashOut: number;
  status: "open" | "closed";
  closedAt: Timestamp | null;
  closedBy: string;
  countedCash: number;
  expectedCash: number;
  difference: number;
  notes: string;
}
export interface PosOrderInput {
  customerId: string;
  outletId: string;
  channel: Channel;
  dropPointId: string;
  deliveryAddress: string;
  deliveryFee: number;
  dueAt: Timestamp | null;
  discountInput: DiscountInput;
  notes: string;
  items: {
    catalogId: string;
    /** Diisi untuk menjual paket member, sebagai ganti `catalogId`. */
    planId?: string;
    /** Hanya diisi bila berbeda dari harga katalog. */
    unitPrice?: number;
    /** Nomor barang: layanan pada barang yang sama memakai nomor yang sama. */
    itemGroup?: number;
    quantity: number;
    notes: string;
    /** ID karyawan, kosong bila belum dipilih. */
    workerId: string;
  }[];
  initialPayment: number;
  method: PosMethod;
  tendered: number;
}
export interface PosPaymentInput {
  kind: PosPayment["kind"];
  amount: number;
  method: PosMethod;
  tendered: number;
  reason: string;
  refId: string;
}
export interface PosOrderFilters {
  from?: string;
  to?: string;
  outletId?: string;
  status?: "processing" | "done" | "collected" | "cancelled";
  unpaid?: boolean;
  overdue?: boolean;
  customerId?: string;
}
/** Yang masih boleh diubah setelah order tersimpan. */
export type PosOrderEdit = Pick<
  PosOrder,
  "dueAt" | "notes" | "deliveryAddress"
>;
/** Angka laporan dihitung server dalam satu waktu yang sama. */
export interface PosReport {
  orderCount: number;
  processingCount: number;
  doneCount: number;
  collectedCount: number;
  cancelledCount: number;
  overdueCount: number;
  itemCount: number;
  productCount: number;
  orderValue: number;
  receipts: number;
  refunds: number;
  corrections: number;
  expenseTotal: number;
  net: number;
  cashSurplus: number;
  costTotal: number;
  estimatedProfit: number;
  balance: number;
  /** Hanya hari yang ada ordernya. */
  daily: { date: string; value: number; count: number }[];
  channels: { channel: Channel; count: number }[];
  popular: { name: string; count: number }[];
  methods: { method: PosMethod; amount: number }[];
  /** Pengeluaran per kategori, terbesar dulu. */
  categories: { category: ExpenseCategory; amount: number }[];
}
/** Catatan satu per satu di balik angka laporan. */
export interface PosReportRows {
  orders: PosOrder[];
  payments: PosPayment[];
  expenses: PosExpense[];
}
/** Pesan WhatsApp dari template toko. Isian yang tidak dikenal dibiarkan apa adanya. */
export function posMessage(
  order: Pick<
    PosOrder,
    "customerName" | "number" | "dueAt" | "total" | "balance"
  >,
  settings: Settings,
  kind: "received" | "ready",
  link = "",
) {
  const values: Record<string, string> = {
    nama: order.customerName,
    order: order.number,
    estimasi: order.dueAt ? dateTime(order.dueAt) : "menyusul",
    total: rupiah(order.total),
    sisa: rupiah(order.balance),
    toko: settings.name,
    link,
  };
  return (
    (kind === "ready" ? settings.readyTemplate : settings.receivedTemplate)
      .split("\n")
      .filter((line) => link || !line.includes("{link}"))
      .join("\n")
      .replace(
        /\{(nama|order|estimasi|total|sisa|toko|link)\}/g,
        (_, key: string) => values[key]!,
      )
  );
}
export function posMoney(value: number, label = "Nominal") {
  if (!Number.isSafeInteger(value) || value < 0 || value > 100000000)
    throw new Error(
      `${label} harus berupa rupiah bulat antara 0 dan 100 juta.`,
    );
  return value;
}
export function validateLine(line: OrderLine) {
  if (
    !line.name.trim() ||
    line.name.length > 160 ||
    !line.id ||
    line.id.length > 80 ||
    !["service", "bundle", "product", "membership"].includes(line.kind) ||
    !Number.isInteger(line.quantity) ||
    line.quantity < 1 ||
    line.quantity > 999 ||
    line.serviceIds.length > 10 ||
    line.serviceNames.length !== line.serviceIds.length ||
    line.serviceIds.some((x) => typeof x !== "string" || x.length > 100) ||
    line.serviceNames.some((x) => typeof x !== "string" || x.length > 160) ||
    line.notes.length > 1000
  )
    throw new Error(
      "Item tidak valid. Maksimal 999 unit dan 10 layanan per item.",
    );
  posMoney(line.unitPrice);
  return line;
}
export function calculatePosTotals(
  lines: OrderLine[],
  discount: DiscountInput = emptyDiscount(),
  deliveryFee = 0,
) {
  if (
    !lines.length ||
    lines.length > maxOrderLines ||
    new Set(lines.map((l) => l.id)).size !== lines.length
  )
    throw new Error("Order harus berisi 1 sampai 20 item dengan ID unik.");
  lines.forEach(validateLine);
  posMoney(discount.value);
  posMoney(deliveryFee, "Ongkos antar jemput");
  if (
    !["fixed", "percent"].includes(discount.kind) ||
    (discount.kind === "percent" && discount.value > 100) ||
    discount.label.length > 160 ||
    discount.promotionId.length > 80
  )
    throw new Error("Diskon tidak valid.");
  const subtotal = posMoney(
    lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0),
    "Subtotal",
  );
  const discountAmount =
    discount.kind === "percent"
      ? Math.floor((subtotal * discount.value) / 100)
      : discount.value;
  if (discountAmount > subtotal) throw new Error("Diskon melebihi subtotal.");
  return {
    subtotal,
    discount: discountAmount,
    total: posMoney(subtotal - discountAmount + deliveryFee, "Total"),
  };
}
export const posTotals = calculatePosTotals;
export function promotionApplies(
  p: Promotion,
  subtotal: number,
  today: string,
) {
  return (
    p.active &&
    subtotal >= p.minimum &&
    (!p.startsOn || p.startsOn <= today) &&
    (!p.endsOn || p.endsOn >= today)
  );
}
export function validatePromotion(p: Omit<Promotion, "id">) {
  posMoney(p.value);
  posMoney(p.minimum);
  if (
    !p.name.trim() ||
    p.name.length > 160 ||
    p.code.length > 80 ||
    !["fixed", "percent"].includes(p.kind) ||
    (p.kind === "percent" && p.value > 100) ||
    ![p.startsOn, p.endsOn].every(
      (x) =>
        !x || (/^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x))),
    ) ||
    (p.startsOn && p.endsOn && p.startsOn > p.endsOn)
  )
    throw new Error("Nama, nominal, atau periode promo tidak valid.");
  return p;
}
/** Sisa pembayaran yang masih bisa direfund; nol bila sudah dikoreksi. */
export function refundable(payment: PosPayment, payments: PosPayment[]) {
  if (payment.kind !== "payment") return 0;
  const reversals = payments.filter((entry) => entry.refId === payment.id);
  return reversals.some((entry) => entry.kind === "void")
    ? 0
    : payment.amount -
        reversals.reduce((sum, entry) => sum + entry.amount, 0);
}
/** Order yang belum diambil dan sudah melewati janji selesai. */
export const isOverdue = (order: PosOrder, now = Date.now()) =>
  order.status === "processing" &&
  !order.cancelled &&
  !!order.dueAt &&
  order.dueAt.toMillis() < now;
