import { isToken } from "./token";
/**
 * Undangan yang sedang dibuka di tab ini. Tokennya dikirim di belakang tanda #
 * supaya tidak masuk catatan server mana pun, lalu dipindah ke sini supaya tidak
 * ikut ke riwayat atau skrip masuk pihak ketiga.
 */
const key = "solekasir:undangan";
let memory = "";

export const inviteUrl = (token: string) =>
  new URL(`/join#${token}`, window.location.origin).href;
export const tokenOfHash = (hash: string) => {
  const token = hash.replace(/^#/, "");
  return isToken(token) ? token : "";
};
export function saveInvite(token: string) {
  memory = token;
  try {
    sessionStorage.setItem(key, token);
  } catch {
    // Penyimpanan diblokir: undangan bertahan sampai halaman dimuat ulang.
  }
}
/** Setelah bergabung, undangan bertahan walau tab ditutup sampai aksesnya dibuka. */
export function keepInvite() {
  try {
    localStorage.setItem(key, readInvite());
  } catch {
    // Penyimpanan diblokir: kasir membuka tautan undangannya lagi.
  }
}
export function readInvite(): string {
  if (memory) return memory;
  try {
    const saved = sessionStorage.getItem(key) || localStorage.getItem(key);
    return (memory = isToken(saved) ? saved : "");
  } catch {
    return "";
  }
}
export function clearInvite() {
  memory = "";
  try {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  } catch {
    // Tidak ada yang tersimpan.
  }
}
