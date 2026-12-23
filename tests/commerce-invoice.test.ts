import { afterEach, describe, expect, it, vi } from "vitest";
import { Timestamp } from "firebase/firestore";
import type { PosOrder } from "../src/domain/commerce";
import { defaultSettings } from "../src/domain/business";
import { commerceInvoiceSnapshot, paperFormat, paperFormats, publicCommerceInvoiceSnapshot, slipProblem, unitCount } from "../src/lib/commerce-order-presentation";
import { invoiceFingerprint, normalizeInvoiceSnapshot, publishedInvoiceSnapshot } from "../src/domain/invoices";
import { renderInvoiceCanvas } from "../src/lib/invoice-export";

const timestamp = Timestamp.fromDate(new Date("2026-10-20T10:00:00+07:00"));
const order: PosOrder = {
  id: "test", number: "POS-TEST", customerId: "customer", customerName: "Pelanggan Uji", customerPhone: "6281234567890", customerAddress: "Alamat uji", customerLabels: [],
  lines: [{ id: "line1", kind: "bundle", name: "Tas", quantity: 3, serviceIds: ["clean", "care"], serviceNames: ["Cuci", "Perawatan"], unitPrice: 40000, unitCost: 10000, notes: "" }, { id: "line2", kind: "product", name: "Sikat", quantity: 1, serviceIds: [], serviceNames: [], unitPrice: 10000, unitCost: 5000, notes: "" }],
  outletId: "outlet", outletName: "Outlet Uji", channel: "pickup_delivery", dropPointId: "", dropPointName: "", deliveryAddress: "Alamat jemput", deliveryFee: 5000,
  dueAt: timestamp, status: "done", collected: true, cancelled: false, subtotal: 130000, discount: 10000, discountInput: { kind: "fixed", value: 10000, label: "Diskon", promotionId: "" }, total: 125000, costTotal: 35000, paid: 125000, balance: 0, notes: "Catatan uji", createdAt: timestamp, updatedAt: timestamp, createdBy: "owner", version: 3, lastEventId: "collect",
};
afterEach(() => vi.unstubAllGlobals());
describe("Kertas dan resi", () => {
  it("format tak dikenal memakai 80 mm, dan daftarnya sama dengan firestore.rules", async () => {
    expect(paperFormat("72mm")).toBe("72mm");
    expect(paperFormat("100mm")).toBe("80mm");
    expect(paperFormat(undefined)).toBe("80mm");
    const rules = (await import("node:fs")).readFileSync("firestore.rules", "utf8");
    expect(rules).toContain(`format in [${paperFormats.map((entry) => `'${entry.value}'`).join(",")}]`);
  });
  it("resi hanya untuk order antar jemput yang beralamat dan belum batal", () => {
    expect(slipProblem(order)).toBe("");
    expect(slipProblem({ ...order, deliveryAddress: "  " })).toContain("Alamat");
    expect(slipProblem({ ...order, cancelled: true })).toContain("dibatalkan");
    expect(slipProblem({ ...order, channel: "outlet" })).toContain("antar jemput");
    expect(unitCount(order)).toBe(4);
  });
});
describe("General order invoice export", () => {
  it("retains package quantity and totals without adding delivery twice", () => {
    const snapshot = commerceInvoiceSnapshot(order, defaultSettings);
    expect(snapshot.items).toHaveLength(2);
    expect(snapshot.items[0].description).toBe("Tas × 3");
    expect(snapshot.items[0].price).toBe(120000);
    expect(snapshot.items.reduce((sum, line) => sum + line.price, 0)).toBe(snapshot.subtotal);
    expect(snapshot.subtotal - snapshot.discount + snapshot.commerce!.deliveryFee).toBe(snapshot.total);
    expect(snapshot.total).toBe(order.total);
    expect(commerceInvoiceSnapshot(order, defaultSettings, false).store.terms).toBe("");
  });
  it("renders one order estimate, delivery, and general collection wording", () => {
    const drawn: string[] = [];
    const context = { measureText: (value: string) => ({ width: value.length * 10 }), fillRect: () => {}, fillText: (value: string) => drawn.push(value) };
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
    renderInvoiceCanvas(commerceInvoiceSnapshot(order, defaultSettings));
    expect(drawn.filter((value) => value.startsWith("Estimasi"))).toHaveLength(1);
    expect(drawn.filter((value) => value === "Antar jemput")).toHaveLength(1);
    expect(drawn).toContain("Barang telah diambil.");
    expect(drawn).toContain("Catatan: Catatan uji");
    expect(drawn).not.toContain("Sepatu telah diambil.");
  });
  it("renders published invoice quantities and prices after reading a public link", () => {
    const drawn: string[] = [];
    const context = { measureText: (value: string) => ({ width: value.length * 10 }), fillRect: () => {}, fillText: (value: string) => drawn.push(value) };
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
    const snapshot = normalizeInvoiceSnapshot(publishedInvoiceSnapshot(publicCommerceInvoiceSnapshot(order, defaultSettings)));
    renderInvoiceCanvas(snapshot);
    expect(drawn).toContain("01. Tas × 3");
    expect(drawn).toContain("Cuci, Perawatan");
    expect(drawn).toContain(`3 × ${new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(40000)}`);
    expect(drawn.filter(value => value.startsWith("Estimasi"))).toHaveLength(1);
    expect(drawn).not.toContain("Catatan: Catatan uji");
  });
  it("publishes quantities and delivery without exposing operational or customer private fields", () => {
    const snapshot = publicCommerceInvoiceSnapshot({ ...order, lines: order.lines.map(line => ({ ...line, notes: 'Secret item note' })) }, defaultSettings);
    expect(snapshot.items[0]).toMatchObject({ description: 'Tas', quantity: 3, unitPrice: 40000, serviceNames: ['Cuci', 'Perawatan'], price: 120000 });
    expect(snapshot.commerce).toMatchObject({ deliveryFee: 5000, notes: '', customerAddress: '', deliveryAddress: '' });
    expect(JSON.stringify(snapshot)).not.toContain('Secret item note');
    expect(snapshot).not.toHaveProperty('customerPhone');
    expect(snapshot.items[0]).not.toHaveProperty('unitCost');
    expect(invoiceFingerprint(snapshot)).not.toBe(invoiceFingerprint(publicCommerceInvoiceSnapshot({ ...order, deliveryFee: 6000 }, defaultSettings)));
    expect(invoiceFingerprint(normalizeInvoiceSnapshot(publishedInvoiceSnapshot(snapshot)))).toBe(invoiceFingerprint(snapshot));
  });
});
