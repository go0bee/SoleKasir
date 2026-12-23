import type { Timestamp } from "firebase/firestore";
import type { PosOrder } from "./commerce";
import type { Settings } from "./types";
/** Rules menerima paling lama 90 hari; satu jam disisakan untuk jam perangkat yang meleset. */
export const TRACK_VALID_MS = 90 * 86400000 - 3600000;
export type TrackStage = "processing" | "done" | "collected" | "cancelled";
/** Isi yang boleh dilihat siapa pun yang memegang tautan. Tanpa data pelanggan dan tanpa uang. */
export interface TrackView {
  number: string;
  storeName: string;
  storePhone: string;
  outletName: string;
  stage: TrackStage;
  dueAt: Timestamp;
}
export interface OrderTrack extends TrackView {
  token: string;
  enabled: boolean;
  updatedAt: Timestamp;
  expiresAt: Timestamp;
}
export function trackView(
  order: Pick<
    PosOrder,
    "number" | "outletName" | "status" | "collected" | "cancelled" | "dueAt"
  >,
  settings: Pick<Settings, "name" | "phone">,
): TrackView {
  return {
    number: order.number,
    storeName: settings.name,
    storePhone: settings.phone,
    outletName: order.outletName,
    stage: order.cancelled
      ? "cancelled"
      : order.collected
        ? "collected"
        : order.status,
    dueAt: order.dueAt,
  };
}
export const sameTrack = (a: TrackView, b: TrackView) =>
  a.number === b.number &&
  a.storeName === b.storeName &&
  a.storePhone === b.storePhone &&
  a.outletName === b.outletName &&
  a.stage === b.stage &&
  a.dueAt.toMillis() === b.dueAt.toMillis();
export const trackActive = (track: OrderTrack | null | undefined) =>
  !!track?.enabled && track.expiresAt.toMillis() > Date.now();
