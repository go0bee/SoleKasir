import { doc, getDocFromServer, setDoc } from "firebase/firestore";
import { db, storeId } from "../lib/firebase";
import { useSession } from "../stores/session";
import { paperFormat, paperFormats } from "../lib/commerce-order-presentation";
import type { PaperFormat } from "../lib/commerce-order-presentation";

export interface PrinterPreferences {
  format: PaperFormat;
  showTerms: boolean;
  copies: number;
}
export const defaultPrinterPreferences: PrinterPreferences = {
  format: "80mm",
  showTerms: true,
  copies: 1,
};
function guard(owner = false) {
  const session = useSession();
  if (!session.online)
    throw new Error("Sambungkan internet untuk memuat pengaturan printer.");
  if (!session.user || !session.member || !session.accessValid)
    throw new Error("Akses usaha belum aktif.");
  if (owner && !session.owner)
    throw new Error(
      "Hanya pemilik usaha yang dapat mengubah pengaturan printer.",
    );
}
export async function getPrinterPreferences(): Promise<PrinterPreferences> {
  guard();
  const snapshot = await getDocFromServer(
    doc(db, `stores/${storeId}/posSettings/printer`),
  );
  if (!snapshot.exists()) return { ...defaultPrinterPreferences };
  const saved = snapshot.data() as PrinterPreferences;
  return { ...saved, format: paperFormat(saved.format) };
}
export async function savePrinterPreferences(
  value: PrinterPreferences,
): Promise<void> {
  guard(true);
  if (
    !paperFormats.some((entry) => entry.value === value.format) ||
    typeof value.showTerms !== "boolean" ||
    !Number.isInteger(value.copies) ||
    value.copies < 1 ||
    value.copies > 3
  )
    throw new Error("Pilih ukuran kertas dan jumlah salinan 1–3.");
  await setDoc(doc(db, `stores/${storeId}/posSettings/printer`), {
    format: value.format,
    showTerms: value.showTerms,
    copies: value.copies,
  });
}
