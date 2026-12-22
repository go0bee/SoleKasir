import { backoffice } from "../data/backoffice";

/**
 * Langkah setelah order tersimpan: potong stok, bagikan pekerjaan.
 * Order tidak pernah dibatalkan karena langkah ini gagal; pesan dikembalikan agar bisa diulang.
 */
export async function afterCreate(orderId: string, workers: string[]) {
  const failed: string[] = [];
  try {
    await backoffice().applyOrderStock(orderId);
  } catch {
    failed.push("stok");
  }
  for (const [index, employeeId] of workers.entries()) {
    if (!employeeId) continue;
    try {
      await backoffice().assignWork(orderId, index, employeeId);
    } catch {
      if (!failed.includes("petugas")) failed.push("petugas");
    }
  }
  return failed;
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
