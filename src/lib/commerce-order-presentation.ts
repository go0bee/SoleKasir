import type { PosOrder } from "../domain/commerce";
import { paymentMethods } from "../domain/commerce";
import type { Settings } from "../domain/types";
import type { InvoiceSnapshot } from "../domain/invoices";
import { rupiah } from "../domain/business";

export function manualMethodLabel(method: string) {
  return (
    paymentMethods.find((entry) => entry.value === method)?.label || method
  );
}
export function channelLabel(channel: string) {
  return (
    (
      {
        outlet: "Datang ke outlet",
        pickup_delivery: "Antar jemput",
        drop_point: "Drop point",
      } as Record<string, string>
    )[channel] || channel
  );
}
export function posStatusLabel(order: PosOrder) {
  return order.cancelled
    ? "Dibatalkan"
    : order.collected
      ? "Sudah diambil"
      : order.status === "done"
        ? "Selesai"
        : "Diproses";
}
// Adapt the general order into the existing, locally rendered export format.
// A quantity is represented once with its complete line amount (never duplicated).
export function commerceInvoiceSnapshot(
  order: PosOrder,
  settings: Settings,
  showTerms = true,
): InvoiceSnapshot {
  return {
    store: {
      name: settings.name,
      address: settings.address,
      phone: settings.phone,
      hours: settings.hours,
      terms: showTerms ? settings.terms : "",
    },
    number: order.number,
    date: order.createdAt,
    customerName: order.customerName,
    items: order.lines.map((line) => ({
      description: `${line.name} × ${line.quantity}`,
      color: "",
      serviceName: [
        line.serviceNames.join(", "),
        `${line.quantity} × ${rupiah(line.unitPrice)}`,
        line.notes,
      ]
        .filter(Boolean)
        .join(" · "),
      price: line.quantity * line.unitPrice,
      dueAt: order.dueAt,
    })),
    commerce: {
      dueAt: order.dueAt,
      deliveryFee: order.deliveryFee,
      notes: order.notes,
      outletName: order.outletName,
      customerAddress: order.customerAddress,
      channel: channelLabel(order.channel),
      deliveryAddress: order.deliveryAddress,
      dropPointName: order.dropPointName,
    },
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    paid: order.paid,
    balance: order.balance,
    cancelled: order.cancelled,
    collected: order.collected,
  };
}

// Public links expose billing details only; operational notes and addresses stay private.
export function publicCommerceInvoiceSnapshot(order: PosOrder, settings: Settings): InvoiceSnapshot {
  const snapshot = commerceInvoiceSnapshot(order, settings);
  return {
    ...snapshot,
    items: order.lines.map(line => ({ description: line.name, color: '', serviceName: '', quantity: line.quantity, unitPrice: line.unitPrice, serviceNames: [...line.serviceNames], price: line.quantity * line.unitPrice, dueAt: order.dueAt })),
    commerce: { ...snapshot.commerce!, notes: '', customerAddress: '', deliveryAddress: '' },
  };
}
