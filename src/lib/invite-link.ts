import { isToken } from "./token";
/**
 * Undangan yang sedang dibuka di tab ini. Tokennya dipindah dari alamat ke sini
 * supaya tidak ikut ke riwayat, perujuk, atau skrip masuk pihak ketiga.
 */
export interface InviteLink {
  store: string;
  token: string;
}
const key = "solekasir:undangan";
let memory: InviteLink | null = null;

export function parseInvite(store: unknown, token: unknown): InviteLink | null {
  return typeof store === "string" &&
    /^[A-Za-z0-9_-]{1,180}$/.test(store) &&
    isToken(token)
    ? { store, token }
    : null;
}
export function saveInvite(value: InviteLink) {
  memory = value;
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Penyimpanan diblokir: undangan bertahan sampai halaman dimuat ulang.
  }
}
export function readInvite(): InviteLink | null {
  if (memory) return memory;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || "null");
    return (memory = parseInvite(saved?.store, saved?.token));
  } catch {
    return null;
  }
}
export function clearInvite() {
  memory = null;
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Tidak ada yang tersimpan.
  }
}
/**
 * Tujuan setelah masuk. Selalu salah satu alamat tetap di aplikasi ini,
 * tidak pernah diambil dari alamat atau isian orang lain.
 */
export function homePath(session: {
  member: unknown;
  accessState: string;
  platformAdmin: boolean;
}) {
  if (session.member && session.accessState === "active") return "/app";
  if (session.platformAdmin) return "/admin/subscriptions";
  return readInvite() ? "/join" : "/pending";
}
