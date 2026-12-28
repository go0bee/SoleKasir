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
