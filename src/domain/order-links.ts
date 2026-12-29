import type { Timestamp } from "../lib/time";
import type { PosOrder } from "./commerce";

/** Link yang dibuka pelanggan tanpa akun. */
export interface OrderLink {
  kind: "receipt" | "tracking";
  token: string;
  expiresAt: Timestamp;
}
export const linkActive = (link: OrderLink | undefined, now = Date.now()) =>
  !!link && link.expiresAt.toMillis() > now;
const paths = { receipt: "/invoice/", tracking: "/lacak/" };
export const linkUrl = (link: Pick<OrderLink, "kind" | "token">) =>
  new URL(paths[link.kind] + link.token, window.location.origin).href;

/** Yang boleh dilihat pemegang link status. */
export interface OrderTrack {
  storeName: string;
  storePhone: string;
  number: string;
  outletName: string;
  stage: "processing" | "done" | "collected" | "cancelled";
  dueAt: PosOrder["dueAt"];
}
