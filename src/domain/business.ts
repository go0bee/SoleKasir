import { Timestamp } from "../lib/time";
import type { Settings } from "./types";
export const defaultSettings: Settings = {
  name: "SoleKasir",
  address: "",
  phone: "",
  hours: "09.00–18.00 WIB",
  terms:
    "Periksa kondisi barang saat pengambilan. Simpan nota sebagai bukti pengambilan.",
  receivedTemplate:
    "Halo {nama}, order {order} sudah kami terima. Estimasi selesai {estimasi}. Total {total}, sisa tagihan {sisa}. Terima kasih! — {toko}",
  readyTemplate:
    "Halo {nama}, order {order} sudah selesai dan siap diambil. Sisa tagihan {sisa}. Sampai jumpa di {toko}!",
};
export const settingsLimits = {
  name: [160, "Nama toko"],
  address: [500, "Alamat"],
  hours: [160, "Jam operasional"],
  terms: [3000, "Ketentuan"],
  receivedTemplate: [2000, "Pesan order diterima"],
  readyTemplate: [2000, "Pesan siap diambil"],
} as const;
export function settingsTooLong(settings: Settings) {
  for (const [key, [limit, label]] of Object.entries(settingsLimits))
    if (settings[key as keyof typeof settingsLimits].length > limit)
      return `${label} terlalu panjang. Maksimal ${limit} karakter.`;
  return "";
}
export function rupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}
export function dateTime(value: Timestamp | number | null | undefined) {
  return value
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(typeof value === "number" ? value : value.toMillis())
    : "—";
}
export function dateKey(value = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    calendar: "iso8601",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function dayRange(from: string, to = from) {
  const start = Date.parse(from + "T00:00:00+07:00"),
    end = Date.parse(to + "T00:00:00+07:00") + 86400000;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
    throw new Error("Periode tanggal tidak valid.");
  return { start: Timestamp.fromMillis(start), end: Timestamp.fromMillis(end) };
}
export function normalizePhone(raw: string) {
  let p = raw.replace(/[\s()+.-]/g, "");
  if (p.startsWith("0")) p = "62" + p.slice(1);
  if (p.startsWith("8")) p = "62" + p;
  if (!/^628\d{8,11}$/.test(p))
    throw new Error(
      "Isi nomor WhatsApp Indonesia, misalnya 081234567890.",
    );
  return p;
}
export function csv(rows: (string | number)[][]) {
  return (
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n")
  );
}
