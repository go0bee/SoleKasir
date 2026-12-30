import type { DiscountInput } from "./commerce";
import type { Timestamp } from "../lib/time";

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
/** Komisi rupiah dibayar tiap layanan, atau sekali tiap barang untuk setiap petugasnya. */
export type CommissionBasis = "service" | "item";
export const commissionUnit: Record<CommissionBasis, string> = {
  service: "layanan",
  item: "barang",
};
export interface PayrollSummary {
  /** Bulan, misalnya 2026-12. */
  id: string;
  status: "draft" | "final" | "paid";
  total: number;
}
export interface Payroll extends PayrollSummary {
  /** Belum ada yang disimpan untuk bulan ini. */
  saved: boolean;
  /** Draf mengikuti pengaturan sekarang; yang terkunci memakai cara saat dikunci. */
  basis: CommissionBasis;
  /** Pokok dan komisi dihitung server dari pekerjaan yang selesai. */
  slips: Slip[];
}
/** Pukul 00.00 WIB tanggal 1 bulan berikutnya. */
export function payrollOpensAt(period: string) {
  const [year, month] = period.split("-").map(Number) as [number, number];
  return Date.UTC(year, month, 1) - 7 * 3600000;
}
export const payrollLockable = (period: string, now = Date.now()) =>
  now >= payrollOpensAt(period);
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
  /** Produk katalog yang dijual, kosong untuk bahan. */
  catalogId: string;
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
}
export interface RecipeItem {
  stockId: string;
  quantity: number;
}
export type Recipes = Record<string, RecipeItem[]>;
export const isLow = (item: StockItem) =>
  item.active && item.quantity <= item.minimum;

/* Member dan poin pelanggan */
export interface MemberPlan {
  id: string;
  name: string;
  days: number;
  price: number;
  kind: "fixed" | "percent";
  value: number;
  active: boolean;
}
export interface CustomerMembership {
  customerId: string;
  customerName: string;
  planName: string;
  kind: "fixed" | "percent";
  value: number;
  startsAt: Timestamp;
  endsAt: Timestamp;
  active: boolean;
}
export interface PointRules {
  active: boolean;
  /** Belanja (rupiah) untuk satu poin. */
  spend: number;
  /** Nilai satu poin (rupiah) saat ditukar. */
  value: number;
}
export interface PointBalance {
  customerId: string;
  customerName: string;
  balance: number;
  earned: number;
  redeemed: number;
}
export interface Loyalty {
  member: CustomerMembership | null;
  points: PointBalance;
  rules: PointRules;
}
/** Potongan nominal tidak pernah melebihi belanja; server menghitungnya sama. */
export const memberDiscount = (
  member: CustomerMembership,
  subtotal: number,
): DiscountInput => ({
  kind: member.kind,
  value:
    member.kind === "fixed" ? Math.min(member.value, subtotal) : member.value,
  label: member.planName,
  promotionId: "",
  member: true,
});
export const pointsUsable = (
  balance: number,
  subtotal: number,
  rules: PointRules,
) =>
  rules.active
    ? Math.max(0, Math.min(balance, Math.floor(subtotal / rules.value)))
    : 0;
export const pointDiscount = (
  points: number,
  rules: PointRules,
): DiscountInput => ({
  kind: "fixed",
  value: points * rules.value,
  label: `Tukar ${points} poin`,
  promotionId: "",
  points,
});

/* Pemantauan order */
/** Barang yang belum diambil selama ini perlu dilihat lagi. */
export const waitingDays = 7;
