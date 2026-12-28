import { readDevice, writeDevice } from "../lib/device-store";
import { useSession } from "../stores/session";

export interface PrinterPreferences {
  format: "58mm" | "80mm" | "a4";
  showTerms: boolean;
  copies: number;
}
export const defaultPrinterPreferences: PrinterPreferences = {
  format: "80mm",
  showTerms: true,
  copies: 1,
};
const key = () => `printer:${useSession().activeStoreId}`;
const valid = (value: PrinterPreferences) =>
  ["58mm", "80mm", "a4"].includes(value.format) &&
  typeof value.showTerms === "boolean" &&
  Number.isInteger(value.copies) &&
  value.copies >= 1 &&
  value.copies <= 3;
/** Printer menempel pada perangkat, jadi pilihannya juga disimpan di perangkat. */
export function getPrinterPreferences(): PrinterPreferences {
  const saved = readDevice(key(), defaultPrinterPreferences);
  return valid(saved) ? saved : { ...defaultPrinterPreferences };
}
export function savePrinterPreferences(value: PrinterPreferences) {
  if (!valid(value))
    throw new Error("Pilih ukuran kertas dan jumlah salinan 1–3.");
  writeDevice(key(), value);
}
