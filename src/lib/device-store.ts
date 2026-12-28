/** Pilihan yang belum punya tempat di API: disimpan per toko di perangkat ini. */
export function readDevice<T extends object>(key: string, fallback: T): T {
  try {
    const saved = JSON.parse(localStorage.getItem(`solekasir:${key}`) || "{}");
    return { ...fallback, ...saved };
  } catch {
    return { ...fallback };
  }
}
export function writeDevice(key: string, value: object) {
  try {
    localStorage.setItem(`solekasir:${key}`, JSON.stringify(value));
  } catch {
    throw new Error(
      "Browser ini menolak penyimpanan. Izinkan penyimpanan situs, lalu coba lagi.",
    );
  }
}
