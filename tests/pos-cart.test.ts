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
    expect(orderItems(lines)).toEqual([
      { catalogId: "clean", quantity: 2, notes: "Vans · Noda", workerId: "w" },
      { catalogId: "repair", quantity: 2, notes: "Vans · Noda", workerId: "w" },
      { catalogId: "pack", quantity: 1, notes: "Tas", workerId: "" },
      { catalogId: "brush", quantity: 1, notes: "", workerId: "" },
    ]);
    expect(orderLineCount(lines)).toBe(4);
  });

  it("draf mengikuti harga katalog terbaru dan melepas yang tidak dijual lagi", () => {
    const lines = [{ ...lineFromEntry("a", brush, catalog), quantity: 3 }, { ...applyServices(emptyLine("b"), ["clean"], catalog), name: "Vans" }];
    expect(refreshLines(lines, [{ ...brush, price: 30000 }, { ...clean, active: false }])).toMatchObject([{ id: "a", quantity: 3, unitPrice: 30000 }]);
  });
});
