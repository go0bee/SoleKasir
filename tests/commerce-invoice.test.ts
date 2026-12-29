import { afterEach, describe, expect, it, vi } from "vitest";
import { Timestamp } from "../src/lib/time";
import type { PosOrder } from "../src/domain/commerce";
import { defaultSettings } from "../src/domain/business";
import { commerceInvoiceSnapshot } from "../src/lib/commerce-order-presentation";
import { renderInvoiceCanvas } from "../src/lib/invoice-export";

const timestamp = Timestamp.parse("2026-10-20T10:00:00+07:00");
const order: PosOrder = {
  id: "test", number: "POS-TEST", customerId: "customer", customerName: "Pelanggan Uji", customerPhone: "6281234567890",
  lines: [{ id: "line1", kind: "bundle", name: "Tas", quantity: 3, serviceIds: ["clean", "care"], serviceNames: ["Cuci", "Perawatan"], unitPrice: 40000, notes: "" }, { id: "line2", kind: "product", name: "Sikat", quantity: 1, serviceIds: [], serviceNames: [], unitPrice: 10000, notes: "" }],
  outletId: "outlet", outletName: "Outlet Uji", channel: "outlet", dropPointName: "", deliveryAddress: "", deliveryFee: 0, version: 1, dueAt: timestamp, status: "done", collected: true, cancelled: false, subtotal: 130000, discount: 10000, discountInput: { kind: "fixed", value: 10000, label: "Diskon", promotionId: "" }, total: 120000, costTotal: 35000, paid: 120000, balance: 0, notes: "Catatan uji", createdAt: timestamp, updatedAt: timestamp,
};
function draw(value: PosOrder) {
  const drawn: string[] = [];
  const context = { measureText: (text: string) => ({ width: text.length * 10 }), fillRect: () => {}, fillText: (text: string) => drawn.push(text) };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  renderInvoiceCanvas(commerceInvoiceSnapshot(value, defaultSettings));
  return drawn;
}
afterEach(() => vi.unstubAllGlobals());
describe("nota PNG dan PDF", () => {
  it("menghitung tiap baris sekali", () => {
    const snapshot = commerceInvoiceSnapshot(order, defaultSettings);
    expect(snapshot.items.map((item) => [item.description, item.price])).toEqual([["Tas", 120000], ["Sikat", 10000]]);
    expect(snapshot.subtotal - snapshot.discount).toBe(snapshot.total);
    expect(commerceInvoiceSnapshot(order, defaultSettings, false).store.terms).toBe("");
  });
  it("menggambar satu estimasi, catatan, dan status pengambilan", () => {
    const drawn = draw(order);
    expect(drawn.filter((text) => text.startsWith("Estimasi"))).toHaveLength(1);
    expect(drawn).toContain("Outlet Uji · Datang ke outlet");
    expect(drawn).toContain("Barang telah diambil.");
    expect(drawn).toContain("Catatan: Catatan uji");
  });
  it("menulis alamat dan ongkos antar jemput", () => {
    const drawn = draw({ ...order, channel: "pickup_delivery", deliveryAddress: "Jalan Uji 1", deliveryFee: 15000, total: 135000 });
    expect(drawn).toEqual(expect.arrayContaining(["Outlet Uji · Antar jemput", "Jalan Uji 1", "Antar jemput"]));
    expect(draw(order)).not.toContain("Antar jemput");
  });
  it("tidak menulis estimasi bila janji selesai kosong", () => {
    expect(draw({ ...order, dueAt: null }).some((text) => text.startsWith("Estimasi"))).toBe(false);
  });
});
