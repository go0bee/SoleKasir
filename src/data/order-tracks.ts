import {
  doc,
  getDocFromServer,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import type { Firestore, Transaction } from "firebase/firestore";
import type { PosOrder } from "../domain/commerce";
import type { Settings } from "../domain/types";
import type { OrderTrack } from "../domain/order-tracks";
import {
  sameTrack,
  trackActive,
  trackView,
  TRACK_VALID_MS,
} from "../domain/order-tracks";
import { isToken, randomToken } from "../lib/token";
import { auth, db, storeId } from "../lib/firebase";
import { useSession } from "../stores/session";

interface TrackContext {
  db: Firestore;
  storeId: string;
  uid: string;
}
const trackRef = (database: Firestore, token: string) =>
  doc(database, `orderTracks/${token}`);

/**
 * Baca tautan status sebelum order ditulis, lalu kembalikan penulisnya.
 * Tautan yang tidak ada, dicabut, atau habis masa tidak disentuh.
 */
export async function trackWriter(
  ctx: TrackContext,
  tx: Transaction,
  orderId: string,
): Promise<(next: PosOrder) => void> {
  const ref = (path: string) => doc(ctx.db, `stores/${ctx.storeId}/${path}`),
    link = await tx.get(ref(`posTrackLinks/${orderId}`));
  if (!link.exists()) return () => {};
  const target = trackRef(ctx.db, link.data().token),
    snap = await tx.get(target),
    current = { ...snap.data(), token: snap.id } as OrderTrack;
  if (!snap.exists() || !trackActive(current)) return () => {};
  const settings = await tx.get(ref("settings/general"));
  if (!settings.exists()) return () => {};
  return (next) => {
    const view = trackView(next, settings.data() as Settings);
    if (!sameTrack(current, view))
      tx.update(target, { ...view, updatedAt: serverTimestamp() });
  };
}

export function createTrackOperations(ctx: TrackContext) {
  const ref = (path: string) => doc(ctx.db, `stores/${ctx.storeId}/${path}`);
  async function getTrack(orderId: string): Promise<OrderTrack | null> {
    const link = await getDocFromServer(ref(`posTrackLinks/${orderId}`));
    if (!link.exists()) return null;
    const snap = await getDocFromServer(trackRef(ctx.db, link.data().token));
    return snap.exists()
      ? ({ ...snap.data(), token: snap.id } as OrderTrack)
      : null;
  }
  /** Perbaiki isi yang tertinggal, misalnya karena diubah dari aplikasi versi lama. */
  async function syncTrack(orderId: string) {
    const track = await getTrack(orderId);
    if (!trackActive(track)) return track;
    const [order, settings] = await Promise.all([
      getDocFromServer(ref(`posOrders/${orderId}`)),
      getDocFromServer(ref("settings/general")),
    ]);
    if (
      !order.exists() ||
      !settings.exists() ||
      sameTrack(
        track!,
        trackView(order.data() as PosOrder, settings.data() as Settings),
      )
    )
      return track;
    await runTransaction(ctx.db, async (tx) => {
      const write = await trackWriter(ctx, tx, orderId),
        latest = await tx.get(ref(`posOrders/${orderId}`));
      write(latest.data() as PosOrder);
    });
    return getTrack(orderId);
  }
  /** Tautan yang masih berlaku dipakai lagi, kecuali diminta menggantinya. */
  async function publishTrack(orderId: string, replace = false) {
    try {
      await writeTrack(orderId, replace);
    } catch (error) {
      // Bila order atau tautannya berubah bersamaan, server menjawab "ditolak",
      // bukan "ulangi". Baca keadaan terbaru lalu coba sekali lagi.
      if ((error as { code?: string }).code !== "permission-denied") throw error;
      await writeTrack(orderId, replace);
    }
    return (await getTrack(orderId))!;
  }
  async function writeTrack(orderId: string, replace: boolean) {
    const fresh = randomToken();
    await runTransaction(ctx.db, async (tx) => {
      const [link, order, settings] = await Promise.all([
        tx.get(ref(`posTrackLinks/${orderId}`)),
        tx.get(ref(`posOrders/${orderId}`)),
        tx.get(ref("settings/general")),
      ]);
      if (!order.exists() || !settings.exists())
        throw new Error("Order atau pengaturan toko tidak ditemukan.");
      const old = link.exists()
          ? await tx.get(trackRef(ctx.db, link.data().token))
          : null,
        current = old?.exists()
          ? ({ ...old.data(), token: old.id } as OrderTrack)
          : null,
        view = trackView(order.data() as PosOrder, settings.data() as Settings);
      if (current && trackActive(current) && !replace) {
        if (!sameTrack(current, view))
          tx.update(trackRef(ctx.db, current.token), {
            ...view,
            updatedAt: serverTimestamp(),
          });
        return;
      }
      if (current?.enabled)
        tx.update(trackRef(ctx.db, current.token), {
          enabled: false,
          updatedAt: serverTimestamp(),
        });
      tx.set(trackRef(ctx.db, fresh), {
        ...view,
        storeId: ctx.storeId,
        orderId,
        enabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + TRACK_VALID_MS),
      });
      tx.set(ref(`posTrackLinks/${orderId}`), {
        token: fresh,
        updatedAt: serverTimestamp(),
        updatedBy: ctx.uid,
      });
    });
  }
  async function revokeTrack(orderId: string) {
    await runTransaction(ctx.db, async (tx) => {
      const link = await tx.get(ref(`posTrackLinks/${orderId}`));
      if (!link.exists()) return;
      const target = trackRef(ctx.db, link.data().token),
        old = await tx.get(target);
      if (old.data()?.enabled)
        tx.update(target, { enabled: false, updatedAt: serverTimestamp() });
    });
    return getTrack(orderId);
  }
  return { getTrack, syncTrack, publishTrack, revokeTrack };
}

/** null berarti tidak ada, dicabut, atau habis masa; ketiganya sengaja tidak dibedakan. */
export async function readTrack(database: Firestore, token: string) {
  if (!isToken(token)) return null;
  try {
    const snap = await getDocFromServer(trackRef(database, token));
    if (!snap.exists()) return null;
    const track = { ...snap.data(), token } as OrderTrack;
    return trackActive(track) ? track : null;
  } catch (error) {
    if ((error as { code?: string }).code === "permission-denied") return null;
    throw error;
  }
}

export function orderTracks() {
  const session = useSession();
  if (!session.online) throw new Error("Sambungkan internet terlebih dahulu.");
  if (!auth.currentUser || !session.accessValid)
    throw new Error("Akses toko belum aktif.");
  return createTrackOperations({ db, storeId, uid: auth.currentUser.uid });
}
export const getPublicTrack = (token: string) => readTrack(db, token);
