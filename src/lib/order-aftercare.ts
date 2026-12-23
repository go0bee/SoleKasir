import { reactive } from "vue";
import { backoffice } from "../data/backoffice";

/** Order yang susulannya sedang dikerjakan dari perangkat ini. */
export const following = reactive(new Set<string>());
/**
 * Potong stok dan bagikan pekerjaan sesudah order tersimpan, tanpa ditunggu layar.
 * Bila gagal atau halaman ditutup, tandanya tetap ada di server dan bisa diulang.
 */
export async function followUpOrder(orderId: string) {
  if (following.has(orderId)) return;
  following.add(orderId);
  try {
    await backoffice().followUp(orderId);
  } catch (error) {
    console.error("Susulan order belum selesai:", error);
  } finally {
    following.delete(orderId);
  }
}

const key = "solekasir:cetak-otomatis";
export interface AutoPrint {
  receipt: boolean;
  label: boolean;
}
export function readAutoPrint(): AutoPrint {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    return { receipt: !!saved.receipt, label: !!saved.label };
  } catch {
    return { receipt: false, label: false };
  }
}
export function saveAutoPrint(value: AutoPrint) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Penyimpanan diblokir: pilihan hanya berlaku di layar ini.
  }
}

/** Browser ponsel tidak menahan halaman saat mencetak, jadi tunggu tandanya sebentar. */
export function printNow() {
  return new Promise<void>((resolve) => {
    window.addEventListener("afterprint", () => resolve(), { once: true });
    window.print();
    setTimeout(resolve, 1000);
  });
}
