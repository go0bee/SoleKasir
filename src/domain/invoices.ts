import type { Timestamp } from "firebase/firestore";
import type { Order, Settings } from "./types";
export interface InvoiceSnapshot {
  // Additional details for general POS invoices.
  commerce?: {
    dueAt: Timestamp;
    deliveryFee: number;
    notes: string;
    outletName: string;
    customerAddress: string;
    channel: string;
    deliveryAddress: string;
    dropPointName: string;
  };
  store: Pick<Settings, "name" | "address" | "phone" | "hours" | "terms">;
  number: string;
  date: Timestamp;
  customerName: string;
  items: {
    description: string;
    color: string;
    serviceName: string;
    quantity?: number;
    unitPrice?: number;
    serviceNames?: string[];
    price: number;
    dueAt: Timestamp;
  }[];
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  balance: number;
  cancelled: boolean;
  collected: boolean;
}
export function invoiceItemDescription(item: InvoiceSnapshot['items'][number]): string {
  return item.quantity === undefined ? item.description : `${item.description} × ${item.quantity}`;
}
export function invoiceItemServices(item: InvoiceSnapshot['items'][number]): string {
  return item.serviceNames ? item.serviceNames.join(', ') : item.serviceName;
}
export interface SharedInvoice {
  token: string;
  storeId: string;
  orderId: string;
  snapshot: InvoiceSnapshot;
  enabled: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  expiresAt: Timestamp;
  createdBy: string;
}
export type PublishedInvoiceSnapshot = Omit<InvoiceSnapshot, 'items'> & {
  lines: { name: string; quantity: number; unitPrice: number; serviceNames: string[] }[];
};
export function publishedInvoiceSnapshot(snapshot: InvoiceSnapshot): PublishedInvoiceSnapshot {
  const { items, ...rest } = snapshot;
  return { ...rest, lines: items.map(item => ({ name: item.description, quantity: item.quantity!, unitPrice: item.unitPrice!, serviceNames: item.serviceNames! })) };
}
export function normalizeInvoiceSnapshot(snapshot: InvoiceSnapshot | PublishedInvoiceSnapshot): InvoiceSnapshot {
  if (!('lines' in snapshot)) return snapshot;
  const { lines, ...rest } = snapshot;
  return { ...rest, items: lines.map(line => ({ description: line.name, quantity: line.quantity, unitPrice: line.unitPrice, serviceNames: line.serviceNames, color: '', serviceName: '', price: line.quantity * line.unitPrice, dueAt: rest.commerce!.dueAt })) };
}
export function invoiceSnapshot(
  order: Order,
  settings: Settings,
): InvoiceSnapshot {
  const { name, address, phone, hours, terms } = settings;
  return {
    store: { name, address, phone, hours, terms },
    number: order.number,
    date: order.createdAt,
    customerName: order.customerName,
    items: order.items.map(
      ({ description, color, serviceName, price, dueAt }) => ({
        description,
        color,
        serviceName,
        price,
        dueAt,
      }),
    ),
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    paid: order.paid,
    balance: order.balance,
    cancelled: order.cancelled,
    collected: order.collected,
  };
}
// Firestore map key ordering is not part of the invoice's meaning.
export function invoiceFingerprint(s: InvoiceSnapshot): string {
  return JSON.stringify([
    [
      s.store.name,
      s.store.address,
      s.store.phone,
      s.store.hours,
      s.store.terms,
    ],
    s.number,
    s.date.toMillis(),
    s.customerName,
    s.items.map((i) => [
      i.description,
      i.color,
      i.serviceName,
      i.price,
      i.dueAt.toMillis(),
      i.quantity,
      i.unitPrice,
      i.serviceNames,
    ]),
    s.subtotal,
    s.discount,
    s.total,
    s.paid,
    s.balance,
    s.cancelled,
    s.collected,
    s.commerce ? [s.commerce.dueAt.toMillis(), s.commerce.deliveryFee, s.commerce.notes, s.commerce.outletName, s.commerce.customerAddress, s.commerce.channel, s.commerce.deliveryAddress, s.commerce.dropPointName] : null,
  ]);
}
