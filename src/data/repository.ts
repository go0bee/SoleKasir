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

/** Nama toko dari server; isi nota dan pesan lainnya masih disimpan di perangkat. */
const settingsKey = () => `toko:${useSession().activeStoreId}`;
export function getSettings(): Settings {
  return {
    ...readDevice(settingsKey(), defaultSettings),
    name: useSession().storeName || defaultSettings.name,
  };
}
export function saveSettings({ name: _, ...settings }: Settings) {
  guard(true);
  const phone = settings.phone.trim() && normalizePhone(settings.phone),
    problem = settingsTooLong({ ...settings, name: "" });
  if (problem) throw new Error(problem);
  writeDevice(settingsKey(), { ...settings, phone });
}
