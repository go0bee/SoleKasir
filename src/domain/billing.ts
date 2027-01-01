import { dateKey } from "./business";
import type { Timestamp } from "../lib/time";
import type { PlanFeature, StorePlan, Subscription } from "./subscriptions";

export type Period = "month" | "year";
export type InvoiceStatus = "pending" | "paid" | "expired" | "failed";
export interface Offer {
  period: Period;
  amount: number;
  /** Hari terakhir langganan bila dibayar hari ini. */
  paidUntil: string;
  termsRequired: boolean;
}
export interface PlanOffer extends StorePlan {
  description: string;
  offers: Offer[];
}
export interface Invoice {
  id: string;
  planName: string;
  period: Period;
  amount: number;
  status: InvoiceStatus;
  live: boolean;
  checkoutUrl: string;
  expiresAt: Timestamp | null;
  paidAt: Timestamp | null;
  paidUntil: string;
  createdAt: Timestamp;
}
export interface PlatformInvoice extends Invoice {
  storeName: string;
}
export interface Billing {
  subscription: Subscription;
  canPay: boolean;
  live: boolean;
  plans: PlanOffer[];
  openInvoice: Invoice | null;
}
export interface PlanInput {
  name: string;
  description: string;
  priceMonth: number;
  /** null: tidak dijual per tahun. */
  priceYear: number | null;
  /** null: tanpa batas. */
  maxOutlets: number | null;
  features: PlanFeature[];
  active: boolean;
  sortOrder: number;
}
export interface PlatformPlan extends PlanInput {
  id: string;
  code: string;
}
export interface BillingSettings {
  trialPlanId: string;
  trialDays: number;
  graceDays: number;
  monthMethods: string[];
  yearMethods: string[];
}

export const periodLabels: Record<Period, string> = {
  month: "1 bulan",
  year: "1 tahun",
};
export const invoiceLabels: Record<InvoiceStatus, string> = {
  pending: "Menunggu pembayaran",
  paid: "Lunas",
  expired: "Kedaluwarsa",
  failed: "Gagal",
};
export const featureLabels: Record<PlanFeature, string> = {
  payroll: "Gaji dan komisi",
  loyalty: "Member dan poin pelanggan",
  delivery: "Order antar jemput",
};
export const outletLimit = (max: number | null) =>
  max ? `Maksimal ${max} outlet aktif` : "Outlet tanpa batas";

export function longDate(key: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "long",
  }).format(Date.parse(key + "T12:00:00+07:00"));
}
const daysUntil = (key: string, now: number) =>
  Math.round((Date.parse(key) - Date.parse(dateKey(now))) / 86400000);

export type SubscriptionPhase =
  | "endless"
  | "active"
  | "ending"
  | "grace"
  | "ended"
  | "suspended";
/** Keadaan langganan pada hari ini (WIB), termasuk bila tanggal berganti saat aplikasi terbuka. */
export function subscriptionPhase(
  sub: Subscription,
  now = Date.now(),
): SubscriptionPhase {
  if (sub.access === "suspended") return "suspended";
  if (sub.access === "expired") return "ended";
  if (!sub.expiresOn) return "endless";
  const today = dateKey(now);
  if (today > (sub.worksUntil || sub.expiresOn)) return "ended";
  if (today > sub.expiresOn) return "grace";
  return daysUntil(sub.expiresOn, now) <= 7 ? "ending" : "active";
}
/** Hari yang masih bisa dipakai, termasuk hari ini. */
export const daysLeft = (sub: Subscription, now = Date.now()) =>
  sub.expiresOn ? Math.max(0, daysUntil(sub.expiresOn, now) + 1) : 0;

/** "qris, va_bri" menjadi kode tanpa kembaran. Kosong berarti semua metode. */
export const methodCodes = (text: string) => [
  ...new Set(
    text
      .toLowerCase()
      .split(/[\s,]+/)
      .filter(Boolean),
  ),
];
/** Halaman bayar hanya boleh alamat web, dan masih terbuka. */
export function canCheckout(invoice: Invoice, now = Date.now()) {
  return (
    invoice.status === "pending" &&
    /^https?:\/\//i.test(invoice.checkoutUrl) &&
    !!invoice.expiresAt &&
    invoice.expiresAt.toMillis() > now
  );
}
