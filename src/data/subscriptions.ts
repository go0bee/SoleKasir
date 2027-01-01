import { auth } from "../lib/firebase";
import { ApiError } from "../lib/api";
import type { Page } from "../lib/api";
import { Timestamp } from "../lib/time";
import { api } from "./client";
import { dateKey, normalizePhone } from "../domain/business";
import type {
  PlanFeature,
  RegistrationInput,
  SignupRequest,
  Subscription,
} from "../domain/subscriptions";

interface ApiApplication {
  id: string;
  name: string;
  email: string;
  phone: string;
  business_name: string;
  address: string;
  status: SignupRequest["status"];
  reason: string;
  store_id: string | null;
  reviewed_at: string | null;
  created_at: string;
}
export interface ApiSubscription {
  access: "active" | "expired" | "suspended";
  expires_on: string;
  reason: string;
  works_until: string;
  is_trial: boolean;
  plan: {
    id: string;
    code: string;
    name: string;
    max_outlets: number | null;
    features: PlanFeature[];
  } | null;
}
const toRequest = (row: ApiApplication): SignupRequest => ({
  id: row.id,
  name: row.name,
  email: row.email,
  phone: row.phone,
  businessName: row.business_name,
  address: row.address,
  status: row.status,
  storeId: row.store_id || "",
  reason: row.reason,
  createdAt: Timestamp.parse(row.created_at),
  reviewedAt: row.reviewed_at ? Timestamp.parse(row.reviewed_at) : null,
});
export const toSubscription = (row: ApiSubscription): Subscription => ({
  access: row.access,
  expiresOn: row.expires_on,
  worksUntil: row.works_until,
  trial: row.is_trial,
  plan: row.plan && {
    id: row.plan.id,
    code: row.plan.code,
    name: row.plan.name,
    maxOutlets: row.plan.max_outlets,
    features: row.plan.features,
  },
  reason: row.reason,
});

export function validateRegistration(
  input: RegistrationInput,
): RegistrationInput {
  const value = {
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    phone: normalizePhone(input.phone),
    businessName: input.businessName.trim(),
    address: input.address.trim(),
  };
  if (
    !value.name ||
    value.name.length > 160 ||
    !value.businessName ||
    value.businessName.length > 160 ||
    value.address.length > 500 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email) ||
    value.email.length > 254
  )
    throw new Error("Isi nama, email, dan nama usaha dengan lengkap.");
  return value;
}
/** Hari terakhir langganan: mulai hari ini sampai 365 hari lagi. */
export function subscriptionEnd(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))
    throw new Error("Tanggal masa aktif tidak valid.");
  if (date < dateKey() || date > dateKey(Date.now() + 365 * 86400000))
    throw new Error("Masa aktif mulai hari ini dan maksimal 365 hari.");
  return date;
}
function online() {
  if (!navigator.onLine)
    throw new Error("Sambungkan internet terlebih dahulu.");
}
/** Permohonan milik akun yang sedang masuk. */
export async function getApplication(): Promise<SignupRequest | null> {
  try {
    return toRequest(await api.get<ApiApplication>("/application"));
  } catch (error) {
    if (error instanceof ApiError && error.code === "APPLICATION_NOT_FOUND")
      return null;
    throw error;
  }
}
export async function submitApplication(input: RegistrationInput) {
  online();
  const user = auth.currentUser;
  if (!user) throw new Error("Masuk terlebih dahulu.");
  const value = validateRegistration(input);
  if (user.email) {
    if (value.email !== user.email.toLowerCase())
      throw new Error("Email harus sesuai akun yang masuk.");
  } else if (
    !user.phoneNumber ||
    value.phone !== normalizePhone(user.phoneNumber)
  )
    throw new Error("Nomor harus sesuai nomor akun yang telah diverifikasi.");
  await api.post("/application", {
    name: value.name,
    email: value.email,
    phone: value.phone,
    business_name: value.businessName,
    address: value.address,
  });
}
/** Tanpa tanggal, toko mulai dengan masa coba. */
export async function approveApplication(id: string, date = "") {
  online();
  await api.post(
    `/admin/applications/${id}/approve`,
    date ? { expires_on: subscriptionEnd(date) } : {},
  );
}
export async function rejectApplication(id: string, reason: string) {
  online();
  if (!reason.trim() || reason.length > 1000)
    throw new Error("Isi alasan penolakan maksimal 1.000 karakter.");
  await api.post(`/admin/applications/${id}/reject`, { reason: reason.trim() });
}
export async function setSubscription(
  request: SignupRequest,
  date: string,
  status: "active" | "suspended",
  reason: string,
  planId = "",
) {
  online();
  if (request.status !== "approved" || !request.storeId)
    throw new Error("Toko belum disetujui.");
  if (reason.length > 1000 || (status === "suspended" && !reason.trim()))
    throw new Error("Isi alasan penangguhan maksimal 1.000 karakter.");
  await api.put(
    `/admin/stores/${request.storeId}/subscription`,
    status === "active"
      ? {
          status,
          expires_on: subscriptionEnd(date),
          reason: reason.trim(),
          // Tanpa plan_id, paket toko tidak berubah.
          ...(planId ? { plan_id: planId } : {}),
        }
      : { status, reason: reason.trim() },
  );
}
export async function listApplications(
  status?: SignupRequest["status"],
  cursor?: unknown,
): Promise<Page<SignupRequest>> {
  const page = await api.page<ApiApplication>(
    "/admin/applications",
    { status },
    cursor,
  );
  return { ...page, rows: page.rows.map(toRequest) };
}
export async function getApplicationSubscription(
  request: SignupRequest,
): Promise<Subscription | null> {
  if (!request.storeId) return null;
  // Tidak ada endpoint satu toko; cari menurut nama lalu cocokkan ID-nya.
  const stores = await api.all<{ id: string; subscription: ApiSubscription }>(
    "/admin/stores",
    { q: request.businessName },
  );
  const store = stores.find((row) => row.id === request.storeId);
  return store ? toSubscription(store.subscription) : null;
}
/** Tidak ada endpoint "apakah saya pengelola": server menolak selain pengelola. */
export async function isPlatformAdmin() {
  try {
    await api.get("/admin/stores", { page_size: 1 });
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return false;
    throw error;
  }
}
