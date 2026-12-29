import { api } from "./client";
import { guard } from "./guard";
import { toCustomer } from "./api-map";
import type { ApiCustomer } from "./api-map";
import type { Page } from "../lib/api";
import { readDevice, writeDevice } from "../lib/device-store";
import { useSession } from "../stores/session";
import {
  defaultSettings,
  normalizePhone,
  settingsTooLong,
} from "../domain/business";
import type { Customer, Settings } from "../domain/types";

export async function listCustomers(
  search = "",
  cursor?: unknown,
): Promise<Page<Customer>> {
  guard();
  const text = search.trim();
  let q = text;
  if (/^[+\d]/.test(text)) {
    // Server menyimpan 628…; samakan awalan 08 dan 8 yang biasa diketik.
    const digits = text.replace(/\D/g, "");
    q = digits.startsWith("0")
      ? "62" + digits.slice(1)
      : digits.startsWith("8")
        ? "62" + digits
        : digits;
  }
  const page = await api.page<ApiCustomer>("/customers", { q }, cursor);
  return { ...page, rows: page.rows.map(toCustomer) };
}
type ApiCustomerDetail = ApiCustomer & {
  totals: { order_count: number; order_total: number; balance_amount: number };
};
export async function getCustomer(id: string) {
  guard();
  const row = await api.get<ApiCustomerDetail>(`/customers/${id}`);
  return {
    customer: toCustomer(row),
    summary: {
      orders: row.totals.order_count,
      value: row.totals.order_total,
      balance: row.totals.balance_amount,
    },
  };
}
export async function saveCustomer(
  value: Pick<Customer, "name" | "phone" | "notes" | "address" | "labels">,
  id?: string,
) {
  guard();
  const body = {
    name: value.name.trim(),
    phone: normalizePhone(value.phone),
    notes: value.notes.trim(),
    address: value.address.trim(),
    labels: value.labels,
  };
  if (!body.name) throw new Error("Isi nama pelanggan.");
  if (
    body.address.length > 1000 ||
    body.labels.length > 10 ||
    body.labels.some((label) => label.length > 80)
  )
    throw new Error(
      "Alamat maksimal 1000 karakter. Maksimal 10 label, masing-masing 80 karakter.",
    );
  const saved = id
    ? await api.put<ApiCustomer>(`/customers/${id}`, body)
    : await api.post<ApiCustomer>("/customers", body);
  return saved.id;
}

/** Identitas toko dari server; hanya template pesan yang disimpan di perangkat. */
type Profile = Pick<Settings, "name" | "address" | "phone" | "hours" | "terms">;
const settingsKey = () => `toko:${useSession().activeStoreId}`;
const deviceTemplates = () => {
  const { receivedTemplate, readyTemplate } = readDevice(
    settingsKey(),
    defaultSettings,
  );
  return { receivedTemplate, readyTemplate };
};
export async function getSettings(): Promise<Settings> {
  guard();
  return {
    ...(await api.get<Profile>("/stores/current/profile")),
    ...deviceTemplates(),
  };
}
export async function saveSettings(settings: Settings) {
  guard(true);
  const problem = settingsTooLong(settings),
    { receivedTemplate, readyTemplate } = settings;
  if (!settings.name.trim()) throw new Error("Isi nama toko.");
  if (problem) throw new Error(problem);
  const phone = settings.phone.trim() && normalizePhone(settings.phone);
  const profile = await api.put<Profile>("/stores/current/profile", {
    name: settings.name.trim(),
    address: settings.address.trim(),
    phone,
    hours: settings.hours.trim(),
    terms: settings.terms.trim(),
  });
  writeDevice(settingsKey(), { receivedTemplate, readyTemplate });
  return { ...profile, receivedTemplate, readyTemplate };
}
