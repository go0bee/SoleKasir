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
/** Daftar yang sama ada di firestore.rules. */
export const paperFormats = [
  { value: "58mm", label: "Thermal 58 mm" },
  { value: "72mm", label: "Thermal 72 mm" },
  { value: "80mm", label: "Thermal 80 mm" },
  { value: "a4", label: "Kertas A4" },
] as const;
export type PaperFormat = (typeof paperFormats)[number]["value"];
/** Ukuran dari versi aplikasi lain yang belum dikenal di sini dicetak 80 mm. */
export const paperFormat = (value: unknown): PaperFormat =>
  paperFormats.find((entry) => entry.value === value)?.value || "80mm";
export const unitCount = (order: Pick<PosOrder, "lines">) =>
  order.lines.reduce((sum, line) => sum + line.quantity, 0);
/** Alasan resi belum bisa dicetak, atau kosong bila bisa. */
export function slipProblem(
  order: Pick<PosOrder, "channel" | "cancelled" | "deliveryAddress">,
) {
  if (order.channel !== "pickup_delivery")
    return "Resi hanya untuk order antar jemput.";
  if (order.cancelled) return "Order ini sudah dibatalkan.";
  return order.deliveryAddress.trim()
    ? ""
    : "Alamat antar masih kosong. Isi dulu lewat Ubah jadwal, alamat, catatan.";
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
