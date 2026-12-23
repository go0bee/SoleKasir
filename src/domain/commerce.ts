import type { Timestamp } from "firebase/firestore";
import type { Customer, Settings } from "./types";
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
export const channelLabels = {
  outlet: "Datang ke outlet",
  pickup_delivery: "Pickup & Delivery",
  drop_point: "Drop Point",
};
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
export interface OrderLine {
  id: string;
  kind: CatalogEntry["kind"];
  name: string;
  quantity: number;
  serviceIds: string[];
  serviceNames: string[];
  unitPrice: number;
  unitCost: number;
  notes: string;
}
export interface DiscountInput {
  kind: "fixed" | "percent";
  value: number;
  label: string;
  promotionId: string;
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
  customerAddress: string;
  customerLabels: string[];
  lines: OrderLine[];
  outletId: string;
  outletName: string;
  channel: keyof typeof channelLabels;
  dropPointId: string;
  dropPointName: string;
  deliveryAddress: string;
  deliveryFee: number;
  dueAt: Timestamp;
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
  createdAt: Timestamp;
  updatedAt: Timestamp;
  createdBy: string;
  version: number;
  lastEventId: string;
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
  refId: string;
  outletId: string;
  shiftId: string;
  createdAt: Timestamp;
  createdBy: string;
  orderVersion: number;
}
/** Daftar yang sama ada di firestore.rules. */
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
export const expenseCategoryName = (value?: string) =>
  expenseCategories[value as ExpenseCategory] || "Tanpa kategori";
export interface PosExpense {
  id: string;
  description: string;
  amount: number;
  method: PosMethod;
  outletId: string;
  shiftId: string;
  createdAt: Timestamp;
  createdBy: string;
  /** Tidak ada pada catatan lama. */
  category?: ExpenseCategory;
}
export interface Shift {
  id: string;
  outletId: string;
  outletName: string;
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
  lastOperationId: string;
  lastOperationKind: string;
}
export interface PosOrderInput {
  customer: Customer;
  lines: OrderLine[];
  outletId: string;
  channel: PosOrder["channel"];
  dropPointId: string;
  deliveryAddress: string;
  deliveryFee: number;
  dueAt: Timestamp;
  discountInput: DiscountInput;
  notes: string;
  initialPayment: number;
  method: PosMethod;
  tendered: number;
  /** Poin pelanggan yang ditukar; potongannya ada di discountInput. */
  points?: number;
  /**
   * ID karyawan per baris, kosong bila belum dipilih. Bila diisi, order diberi tanda
   * bahwa stok dan petugasnya masih harus dicatat (lihat `followUp`).
   */
  workers?: string[];
}
/** Yang masih boleh diubah setelah order tersimpan. */
export type PosOrderEdit = Pick<
  PosOrder,
  "dueAt" | "notes" | "deliveryAddress"
>;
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
export interface PosReport {
  orders: PosOrder[];
  payments: PosPayment[];
  expenses: PosExpense[];
  /** Pengeluaran per kategori, terbesar dulu. Kosong berarti tanpa kategori. */
  categories: { category: string; amount: number }[];
  orderCount: number;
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
  daily: {
    date: string;
    value: number;
    count: number;
  }[];
  channels: {
    channel: string;
    count: number;
  }[];
  popular: {
    name: string;
    count: number;
  }[];
  methods: {
    method: string;
    amount: number;
  }[];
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
    estimasi: dateTime(order.dueAt),
    total: rupiah(order.total),
    sisa: rupiah(order.balance),
    toko: settings.name,
    link,
  };
  return (kind === "ready" ? settings.readyTemplate : settings.receivedTemplate)
    .split("\n")
    .filter((line) => link || !line.includes("{link}"))
    .join("\n")
    .replace(
      /\{(nama|order|estimasi|total|sisa|toko|link)\}/g,
      (_, key: string) => values[key]!,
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
    !["service", "bundle", "product"].includes(line.kind) ||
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
  posMoney(line.unitCost);
  return line;
}
export function calculatePosTotals(
  lines: OrderLine[],
  discount: DiscountInput = emptyDiscount(),
  deliveryFee = 0,
) {
  if (
    !lines.length ||
    lines.length > 20 ||
    new Set(lines.map((l) => l.id)).size !== lines.length
  )
    throw new Error("Order harus berisi 1 sampai 20 item dengan ID unik.");
  lines.forEach(validateLine);
  posMoney(deliveryFee);
  posMoney(discount.value);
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
  const costTotal = posMoney(
    lines.reduce((s, l) => s + l.quantity * l.unitCost, 0),
    "Harga pokok",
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
    costTotal,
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
export function buildPosReport(
  orders: PosOrder[],
  payments: PosPayment[],
  expenses: PosExpense[],
): PosReport {
  const active = orders.filter((o) => !o.cancelled);
  const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);
  const receipts = sum(
    payments.filter((p) => p.kind === "payment").map((p) => p.amount),
  );
  const refunds = sum(
    payments.filter((p) => p.kind === "refund").map((p) => p.amount),
  );
  const corrections = sum(
    payments.filter((p) => p.kind === "void").map((p) => p.amount),
  );
  const expenseTotal = sum(expenses.map((e) => e.amount));
  const categories = new Map<string, number>();
  for (const e of expenses)
    categories.set(
      e.category || "",
      (categories.get(e.category || "") || 0) + e.amount,
    );
  const daily = new Map<
      string,
      {
        date: string;
        value: number;
        count: number;
      }
    >(),
    channels = new Map<string, number>(),
    popular = new Map<string, number>(),
    methods = new Map<string, number>();
  for (const o of active) {
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(o.createdAt.toDate());
    const d = daily.get(day) || { date: day, value: 0, count: 0 };
    d.value += o.total;
    d.count++;
    daily.set(day, d);
    channels.set(o.channel, (channels.get(o.channel) || 0) + 1);
    for (const l of o.lines)
      for (const name of l.serviceNames.length ? l.serviceNames : [l.name])
        popular.set(name, (popular.get(name) || 0) + l.quantity);
  }
  for (const p of payments)
    methods.set(
      p.method,
      (methods.get(p.method) || 0) +
        (p.kind === "payment" ? p.amount : -p.amount),
    );
  const orderValue = sum(active.map((o) => o.total)),
    costTotal = sum(active.map((o) => o.costTotal));
  return {
    orders,
    payments,
    expenses,
    categories: [...categories]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount),
    orderCount: active.length,
    itemCount: sum(
      active.flatMap((o) =>
        o.lines.filter((l) => l.kind !== "product").map((l) => l.quantity),
      ),
    ),
    productCount: sum(
      active.flatMap((o) =>
        o.lines.filter((l) => l.kind === "product").map((l) => l.quantity),
      ),
    ),
    orderValue,
    receipts,
    refunds,
    corrections,
    expenseTotal,
    net: receipts - refunds - corrections,
    cashSurplus: receipts - refunds - corrections - expenseTotal,
    costTotal,
    estimatedProfit: orderValue - costTotal,
    balance: sum(active.filter((o) => !o.collected).map((o) => o.balance)),
    daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    channels: [...channels].map(([channel, count]) => ({ channel, count })),
    popular: [...popular]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    methods: [...methods].map(([method, amount]) => ({ method, amount })),
  };
}
