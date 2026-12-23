import type {
  CatalogEntry,
  DiscountInput,
  PosOrder,
  Promotion,
} from "../domain/commerce";
import { emptyDiscount, promotionApplies } from "../domain/commerce";
import { productOfLine } from "../domain/backoffice";
import { dateKey, rupiah } from "../domain/business";
import { orderTag } from "./order-number";
import { applyServices, lineTotal, type DraftLine } from "./pos-cart";

/**
 * ID order pengganti diturunkan dari order lama. Satu order batal hanya bisa
 * punya satu pengganti, dari perangkat atau tab mana pun dibuatnya.
 */
export async function replacementId(orderId: string) {
  const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode("ulang:" + orderId),
    ),
    hex = [...new Uint8Array(hash)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  return [8, 12, 16, 20, 32]
    .map((end, index) => hex.slice([0, 8, 12, 16, 20][index], end))
    .join("-");
}
/** Paket member dan produk dari versi lama tidak bisa diisi dari katalog kasir. */
export const canRecreate = (order: Pick<PosOrder, "lines">) =>
  order.lines.every((line) => line.kind !== "product" || productOfLine(line));
/** Kedua order saling menyebut: kode pengganti di alasan batal, nomor lama di catatan. */
export const recreateReason = (reason: string, newId: string) =>
  `${reason.trim()} (dibuat ulang dengan kode ${newId.slice(0, 8).toUpperCase()})`;
export function recreateNotes(order: Pick<PosOrder, "number" | "notes">) {
  const own = order.notes.replace(/^Pengganti order \S+\n?/, ""),
    linked = [`Pengganti order ${orderTag(order.number)}`, own]
      .filter(Boolean)
      .join("\n");
  return linked.length > 1000 ? own : linked;
}

const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));
/** Isi keranjang dengan harga dan promo hari ini. Setiap perbedaan ditulis di `changes`. */
export function recreateCart(
  order: Pick<PosOrder, "lines" | "discountInput">,
  catalog: CatalogEntry[],
  promotions: Promotion[],
  planNames: string[],
  newId: () => string,
) {
  const changes: string[] = [],
    active = catalog.filter((entry) => entry.active);
  const lines = order.lines.map((line): DraftLine => {
    const copy: DraftLine = {
      ...line,
      id: newId(),
      serviceIds: [...line.serviceIds],
      serviceNames: [...line.serviceNames],
      catalogId: productOfLine(line),
      workerId: "",
    };
    let next: DraftLine | undefined;
    if (line.kind === "service") {
      const priced = applyServices(copy, line.serviceIds, active);
      if (priced.serviceIds.length === line.serviceIds.length) next = priced;
    } else {
      const matches = active.filter((entry) =>
          line.kind === "product"
            ? entry.kind === "product" && entry.id === copy.catalogId
            : entry.kind === "bundle" &&
              sameIds(entry.serviceIds, line.serviceIds),
        ),
        entry =
          matches.length === 1
            ? matches[0]
            : matches.find((match) => match.price === line.unitPrice);
      if (entry)
        next = {
          ...copy,
          catalogId: entry.id,
          unitPrice: entry.price,
          unitCost: entry.cost,
        };
      // Baris paket tetap bisa disimpan dengan isi dan harga dari order lama.
      else copy.catalogId ||= line.id;
    }
    if (!next)
      changes.push(
        `${line.name}: tidak ada lagi di katalog, memakai harga lama ${rupiah(line.unitPrice)}.`,
      );
    else if (next.unitPrice !== line.unitPrice)
      changes.push(
        `${line.name}: harga ${rupiah(line.unitPrice)} menjadi ${rupiah(next.unitPrice)} sesuai katalog.`,
      );
    return next || copy;
  });
  const old = order.discountInput;
  let mode: "none" | "promotion" | "manual" = "none",
    discount: DiscountInput = emptyDiscount();
  if (old.promotionId) {
    const promotion = promotions.find((entry) => entry.id === old.promotionId),
      subtotal = lines.reduce((sum, line) => sum + lineTotal(line), 0);
    if (promotion && promotionApplies(promotion, subtotal, dateKey())) {
      mode = "promotion";
      discount = old;
    } else changes.push(`Promo ${old.label} tidak berlaku lagi untuk order ini.`);
  } else if (/^Tukar \d+ poin$/.test(old.label))
    changes.push("Poin yang ditukar sudah dikembalikan. Tukar lagi bila perlu.");
  else if (planNames.includes(old.label))
    changes.push("Potongan member mengikuti keanggotaan pelanggan sekarang.");
  else if (old.value) {
    mode = "manual";
    discount = old;
  }
  return { lines, mode, discount, changes };
}
