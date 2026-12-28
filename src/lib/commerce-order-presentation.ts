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
      serviceName: [
        line.serviceNames.join(", "),
        `${line.quantity} × ${rupiah(line.unitPrice)}`,
        line.notes,
      ]
        .filter(Boolean)
        .join(" · "),
      price: line.quantity * line.unitPrice,
    })),
    dueAt: order.dueAt,
    outletName: order.outletName,
    notes: order.notes,
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    paid: order.paid,
    balance: order.balance,
    cancelled: order.cancelled,
    collected: order.collected,
  };
}
