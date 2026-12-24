import { dateKey, defaultSettings } from "../domain/business";

export const prefixPattern = /^[A-Z0-9]{2,6}$/;
/**
 * AWALAN-TTBBHH-KODE. Kodenya 8 huruf pertama ID order, jadi dua kasir tidak
 * berebut urutan. firestore.rules memeriksa bentuk dan kodenya.
 */
export function orderNumber(
  prefix: string | undefined,
  id: string,
  now = Date.now(),
) {
  if (!/^[0-9a-f]{8}-/.test(id)) return "POS-" + id.toUpperCase();
  const start = prefixPattern.test(prefix || "")
    ? prefix
    : defaultSettings.prefix;
  return `${start}-${dateKey(now).slice(2).replaceAll("-", "")}-${id.slice(0, 8).toUpperCase()}`;
}
/** Nomor untuk ruang sempit. Nomor lama dipotong setelah kode uniknya. */
export const orderTag = (number: string) =>
  /^POS-[0-9A-F]{8}(?=-[0-9A-F]{4}-)/.exec(number)?.[0] || number;

/** Cara mencari satu ketikan: awal nomor, kode pendek, dan/atau pelanggan. */
export function orderSearch(text: string) {
  const term = text.trim().toUpperCase(),
    code = /^(?:POS-|[A-Z0-9]{2,6}-\d{6}-)?([0-9A-F]{8})(?:-|$)/.exec(term)?.[1],
    number = /^(POS-|[A-Z0-9]{2,6}-\d)/.test(term) ? term : "";
  return {
    number,
    code: code?.toLowerCase() || "",
    // "0812-1111" juga berbentuk awalan nomor order, jadi pelanggan tetap dicari.
    customers: !number || /^[+\d][\d\s()+.-]*$/.test(term),
  };
}
