import type { CatalogEntry, OrderLine } from "../domain/commerce";

/** Keranjang di layar kasir. Perhitungan akhir tetap diperiksa domain/commerce. */
export type DraftLine = OrderLine & { catalogId: string; workerId: string };
export const maxLines = 20;
export const maxQuantity = 999;

export function emptyLine(
  id: string,
  kind: OrderLine["kind"] = "service",
): DraftLine {
  return {
    id,
    kind,
    name: "",
    quantity: 1,
    serviceIds: [],
    serviceNames: [],
    unitPrice: 0,
    unitCost: 0,
    notes: "",
    catalogId: "",
    workerId: "",
  };
}

/** Nama, harga, dan harga pokok mengikuti layanan yang dicentang. */
export function applyServices(
  line: DraftLine,
  serviceIds: string[],
  catalog: CatalogEntry[],
): DraftLine {
  const selected = catalog.filter(
    (entry) => entry.kind === "service" && serviceIds.includes(entry.id),
  );
  return {
    ...line,
    serviceIds: selected.map((entry) => entry.id),
    serviceNames: selected.map((entry) => entry.name),
    unitPrice: selected.reduce((sum, entry) => sum + entry.price, 0),
    unitCost: selected.reduce((sum, entry) => sum + entry.cost, 0),
  };
}

/** Baris baru dari kartu katalog yang diketuk. */
export function lineFromEntry(
  id: string,
  entry: CatalogEntry,
  catalog: CatalogEntry[],
): DraftLine {
  const line = emptyLine(id, entry.kind);
  if (entry.kind === "service") return applyServices(line, [entry.id], catalog);
  const serviceIds = entry.kind === "bundle" ? [...entry.serviceIds] : [];
  return {
    ...line,
    catalogId: entry.id,
    name: entry.kind === "product" ? entry.name : "",
    unitPrice: entry.price,
    unitCost: entry.cost,
    serviceIds,
    serviceNames: serviceIds.map(
      (serviceId) =>
        catalog.find((service) => service.id === serviceId)?.name ||
        "Layanan paket",
    ),
  };
}

/** Produk yang sama menambah jumlah, kecuali harga atau catatannya sudah diubah kasir. */
export function addProduct(
  lines: DraftLine[],
  entry: CatalogEntry,
  id: string,
): DraftLine[] {
  const same = lines.find(
    (line) =>
      line.kind === "product" &&
      line.catalogId === entry.id &&
      line.unitPrice === entry.price &&
      !line.notes &&
      line.quantity < maxQuantity,
  );
  if (same)
    return lines.map((line) =>
      line === same ? { ...line, quantity: line.quantity + 1 } : line,
    );
  return [...lines, lineFromEntry(id, entry, [])];
}

export function categoriesOf(entries: CatalogEntry[]): string[] {
  return [
    ...new Set(entries.map((entry) => entry.category.trim()).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "id"));
}

export function filterCatalog(
  entries: CatalogEntry[],
  query: string,
  category = "",
): CatalogEntry[] {
  const words = query.toLocaleLowerCase("id").split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    const text = `${entry.name} ${entry.category}`.toLocaleLowerCase("id");
    return (
      (!category || entry.category.trim() === category) &&
      words.every((word) => text.includes(word))
    );
  });
}

export const lineTotal = (line: OrderLine) =>
  (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0);
