import { Timestamp } from "../lib/time";
import type { Page } from "../lib/api";
import { api } from "./client";
import { guard } from "./guard";
import { toSubscription } from "./subscriptions";
import type { ApiSubscription } from "./subscriptions";
import type {
  Billing,
  BillingSettings,
  Invoice,
  InvoiceStatus,
  Period,
  PlanInput,
  PlatformInvoice,
  PlatformPlan,
} from "../domain/billing";
import type { PlanFeature } from "../domain/subscriptions";

interface ApiInvoice {
  id: string;
  plan_name: string;
  period: Period;
  amount: number;
  status: InvoiceStatus;
  is_live: boolean;
  checkout_url: string;
  expires_at: string | null;
  paid_at: string | null;
  paid_until: string;
  created_at: string;
  store_name?: string;
}
interface ApiBilling {
  subscription: ApiSubscription;
  can_pay: boolean;
  is_live: boolean;
  plans: {
    id: string;
    code: string;
    name: string;
    description: string;
    max_outlets: number | null;
    features: PlanFeature[];
    offers: {
      period: Period;
      amount: number;
      paid_until: string;
      terms_required: boolean;
    }[];
  }[];
  open_invoice: ApiInvoice | null;
}
interface ApiPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  price_month: number;
  price_year: number | null;
  max_outlets: number | null;
  features: PlanFeature[];
  is_active: boolean;
  sort_order: number;
}
interface ApiSettings {
  trial_plan_id: string;
  trial_days: number;
  grace_days: number;
  month_methods: string[];
  year_methods: string[];
}
const time = (value: string | null) => (value ? Timestamp.parse(value) : null);
const toInvoice = (row: ApiInvoice): Invoice => ({
  id: row.id,
  planName: row.plan_name,
  period: row.period,
  amount: row.amount,
  status: row.status,
  live: row.is_live,
  checkoutUrl: row.checkout_url || "",
  expiresAt: time(row.expires_at),
  paidAt: time(row.paid_at),
  paidUntil: row.paid_until,
  createdAt: Timestamp.parse(row.created_at),
});
const toPlan = (row: ApiPlan): PlatformPlan => ({
  id: row.id,
  code: row.code,
  name: row.name,
  description: row.description,
  priceMonth: row.price_month,
  priceYear: row.price_year,
  maxOutlets: row.max_outlets,
  features: row.features,
  active: row.is_active,
  sortOrder: row.sort_order,
});

export async function getBilling(): Promise<Billing> {
  guard(true);
  const row = await api.get<ApiBilling>("/billing");
  return {
    subscription: toSubscription(row.subscription),
    canPay: row.can_pay,
    live: row.is_live,
    plans: row.plans.map((plan) => ({
      id: plan.id,
      code: plan.code,
      name: plan.name,
      description: plan.description,
      maxOutlets: plan.max_outlets,
      features: plan.features,
      offers: (plan.offers || []).map((offer) => ({
        period: offer.period,
        amount: offer.amount,
        paidUntil: offer.paid_until,
        termsRequired: offer.terms_required,
      })),
    })),
    openInvoice: row.open_invoice ? toInvoice(row.open_invoice) : null,
  };
}
export async function listInvoices(cursor?: unknown): Promise<Page<Invoice>> {
  guard(true);
  const page = await api.page<ApiInvoice>("/billing/invoices", {}, cursor);
  return { ...page, rows: page.rows.map(toInvoice) };
}
/** `termsShown` hanya true bila layar benar-benar menampilkan kapan paket mulai berlaku. */
export async function buySubscription(
  planId: string,
  period: Period,
  termsShown: boolean,
) {
  guard(true);
  return toInvoice(
    await api.post<ApiInvoice>("/billing/invoices", {
      plan_id: planId,
      period,
      terms_shown: termsShown,
    }),
  );
}
/** Menanyakan status ke penyedia pembayaran, bukan ke alamat kembali. */
export async function refreshInvoice(id: string) {
  guard(true);
  return toInvoice(
    await api.post<ApiInvoice>(`/billing/invoices/${id}/refresh`),
  );
}

// Pengelola platform; server menolak akun lain.
export async function listPlans() {
  return (await api.get<ApiPlan[]>("/admin/plans")).map(toPlan);
}
export async function savePlan(input: PlanInput, id: string, code = "") {
  const body = {
    name: input.name.trim(),
    description: input.description.trim(),
    price_month: input.priceMonth,
    price_year: input.priceYear,
    max_outlets: input.maxOutlets,
    features: input.features,
    is_active: input.active,
    sort_order: input.sortOrder,
  };
  return toPlan(
    id
      ? await api.put<ApiPlan>(`/admin/plans/${id}`, body)
      : await api.post<ApiPlan>("/admin/plans", { code, ...body }),
  );
}
const toSettings = (row: ApiSettings): BillingSettings => ({
  trialPlanId: row.trial_plan_id,
  trialDays: row.trial_days,
  graceDays: row.grace_days,
  monthMethods: row.month_methods,
  yearMethods: row.year_methods,
});
export async function getBillingSettings() {
  return toSettings(await api.get<ApiSettings>("/admin/billing-settings"));
}
export async function saveBillingSettings(input: BillingSettings) {
  return toSettings(
    await api.put<ApiSettings>("/admin/billing-settings", {
      trial_plan_id: input.trialPlanId,
      trial_days: input.trialDays,
      grace_days: input.graceDays,
      month_methods: input.monthMethods,
      year_methods: input.yearMethods,
    }),
  );
}
export async function listPlatformInvoices(
  status?: InvoiceStatus,
  cursor?: unknown,
): Promise<Page<PlatformInvoice>> {
  const page = await api.page<ApiInvoice>(
    "/admin/invoices",
    { status },
    cursor,
  );
  return {
    ...page,
    rows: page.rows.map((row) => ({
      ...toInvoice(row),
      storeName: row.store_name || "",
    })),
  };
}
