import type { OrderLine, PosOrder } from "../domain/commerce";
import { channelLabels, paymentMethods } from "../domain/commerce";
import type { Settings } from "../domain/types";
import type { InvoiceSnapshot } from "../domain/invoices";

export function manualMethodLabel(method: string) {
  return (
    paymentMethods.find((entry) => entry.value === method)?.label || method
  );
}
/** Posisi semua baris yang satu barang dengan baris ini, termasuk dirinya. */
export function sameItem(lines: OrderLine[], index: number): number[] {
  const group = lines[index]?.itemGroup;
  return group
    ? lines.flatMap((line, i) => (line.itemGroup === group ? [i] : []))
    : [index];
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
      description: line.name,
      serviceName: [line.serviceNames.join(", "), line.notes]
        .filter(Boolean)
        .join(" · "),
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      price: line.quantity * line.unitPrice,
    })),
    dueAt: order.dueAt,
    outletName: order.outletName,
    channel: channelLabels[order.channel],
    dropPointName: order.dropPointName,
    deliveryAddress: order.deliveryAddress,
    deliveryFee: order.deliveryFee,
    notes: order.notes,
    subtotal: order.subtotal,
    discount: order.discount,
    discountLabel: order.discountInput.label,
    total: order.total,
    paid: order.paid,
    balance: order.balance,
    cancelled: order.cancelled,
    collected: order.collected,
  };
}
