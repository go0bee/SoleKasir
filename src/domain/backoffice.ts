import type { Timestamp } from "firebase/firestore";
import type { DiscountInput, OrderLine, PosOrder } from "./commerce";
import { posMoney } from "./commerce";

/* Karyawan dan pembagian kerja */
export type StaffRole = "admin" | "kasir" | "teknisi" | "kurir";
export const staffRoles: { value: StaffRole; label: string; hint: string }[] = [
  { value: "admin", label: "Admin", hint: "Mengatur layanan, promo, dan stok" },
  { value: "kasir", label: "Kasir", hint: "Menerima order dan pembayaran" },
  { value: "teknisi", label: "Teknisi", hint: "Mengerjakan barang pelanggan" },
  { value: "kurir", label: "Kurir", hint: "Menjemput dan mengantar barang" },
];
export interface Employee {
  id: string;
  name: string;
  phone: string;
  roles: StaffRole[];
  outletId: string;
  active: boolean;
}
export interface Salary {
  base: number;
  perItem: number;
  percent: number;
}
export const emptySalary = (): Salary => ({ base: 0, perItem: 0, percent: 0 });
export interface Work {
  id: string;
  orderId: string;
  orderNumber: string;
  lineIndex: number;
  lineName: string;
  quantity: number;
  amount: number;
  employeeId: string;
  employeeName: string;
  done: boolean;
  doneAt: Timestamp | null;
  createdBy: string;
}

/* Gaji per bulan */
export interface Slip {
  employeeId: string;
  name: string;
  base: number;
  items: number;
  work: number;
  commission: number;
  bonus: number;
  absence: number;
  damage: number;
  advance: number;
  total: number;
}
export interface Payroll {
  id: string;
  status: "draft" | "final" | "paid";
  slips: Slip[];
  total: number;
  updatedAt: Timestamp;
  updatedBy: string;
}
export const maxSlips = 50;
/** Pukul 00.00 WIB tanggal 1 bulan berikutnya. */
export function payrollOpensAt(period: string) {
  const [year, month] = period.split("-").map(Number) as [number, number];
  return Date.UTC(year, month, 1) - 7 * 3600000;
}
export const payrollLockable = (period: string, now = Date.now()) =>
  now >= payrollOpensAt(period);
/** Pekerjaan selesai yang tidak ikut terhitung di slip yang sudah dikunci. */
export function missedWork(slips: Slip[], work: Work[]) {
  const totals = new Map<
    string,
    { employeeId: string; name: string; items: number; work: number }
  >();
  for (const entry of work) {
    const slip = slips.find((row) => row.employeeId === entry.employeeId),
      row = totals.get(entry.employeeId) || {
        employeeId: entry.employeeId,
        name: slip?.name || entry.employeeName,
        items: -(slip?.items || 0),
        work: -(slip?.work || 0),
      };
    row.items += entry.quantity;
    row.work += entry.amount;
    totals.set(entry.employeeId, row);
  }
  return [...totals.values()].filter((row) => row.items > 0);
}
export function slipTotal(slip: Omit<Slip, "total">) {
  return (
    slip.base +
    slip.commission +
    slip.bonus -
    slip.absence -
    slip.damage -
    slip.advance
  );
}
/** Penyesuaian yang sudah diisi pemilik dipertahankan saat komisi dihitung ulang. */
export function buildSlips(
  employees: Employee[],
  salaries: Record<string, Salary>,
  work: Work[],
  previous: Slip[] = [],
): Slip[] {
  return employees
    .filter(
      (employee) =>
        employee.active ||
        work.some((entry) => entry.employeeId === employee.id),
    )
    .map((employee) => {
      const salary = salaries[employee.id] || emptySalary(),
        own = work.filter((entry) => entry.employeeId === employee.id),
        old = previous.find((slip) => slip.employeeId === employee.id);
      const items = own.reduce((sum, entry) => sum + entry.quantity, 0),
        value = own.reduce((sum, entry) => sum + entry.amount, 0);
      const slip = {
        employeeId: employee.id,
        name: employee.name,
        base: salary.base,
        items,
        work: value,
        commission:
          salary.perItem * items + Math.floor((value * salary.percent) / 100),
        bonus: old?.bonus || 0,
        absence: old?.absence || 0,
        damage: old?.damage || 0,
        advance: old?.advance || 0,
      };
      return { ...slip, total: slipTotal(slip) };
    });
}
export function validateSlips(slips: Slip[]) {
  if (slips.length > maxSlips)
    throw new Error(`Satu periode memuat paling banyak ${maxSlips} karyawan.`);
  for (const slip of slips) {
    for (const value of [
      slip.base,
      slip.commission,
      slip.bonus,
      slip.absence,
      slip.damage,
      slip.advance,
    ])
      posMoney(value);
    if (slip.total !== slipTotal(slip))
      throw new Error(`Hitungan gaji ${slip.name} tidak cocok.`);
    if (slip.total < 0)
      throw new Error(`Potongan ${slip.name} melebihi gajinya.`);
  }
  return posMoney(
    slips.reduce((sum, slip) => sum + slip.total, 0),
    "Total gaji",
  );
}

/* Stok bahan dan produk */
export const stockUnits = ["pcs", "ml", "gr", "lembar", "pasang"] as const;
export interface StockItem {
  id: string;
  kind: "material" | "product";
  name: string;
  unit: (typeof stockUnits)[number];
  quantity: number;
  minimum: number;
  active: boolean;
  lastMoveId: string;
  updatedAt: Timestamp;
}
export interface StockMove {
  id: string;
  stockId: string;
  stockName: string;
  delta: number;
  after: number;
  kind: "restock" | "adjust" | "use" | "return";
  reason: string;
  orderId: string;
  createdAt: Timestamp;
  createdBy: string;
}
export interface RecipeItem {
  stockId: string;
  quantity: number;
}
/** Ada selama stok atau petugas sebuah order baru belum selesai dicatat. */
export interface FollowUp {
  id: string;
  stock: boolean;
  workers: string[];
  createdAt: Timestamp;
  createdBy: string;
}
export type Recipes = Record<string, RecipeItem[]>;
export const isLow = (item: StockItem) =>
  item.active && item.quantity <= item.minimum;
/** ID baris produk menyimpan ID katalog supaya stoknya bisa dilacak dari order. */
export const productLineId = (catalogId: string, index: number) =>
  `${catalogId}__${index}`;
export const productOfLine = (line: OrderLine) =>
  line.kind === "product" && line.id.includes("__")
    ? line.id.slice(0, line.id.lastIndexOf("__"))
    : "";
/** Pemakaian stok satu order: resep tiap layanan dikali jumlah, ditambah produk terjual. */
export function stockUsage(lines: OrderLine[], recipes: Recipes) {
  const usage = new Map<string, number>();
  const add = (id: string, quantity: number) =>
    usage.set(id, (usage.get(id) || 0) + quantity);
  for (const line of lines) {
    const product = productOfLine(line);
    if (product) add(product, line.quantity);
    for (const serviceId of line.serviceIds)
      for (const item of recipes[serviceId] || [])
        add(item.stockId, item.quantity * line.quantity);
  }
  return usage;
}

/* Membership dan poin pelanggan */
export interface MemberPlan {
  id: string;
  name: string;
  days: number;
  price: number;
  kind: "fixed" | "percent";
  value: number;
  active: boolean;
}
export interface Membership {
  id: string;
  customerName: string;
  planId: string;
  planName: string;
  kind: "fixed" | "percent";
  value: number;
  orderId: string;
  startsAt: Timestamp;
  endsAt: Timestamp;
  createdBy: string;
}
export const memberActive = (
  member: Pick<Membership, "endsAt"> | null | undefined,
  now = Date.now(),
) => !!member && member.endsAt.toMillis() > now;
export function memberDiscount(
  member: Membership,
  subtotal: number,
): DiscountInput {
  return {
    kind: member.kind,
    value:
      member.kind === "fixed" ? Math.min(member.value, subtotal) : member.value,
    label: member.planName,
    promotionId: "",
  };
}
export interface PointSettings {
  active: boolean;
  /** Belanja (rupiah) untuk satu poin. */
  spend: number;
  /** Nilai satu poin (rupiah) saat ditukar. */
  value: number;
}
export const defaultPointSettings: PointSettings = {
  active: false,
  spend: 10000,
  value: 100,
};
export interface PointBalance {
  id: string;
  customerName: string;
  balance: number;
  earned: number;
  redeemed: number;
  lastMoveId: string;
  updatedAt: Timestamp;
}
export const pointsEarned = (total: number, settings: PointSettings) =>
  settings.active ? Math.floor(total / settings.spend) : 0;
/** Poin yang ditarik saat uang order dikembalikan, sebanding dengan nominalnya. */
export const pointsRevoked = (
  points: number,
  total: number,
  paidBefore: number,
  paidAfter: number,
) =>
  total > 0
    ? Math.floor((points * paidBefore) / total) -
      Math.floor((points * paidAfter) / total)
    : 0;
export interface PointMove {
  id: string;
  customerId: string;
  orderId: string;
  kind: "earn" | "redeem" | "return" | "revoke";
  points: number;
  paymentId?: string;
  createdAt: Timestamp;
  createdBy: string;
}
export const pointsUsable = (
  balance: number,
  subtotal: number,
  settings: PointSettings,
) =>
  settings.active
    ? Math.max(0, Math.min(balance, Math.floor(subtotal / settings.value)))
    : 0;
export const pointDiscount = (
  points: number,
  settings: PointSettings,
): DiscountInput => ({
  kind: "fixed",
  value: points * settings.value,
  label: `Tukar ${points} poin`,
  promotionId: "",
});

/* Pemantauan order */
export const waitingDays = 7;
/** Sudah selesai atau lewat janji, tetapi barang belum diambil lebih dari tujuh hari. */
export function waitingLong(order: PosOrder, now = Date.now()) {
  return (
    !order.cancelled &&
    !order.collected &&
    now - order.createdAt.toMillis() > waitingDays * 86400000
  );
}
