import { describe, expect, it } from "vitest";
import type { CatalogEntry, OrderLine, PosOrder, Promotion } from "../src/domain/commerce";
import { emptyDiscount } from "../src/domain/commerce";
import { canRecreate, recreateCart, recreateNotes, recreateReason, replacementId } from "../src/lib/order-recreate";

const entry = (id: string, value: Partial<CatalogEntry> = {}): CatalogEntry => ({ id, kind: "service", name: id, description: "", category: "", price: 10000, cost: 2000, active: true, serviceIds: [], ...value });
const catalog = [
  entry("cuci", { price: 60000, cost: 10000 }),
  entry("sol", { price: 40000 }),
  entry("mati", { active: false }),
  entry("paket", { kind: "bundle", price: 85000, serviceIds: ["cuci", "sol"] }),
  entry("sikat", { kind: "product", price: 25000 }),
];
const line = (value: Partial<OrderLine>): OrderLine => ({ id: "lama", kind: "service", name: "Sepatu", quantity: 2, serviceIds: ["cuci"], serviceNames: ["Cuci"], unitPrice: 60000, unitCost: 10000, notes: "Noda", ...value });
let count = 0;
const make = (lines: OrderLine[], discountInput = emptyDiscount(), promotions: Promotion[] = [], plans: string[] = []) =>
  recreateCart({ lines, discountInput }, catalog, promotions, plans, () => "baru" + count++);
const money = (texts: string[]) => texts.map((text) => text.replace(/\u00a0/g, " "));

describe("buat ulang order", () => {
  it("ID pengganti tetap sama, berbentuk UUID, dan berantai", async () => {
    const first = await replacementId("a");
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(await replacementId("a")).toBe(first);
    expect(await replacementId(first)).not.toBe(first);
    expect(await replacementId("b")).not.toBe(first);
  });
  it("menyalin barang, jumlah, dan catatan dengan ID baris baru", () => {
    const { lines, changes, mode } = make([line({}), line({ kind: "product", id: "sikat__1", name: "Sikat", serviceIds: [], serviceNames: [], unitPrice: 25000 })]);
    expect(lines[0]).toMatchObject({ name: "Sepatu", quantity: 2, notes: "Noda", unitPrice: 60000, workerId: "" });
    expect(lines[0]!.id).not.toBe("lama");
    expect(lines[1]).toMatchObject({ kind: "product", catalogId: "sikat", unitPrice: 25000 });
    expect(changes).toEqual([]);
    expect(mode).toBe("none");
  });
  it("memakai harga katalog hari ini dan menyebut bedanya", () => {
    const { lines, changes } = make([line({ unitPrice: 50000 }), line({ kind: "bundle", name: "Tas", serviceIds: ["sol", "cuci"], unitPrice: 80000 })]);
    expect(lines.map((l) => l.unitPrice)).toEqual([60000, 85000]);
    expect(lines[1]!.catalogId).toBe("paket");
    expect(money(changes)).toEqual(["Sepatu: harga Rp 50.000 menjadi Rp 60.000 sesuai katalog.", "Tas: harga Rp 80.000 menjadi Rp 85.000 sesuai katalog."]);
  });
  it("yang hilang dari katalog tetap terbawa dengan harga lama", () => {
    const { lines, changes } = make([line({ serviceIds: ["cuci", "mati"], serviceNames: ["Cuci", "Mati"], unitPrice: 70000 }), line({ kind: "bundle", name: "Tas", serviceIds: ["mati"], unitPrice: 5000 })]);
    expect(lines[0]).toMatchObject({ serviceIds: ["cuci", "mati"], unitPrice: 70000 });
    expect(lines[1]!.catalogId).toBeTruthy();
    expect(changes).toHaveLength(2);
  });
  it("potongan: promo diperiksa lagi, poin dan member tidak ikut, isian sendiri tetap", () => {
    const promo: Promotion = { id: "p", name: "Hemat", code: "", kind: "percent", value: 10, minimum: 0, startsOn: "", endsOn: "", active: true };
    const used = { kind: "percent" as const, value: 10, label: "Hemat", promotionId: "p" };
    expect(make([line({})], used, [promo]).mode).toBe("promotion");
    expect(make([line({})], used, [{ ...promo, active: false }])).toMatchObject({ mode: "none", changes: [expect.stringContaining("Hemat")] });
    expect(make([line({})], { kind: "fixed", value: 5000, label: "Tukar 10 poin", promotionId: "" })).toMatchObject({ mode: "none", changes: [expect.stringContaining("Poin")] });
    expect(make([line({})], { kind: "percent", value: 10, label: "Gold", promotionId: "" }, [], ["Gold"])).toMatchObject({ mode: "none", changes: [expect.stringContaining("member")] });
    expect(make([line({})], { kind: "fixed", value: 5000, label: "Langganan", promotionId: "" })).toMatchObject({ mode: "manual", discount: { value: 5000 }, changes: [] });
  });
  it("order paket member tidak bisa dibuat ulang dari kasir", () => {
    const plan = line({ kind: "product", id: "plan-1", serviceIds: [], serviceNames: [] });
    expect(canRecreate({ lines: [plan] })).toBe(false);
    expect(canRecreate({ lines: [line({}), line({ kind: "product", id: "sikat__0" })] })).toBe(true);
  });
  it("kedua order saling menyebut tanpa menumpuk atau memotong catatan", () => {
    expect(recreateReason(" Salah barang ", "4f8a1c2e-1")).toBe("Salah barang (dibuat ulang dengan kode 4F8A1C2E)");
    const notes = recreateNotes({ number: "SK-261224-AAAAAAAA", notes: "Titip satpam" } as PosOrder);
    expect(notes).toBe("Pengganti order SK-261224-AAAAAAAA\nTitip satpam");
    expect(recreateNotes({ number: "SK-261225-BBBBBBBB", notes } as PosOrder)).toBe("Pengganti order SK-261225-BBBBBBBB\nTitip satpam");
    expect(recreateNotes({ number: "SK-1", notes: "a".repeat(1000) } as PosOrder)).toBe("a".repeat(1000));
  });
});
