import { api } from "./client";
import { Timestamp } from "../lib/time";
import { isToken } from "../lib/token";
import { ApiError } from "../lib/api";
import { channelLabels } from "../domain/commerce";
import type { Channel } from "../domain/commerce";
import type { InvoiceSnapshot } from "../domain/invoices";
import type { OrderTrack } from "../domain/order-links";

/** Halaman pelanggan: tanpa akun, jadi tidak melewati guard. */
async function read<T>(kind: "receipts" | "tracking", token: string) {
  if (!isToken(token)) throw new ApiError("LINK_NOT_FOUND", "bad token", 404);
  return api.open<T>(`/public/${kind}/${token}`);
}
const due = (value: string | null) => (value ? Timestamp.parse(value) : null);

export interface ApiReceipt {
  store: InvoiceSnapshot["store"];
  order_number: string;
  customer_name: string;
  status: OrderTrack["stage"];
  outlet_name: string;
  channel: Channel;
  drop_point_name: string;
  items: {
    name: string;
    services: string[] | null;
    quantity: number;
    unit_price: number;
    line_total: number;
  }[];
  subtotal: number;
  discount_total: number;
  discount_label: string;
  delivery_fee: number;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  due_at: string | null;
  created_at: string;
}
export const toReceipt = (row: ApiReceipt): InvoiceSnapshot => ({
  store: row.store,
  number: row.order_number,
  date: Timestamp.parse(row.created_at),
  dueAt: due(row.due_at),
  outletName: row.outlet_name,
  channel: channelLabels[row.channel] || "",
  dropPointName: row.drop_point_name || "",
  deliveryAddress: "",
  deliveryFee: row.delivery_fee,
  notes: "",
  customerName: row.customer_name,
  items: row.items.map((item) => ({
    description: item.name,
    serviceName: (item.services || []).join(", "),
    quantity: item.quantity,
    unitPrice: item.unit_price,
    price: item.line_total,
  })),
  subtotal: row.subtotal,
  discount: row.discount_total,
  discountLabel: row.discount_label,
  total: row.total_amount,
  paid: row.paid_amount,
  balance: row.balance_amount,
  cancelled: row.status === "cancelled",
  collected: row.status === "collected",
});
export const getPublicReceipt = async (token: string) =>
  toReceipt(await read<ApiReceipt>("receipts", token));

export async function getPublicTrack(token: string): Promise<OrderTrack> {
  const row = await read<{
    store_name: string;
    store_phone: string;
    order_number: string;
    outlet_name: string;
    status: OrderTrack["stage"];
    due_at: string | null;
  }>("tracking", token);
  return {
    storeName: row.store_name,
    storePhone: row.store_phone,
    number: row.order_number,
    outletName: row.outlet_name,
    stage: row.status,
    dueAt: due(row.due_at),
  };
}
