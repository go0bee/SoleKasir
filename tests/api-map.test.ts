import { describe, expect, it } from "vitest";
import { toEvent, toInvite, toMember } from "../src/data/api-map";
import type { ApiAuditEntry } from "../src/data/api-map";
import { toReceipt } from "../src/data/public-links";
import { sameItem } from "../src/lib/commerce-order-presentation";
import type { OrderLine } from "../src/domain/commerce";
import { whatsAppUrl } from "../src/lib/whatsapp";

const at = "2026-12-24T10:00:00Z";
const entry = (action: string, metadata: ApiAuditEntry["metadata"]) =>
  toEvent({ id: "1", action, reason: "", created_at: at, actor: { name: "Alya" }, metadata } as ApiAuditEntry);

describe("aktivitas order", () => {
  it("menulis isian yang berubah saja, alamat tanpa isinya", () => {
    const event = entry("order.edit", { changed: ["notes", "delivery_address"], before: { due_at: at, notes: "" }, after: { due_at: at, notes: "Tali putih" } });
    expect(event).toMatchObject({ kind: "edit", changes: ["Catatan: kosong menjadi Tali putih", "Alamat antar jemput diganti"] });
  });
  it("menulis harga yang diubah kasir", () => {
    const [change] = entry("order.create", { changed_prices: [{ name: "Sikat", catalog_price: 25000, unit_price: 20000 }] }).changes;
    expect(change!.replace(/\u00a0/g, " ")).toBe("Sikat: harga Rp 25.000 menjadi Rp 20.000");
  });
  it("menyebut link yang dibagikan, dan aktivitas tanpa rincian tetap terbaca", () => {
    expect(entry("order.share", { link: "tracking" }).changes).toEqual(["Link status"]);
    expect(entry("order.collect", null).changes).toEqual([]);
  });
});
it("undangan dan anggota dari server", () => {
  expect(toInvite({ id: "i", name: "Budi", status: "open", expires_at: at, user_id: null, claimed_at: null })).toMatchObject({ userId: "", claimedAt: null });
  expect(toMember({ user_id: "u", name: "Budi", role: "cashier", state: "waiting", contact: "b@x.test", contact_verified: false })).toMatchObject({ id: "u", role: "kasir", state: "waiting" });
});
it("nota pelanggan memakai angka dari server", () => {
  const receipt = toReceipt({
    store: { name: "Toko", address: "", phone: "", hours: "", terms: "" }, order_number: "POS-1", customer_name: "Alya", status: "collected", outlet_name: "Pusat", channel: "drop_point", drop_point_name: "Kampus",
    items: [{ name: "Tas", services: null, quantity: 2, unit_price: 5000, line_total: 10000 }], subtotal: 10000, discount_total: 1000, discount_label: "Promo", delivery_fee: 0, total_amount: 9000, paid_amount: 9000, balance_amount: 0, due_at: null, created_at: at,
  });
  expect(receipt).toMatchObject({ channel: "Drop point", dropPointName: "Kampus", dueAt: null, collected: true, cancelled: false, discount: 1000, total: 9000 });
  expect(receipt.items[0]).toMatchObject({ serviceName: "", price: 10000 });
});
it("layanan pada barang yang sama memakai satu petugas, baris lama berdiri sendiri", () => {
  const lines = [1, undefined, 1, 2].map((itemGroup) => ({ itemGroup }) as OrderLine);
  expect(lines.map((_, index) => sameItem(lines, index))).toEqual([[0, 2], [1], [0, 2], [3]]);
});
it("nomor bebas tulis menjadi alamat WhatsApp", () => {
  expect(whatsAppUrl("0812-3456 789")).toBe("https://wa.me/628123456789");
  expect(whatsAppUrl("+62 812", "Halo & apa")).toBe("https://wa.me/62812?text=Halo%20%26%20apa");
});
