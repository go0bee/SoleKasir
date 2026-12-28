import { auth } from "../lib/firebase";
import { createApi } from "../lib/api";
import { resolveApiUrl } from "../lib/api-config";

let storeId = "",
  storeClosed = () => {};
export function setStoreId(value: string) {
  storeId = value;
}
/** Dipanggil saat server menyatakan langganan toko sudah tidak aktif. */
export function onStoreClosed(handler: () => void) {
  storeClosed = handler;
}
export const api = createApi({
  baseUrl: resolveApiUrl(import.meta.env),
  storeId: () => storeId,
  onStoreClosed: () => storeClosed(),
  async token(fresh) {
    const user = auth.currentUser;
    if (!user) throw new Error("Masuk terlebih dahulu.");
    return user.getIdToken(fresh);
  },
});
