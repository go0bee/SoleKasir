import { describe, expect, it } from "vitest";
import type { CatalogEntry } from "../src/domain/commerce";
import {
  addProduct,
  applyServices,
  categoriesOf,
  emptyLine,
  filterCatalog,
  lineFromEntry,
  lineTotal,
  orderItems,
  orderLineCount,
  refreshLines,
  splitPrice,
} from "../src/lib/pos-cart";

const entry = (id: string, value: Partial<CatalogEntry> = {}): CatalogEntry => ({
  id,
  kind: "service",
  name: id,
  description: "",
  category: "",
  price: 10000,
  cost: 2000,
  active: true,
  serviceIds: [],
  ...value,
});
const clean = entry("clean", { name: "Cleaning", category: "Perawatan", price: 60000, cost: 10000 });
const repair = entry("repair", { name: "Perbaikan sol", category: "Perbaikan", price: 40000, cost: 15000 });
const pack = entry("pack", { kind: "bundle", name: "Paket lengkap", price: 85000, cost: 25000, serviceIds: ["clean", "repair"] });
const brush = entry("brush", { kind: "product", name: "Sikat", price: 25000, cost: 12000 });
const catalog = [clean, repair, pack, brush];

describe("keranjang kasir", () => {
  it("menjumlahkan harga layanan yang dipilih", () => {
    const line = applyServices(emptyLine("a"), ["repair", "clean", "pack"], catalog);
    expect(line).toMatchObject({ serviceIds: ["clean", "repair"], serviceNames: ["Cleaning", "Perbaikan sol"], unitPrice: 100000 });
    expect(applyServices(line, [], catalog)).toMatchObject({ unitPrice: 0, serviceIds: [] });
  });

  it("memakai harga paket, bukan jumlah layanannya, dan meminta nama barang", () => {
    expect(lineFromEntry("a", pack, catalog)).toMatchObject({ kind: "bundle", catalogId: "pack", name: "", unitPrice: 85000, serviceNames: ["Cleaning", "Perbaikan sol"] });
  });

  it("menambah jumlah untuk produk yang sama", () => {
    const twice = addProduct(addProduct([], brush, "a"), brush, "b");
    expect(twice).toHaveLength(1);
    expect(twice[0]).toMatchObject({ id: "a", name: "Sikat", quantity: 2 });
    expect(lineTotal(twice[0]!)).toBe(50000);
  });

  it("tidak menimpa produk yang sudah diberi catatan", () => {
    const noted = [{ ...lineFromEntry("a", brush, catalog), notes: "bonus" }];
    expect(addProduct(noted, brush, "b")).toHaveLength(2);
  });

  it("menyaring katalog menurut kata dan kategori", () => {
    expect(categoriesOf(catalog)).toEqual(["Perawatan", "Perbaikan"]);
    expect(filterCatalog(catalog, "SOL perb").map((e) => e.id)).toEqual(["repair"]);
    expect(filterCatalog(catalog, "", "Perawatan").map((e) => e.id)).toEqual(["clean"]);
  });

  it("mengirim satu baris API per layanan, dengan nama barang di catatan", () => {
    const shoe = { ...applyServices(emptyLine("a"), ["clean", "repair"], catalog), name: "Vans", notes: "Noda", quantity: 2, workerId: "w" };
    const lines = [shoe, { ...lineFromEntry("b", pack, catalog), name: "Tas" }, lineFromEntry("c", brush, catalog)];
    expect(orderItems(lines, catalog)).toEqual([
      { catalogId: "clean", itemGroup: 1, quantity: 2, notes: "Vans · Noda", workerId: "w" },
      { catalogId: "repair", itemGroup: 1, quantity: 2, notes: "Vans · Noda", workerId: "w" },
      { catalogId: "pack", quantity: 1, notes: "Tas", workerId: "" },
      { catalogId: "brush", quantity: 1, notes: "", workerId: "" },
    ]);
    expect(orderLineCount(lines)).toBe(4);
    expect(orderItems([shoe, shoe], catalog).map((item) => item.itemGroup)).toEqual([1, 1, 2, 2]);
  });

  it("harga manual dikirim, dan dibagi ke tiap layanan tanpa selisih", () => {
    const shoe = { ...applyServices(emptyLine("a"), ["clean", "repair"], catalog), name: "Vans", unitPrice: 77777, manualPrice: true };
    const prices = orderItems([shoe], catalog).map((item) => item.unitPrice);
    expect(prices).toEqual([46666, 31111]);
    expect(orderItems([{ ...lineFromEntry("b", brush, catalog), unitPrice: 0, manualPrice: true }], catalog)[0]).toMatchObject({ catalogId: "brush", unitPrice: 0 });
    expect(splitPrice(100, [0, 0, 0])).toEqual([33, 33, 34]);
    expect(addProduct([{ ...lineFromEntry("b", brush, catalog), unitPrice: 1, manualPrice: true }], brush, "c")).toHaveLength(2);
    expect(applyServices(shoe, ["clean"], catalog)).toMatchObject({ unitPrice: 60000, manualPrice: false });
  });

  it("draf menyimpan harga manual, kecuali layanannya berkurang", () => {
    const shoe = { ...applyServices(emptyLine("a"), ["clean", "repair"], catalog), name: "Vans", unitPrice: 5000, manualPrice: true };
    expect(refreshLines([shoe], catalog, true)[0]).toMatchObject({ unitPrice: 5000, manualPrice: true });
    expect(refreshLines([shoe], [clean], true)[0]).toMatchObject({ unitPrice: 60000, manualPrice: false });
    expect(refreshLines([shoe], catalog, false)[0]!.manualPrice).toBe(false);
  });

  it("draf mengikuti harga katalog terbaru dan melepas yang tidak dijual lagi", () => {
    const lines = [{ ...lineFromEntry("a", brush, catalog), quantity: 3 }, { ...applyServices(emptyLine("b"), ["clean"], catalog), name: "Vans" }];
    expect(refreshLines(lines, [{ ...brush, price: 30000 }, { ...clean, active: false }], true)).toMatchObject([{ id: "a", quantity: 3, unitPrice: 30000 }]);
  });
});
