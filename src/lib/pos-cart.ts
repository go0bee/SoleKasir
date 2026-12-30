import { maxOrderLines } from "../domain/commerce";
import type {
  CatalogEntry,
  OrderLine,
  PosOrderInput,
} from "../domain/commerce";

/** Keranjang di layar kasir. Harga katalog dihitung server, kecuali diubah pemilik. */
export type DraftLine = OrderLine & {
  kind: CatalogEntry["kind"];
  catalogId: string;
  workerId: string;
  /** Harga per unit diisi pemilik, bukan dari katalog. */
  manualPrice?: boolean;
};
export const maxQuantity = 999;

export function emptyLine(
  id: string,
  kind: DraftLine["kind"] = "service",
): DraftLine {
  return {
    id,
    kind,
    name: "",
    quantity: 1,
    serviceIds: [],
    serviceNames: [],
    unitPrice: 0,
    notes: "",
    catalogId: "",
    workerId: "",
  };
}

/** Nama layanan dan harga mengikuti layanan yang dicentang; harga manual ikut diganti. */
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
    manualPrice: false,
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
    serviceIds,
    serviceNames: serviceIds.map(
      (serviceId) =>
        catalog.find((service) => service.id === serviceId)?.name ||
        "Layanan paket",
    ),
  };
}

/** Produk yang sama menambah jumlah, kecuali harga atau catatannya sudah diubah. */
export function addProduct(
  lines: DraftLine[],
  entry: CatalogEntry,
  id: string,
): DraftLine[] {
  const same = lines.find(
    (line) =>
      line.kind === "product" &&
      line.catalogId === entry.id &&
      !line.notes &&
      !line.manualPrice &&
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

/** Server menyimpan satu layanan per baris, jadi barang dengan tiga layanan memakai tiga baris. */
export const orderLineCount = (lines: DraftLine[]) =>
  lines.reduce(
    (sum, line) =>
      sum + (line.kind === "service" ? Math.max(1, line.serviceIds.length) : 1),
    0,
  );
export const fitsOrder = (lines: DraftLine[]) =>
  orderLineCount(lines) <= maxOrderLines;

/** Harga satu barang dibagi ke layanannya sebanding harga katalog, tanpa sisa rupiah. */
export function splitPrice(total: number, prices: number[]): number[] {
  const sum = prices.reduce((a, b) => a + b, 0);
  let before = 0,
    given = 0;
  return prices.map((price, index) => {
    before += sum ? price : 1;
    const until =
      index === prices.length - 1
        ? total
        : Math.floor((total * before) / (sum || prices.length));
    const part = until - given;
    given = until;
    return part;
  });
}
/** Baris yang dikirim ke server; nama barang pelanggan ikut di catatannya. */
export function orderItems(
  lines: DraftLine[],
  catalog: CatalogEntry[],
): PosOrderInput["items"] {
  let group = 0;
  return lines.flatMap((line) => {
    const name = line.kind === "product" ? "" : line.name.trim(),
      notes = [name, line.notes.trim()].filter(Boolean).join(" · ");
    if (notes.length > 1000)
      throw new Error(`Catatan ${line.name} terlalu panjang.`);
    const ids = line.kind === "service" ? line.serviceIds : [line.catalogId];
    const prices = line.manualPrice
      ? splitPrice(
          line.unitPrice,
          ids.map((id) => catalog.find((entry) => entry.id === id)?.price || 0),
        )
      : [];
    // Server perlu tahu layanan mana yang satu barang untuk menghitung komisi per barang.
    const shared = ids.length > 1 ? { itemGroup: ++group } : {};
    return ids.map((catalogId, index) => ({
        catalogId,
        ...shared,
        ...(line.manualPrice ? { unitPrice: prices[index] } : {}),
        quantity: line.quantity,
        notes,
        workerId: line.workerId,
    }));
  });
}

/** Draf lama mengikuti katalog terbaru, kecuali harga manual dari pemilik; yang tidak dijual lagi dilepas. */
export function refreshLines(
  lines: DraftLine[],
  catalog: CatalogEntry[],
  canPrice: boolean,
): DraftLine[] {
  const active = catalog.filter((entry) => entry.active);
  const priced = (next: DraftLine, line: DraftLine): DraftLine =>
    canPrice && line.manualPrice
      ? { ...next, unitPrice: line.unitPrice, manualPrice: true }
      : next;
  return lines.flatMap((line) => {
    if (line.kind === "service") {
      const next = applyServices(line, line.serviceIds, active);
      if (!next.serviceIds.length) return [];
      // Harga manual berlaku untuk seluruh layanannya, jadi lepas bila isinya berubah.
      return [
        next.serviceIds.length === line.serviceIds.length
          ? priced(next, line)
          : next,
      ];
    }
    const entry = active.find((item) => item.id === line.catalogId);
    if (!entry) return [];
    return [
      priced(
        {
          ...lineFromEntry(line.id, entry, catalog),
          name: line.kind === "product" ? entry.name : line.name,
          quantity: line.quantity,
          notes: line.notes,
          workerId: line.workerId,
        },
        line,
      ),
    ];
  });
}
