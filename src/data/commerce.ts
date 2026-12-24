import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  runTransaction,
  serverTimestamp,
  Timestamp,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  getAggregateFromServer,
  count,
  sum,
  documentId,
} from "firebase/firestore";
import type {
  Firestore,
  Transaction,
  DocumentData,
  QueryConstraint,
  QueryDocumentSnapshot,
} from "firebase/firestore";
import type { Context } from "./transactions";
import type {
  CatalogEntry,
  Location,
  Promotion,
  PosOrder,
  PosOrderEdit,
  PosOrderInput,
  PosOrderFilters,
  PosPayment,
  PosPaymentInput,
  ExpenseCategory,
  PosExpense,
  PosMethod,
  Shift,
} from "../domain/commerce";
import {
  calculatePosTotals,
  posMoney,
  promotionApplies,
  validatePromotion,
  buildPosReport,
  expenseCategories,
  paymentMethods,
} from "../domain/commerce";
import type {
  PointBalance,
  PointMove,
  PointSettings,
} from "../domain/backoffice";
import { pointsRevoked } from "../domain/backoffice";
import { dayRange, dateKey } from "../domain/business";
import { db, storeId } from "../lib/firebase";
import { useSession } from "../stores/session";
import { trackWriter } from "./order-tracks";
import { orderNumber, orderSearch } from "../lib/order-number";
/** Penanda dari transaksi: operasi ini sudah pernah tersimpan. */
const repeated = Symbol("repeated");
/** Sama isinya, tanpa bergantung urutan kunci dari server. */
const alike = (a: unknown, b: unknown) => {
  const flat = (value: unknown) =>
    JSON.stringify(value, (_, part) =>
      part && typeof part === "object" && !Array.isArray(part)
        ? Object.fromEntries(
            Object.entries(part).sort(([x], [y]) => (x < y ? -1 : 1)),
          )
        : part,
    );
  return flat(a) === flat(b);
};
export function createCommerceOperations(ctx: Context) {
  const ref = (p: string) => doc(ctx.db, `stores/${ctx.storeId}/${p}`),
    col = (p: string) => collection(ctx.db, `stores/${ctx.storeId}/${p}`);
  const guard = (owner = false) => {
    if (!ctx.uid) throw new Error("Sesi Anda berakhir. Masuk lagi untuk melanjutkan.");
    if (typeof navigator !== "undefined" && navigator.onLine === false)
      throw new Error("Anda offline. Sambungkan internet sebelum menyimpan.");
    if (owner && ctx.role !== "owner")
      throw new Error("Bagian ini hanya untuk pemilik toko.");
  };
  const identifier = (id: string) => {
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id))
      throw new Error("ID operasi tidak valid.");
    return id;
  };
  async function read<T>(tx: Transaction, path: string): Promise<T> {
    const s = await tx.get(ref(path));
    if (!s.exists()) throw new Error("Data tidak ditemukan.");
    return { id: s.id, ...s.data() } as T;
  }
  /**
   * Bila perangkat lain menyimpan lebih dulu, rules menolak sebagai izin ditolak.
   * Diulang sebentar supaya datanya dibaca lagi dan alasan sebenarnya yang tampil.
   */
  async function settled<T>(fn: () => Promise<T>): Promise<T> {
    for (let turn = 0; ; turn++)
      try {
        return await fn();
      } catch (e) {
        if (turn > 1 || (e as { code?: string }).code !== "permission-denied")
          throw e;
        await new Promise((next) =>
          setTimeout(next, 100 + Math.random() * 200),
        );
      }
  }
  /**
   * Jawaban server bisa hilang padahal datanya tersimpan. Pengulangan dengan isi
   * yang sama dianggap berhasil; isi yang sudah diubah ditolak dengan `message`.
   */
  async function witness<T>(
    path: string,
    actor: string,
    fn: () => Promise<T | typeof repeated>,
    value: T,
    same: (saved: DocumentData) => boolean | Promise<boolean>,
    message: string,
  ): Promise<T> {
    let saved: DocumentData | undefined;
    try {
      const result = await settled(fn);
      if (result !== repeated) return result;
      saved = (await getDocFromServer(ref(path))).data();
    } catch (e) {
      try {
        saved = (await getDocFromServer(ref(path))).data();
      } catch {
        /* preserve original error */
      }
      if (saved?.[actor] !== ctx.uid) throw e;
    }
    if (!saved || !(await same(saved))) throw new Error(message);
    return value;
  }
  const list = async <T>(name: string) => {
    guard();
    return (await getDocsFromServer(col(name))).docs.map(
      (d) => ({ id: d.id, ...d.data() }) as T,
    );
  };
  const listCatalog = () => list<CatalogEntry>("posCatalog"),
    listLocations = () => list<Location>("posLocations"),
    listPromotions = () => list<Promotion>("posPromotions");
  async function saveCatalog(
    data: Omit<CatalogEntry, "id">,
    id: string = crypto.randomUUID(),
  ) {
    guard(true);
    identifier(id);
    posMoney(data.price);
    posMoney(data.cost);
    if (
      !data.name.trim() ||
      data.name.length > 160 ||
      data.description.length > 1000 ||
      data.category.length > 100 ||
      !["service", "bundle", "product"].includes(data.kind) ||
      data.serviceIds.length > 10 ||
      (data.kind !== "bundle" && data.serviceIds.length)
    )
      throw new Error("Periksa lagi isian katalog. Nama wajib diisi.");
    await runTransaction(ctx.db, async (tx) => {
      if (data.kind === "bundle") {
        if (!data.serviceIds.length) throw new Error("Pilih isi bundling.");
        for (const sid of data.serviceIds) {
          const service = await read<CatalogEntry>(
            tx,
            `posCatalog/${identifier(sid)}`,
          );
          if (service.kind !== "service" || !service.active)
            throw new Error("Isi bundling harus layanan aktif.");
        }
      }
      tx.set(ref(`posCatalog/${id}`), { ...data, name: data.name.trim() });
    });
    return id;
  }
  async function saveLocation(
    data: Omit<Location, "id">,
    id: string = crypto.randomUUID(),
  ) {
    guard(true);
    identifier(id);
    if (
      !data.name.trim() ||
      data.name.length > 160 ||
      data.address.length > 1000 ||
      data.phone.length > 80 ||
      !["outlet", "drop_point"].includes(data.kind)
    )
      throw new Error("Periksa lagi isian lokasi. Nama wajib diisi.");
    await runTransaction(ctx.db, async (tx) => {
      const previous = await tx.get(ref(`posLocations/${id}`));
      const lock = await tx.get(ref(`posActiveShifts/${id}`));
      if (
        previous.exists() &&
        lock.exists() &&
        (!data.active || data.kind !== "outlet")
      )
        throw new Error("Tutup shift sebelum menonaktifkan outlet.");
      tx.set(ref(`posLocations/${id}`), { ...data, name: data.name.trim() });
    });
    return id;
  }
  async function savePromotion(
    data: Omit<Promotion, "id">,
    id: string = crypto.randomUUID(),
  ) {
    guard(true);
    identifier(id);
    validatePromotion(data);
    await runTransaction(ctx.db, async (tx) =>
      tx.set(ref(`posPromotions/${id}`), data),
    );
    return id;
  }
  async function cashShift(
    tx: Transaction,
    outletId: string,
    method: PosMethod,
  ): Promise<Shift | null> {
    if (method !== "tunai") return null;
    const lock = await tx.get(ref(`posActiveShifts/${outletId}`));
    if (!lock.exists())
      throw new Error(
        "Buka shift kasir outlet ini sebelum mencatat transaksi tunai.",
      );
    const shift = await read<Shift>(tx, `posShifts/${lock.data().shiftId}`);
    if (shift.status !== "open" || shift.outletId !== outletId)
      throw new Error("Shift kasir tidak aktif.");
    return shift;
  }
  function shiftDelta(
    tx: Transaction,
    s: Shift | null,
    amount: number,
    outgoing: boolean,
    operationId: string,
    kind: "payment" | "expense",
  ) {
    if (!s) return;
    tx.update(ref(`posShifts/${s.id}`), {
      cashIn: s.cashIn + (outgoing ? 0 : amount),
      cashOut: s.cashOut + (outgoing ? amount : 0),
      expectedCash:
        s.openingCash + s.cashIn - s.cashOut + (outgoing ? -amount : amount),
      lastOperationId: operationId,
      lastOperationKind: kind,
    });
  }
  function event(
    tx: Transaction,
    orderId: string,
    id: string,
    kind: string,
    version: number,
    reason = "",
    paymentId = "",
  ) {
    tx.set(ref(`posOrders/${orderId}/events/${id}`), {
      kind,
      reason,
      paymentId,
      actor: ctx.uid,
      createdAt: serverTimestamp(),
      beforeVersion: version,
      afterVersion: version + 1,
    });
  }
  function paymentData(
    orderId: string,
    input: PosPaymentInput,
    outletId: string,
    version: number,
    shift: Shift | null,
  ) {
    posMoney(input.amount);
    posMoney(input.tendered);
    if (
      input.amount <= 0 ||
      !paymentMethods.some((m) => m.value === input.method) ||
      !["payment", "refund", "void"].includes(input.kind) ||
      input.reason.length > 1000 ||
      input.refId.length > 80 ||
      (input.kind !== "payment" && !input.reason.trim())
    )
      throw new Error("Periksa lagi nominal, cara bayar, dan alasannya.");
    const tendered =
      input.kind === "payment" && input.method === "tunai"
        ? input.tendered
        : input.amount;
    if (tendered < input.amount)
      throw new Error("Uang diterima kurang dari nominal pembayaran.");
    return {
      orderId,
      ...input,
      tendered,
      change: input.kind === "payment" ? tendered - input.amount : 0,
      outletId,
      shiftId: shift?.id || "",
      orderVersion: version,
      createdAt: serverTimestamp(),
      createdBy: ctx.uid,
    };
  }
  async function createPosOrder(input: PosOrderInput, operationId: string) {
    guard();
    identifier(operationId);
    return witness(
      `posOrders/${operationId}`,
      "createdBy",
      () =>
        runTransaction(ctx.db, async (tx) => {
          const existing = await tx.get(ref(`posOrders/${operationId}`));
          if (existing.exists()) {
            if (existing.data().createdBy !== ctx.uid)
              throw new Error("ID order sudah digunakan.");
            return repeated;
          }
          const customer = await read<DocumentData>(
              tx,
              `customers/${identifier(input.customer.id)}`,
            ),
            outlet = await read<Location>(
              tx,
              `posLocations/${identifier(input.outletId)}`,
            );
          if (!outlet.active || outlet.kind !== "outlet")
            throw new Error("Pilih outlet aktif.");
          if (
            !["outlet", "pickup_delivery", "drop_point"].includes(input.channel)
          )
            throw new Error("Pilih cara barang diterima.");
          let dropPointName = "";
          if (input.channel === "drop_point") {
            const drop = await read<Location>(
              tx,
              `posLocations/${identifier(input.dropPointId)}`,
            );
            if (!drop.active || drop.kind !== "drop_point")
              throw new Error("Pilih drop point aktif.");
            dropPointName = drop.name;
          }
          if (
            input.channel === "pickup_delivery" &&
            !input.deliveryAddress.trim()
          )
            throw new Error("Alamat antar-jemput wajib diisi.");
          if (
            input.deliveryAddress.length > 1000 ||
            input.notes.length > 1000 ||
            !input.dueAt ||
            input.dueAt.toMillis() < Date.now() - 60000
          )
            throw new Error(
              "Alamat, catatan, atau estimasi selesai tidak valid.",
            );
          const totals = calculatePosTotals(
            input.lines,
            input.discountInput,
            input.deliveryFee,
          );
          if (input.discountInput.promotionId) {
            const p = await read<Promotion>(
              tx,
              `posPromotions/${identifier(input.discountInput.promotionId)}`,
            );
            if (
              !promotionApplies(p, totals.subtotal, dateKey()) ||
              p.kind !== input.discountInput.kind ||
              p.value !== input.discountInput.value ||
              p.name !== input.discountInput.label
            )
              throw new Error("Promo tidak berlaku untuk order ini.");
          }
          posMoney(input.initialPayment);
          if (input.initialPayment > totals.total)
            throw new Error("Pembayaran melebihi total order.");
          const shift = input.initialPayment
            ? await cashShift(tx, input.outletId, input.method)
            : null;
          const points = input.points || 0;
          let balance: DocumentData | undefined;
          if (points) {
            const rate = await read<PointSettings>(tx, "posSettings/points");
            balance = (
              await tx.get(ref(`posPoints/${input.customer.id}`))
            ).data();
            if (
              !rate.active ||
              !balance ||
              !Number.isInteger(points) ||
              points < 1 ||
              points > balance.balance ||
              input.discountInput.kind !== "fixed" ||
              input.discountInput.promotionId ||
              input.discountInput.value !== points * rate.value
            )
              throw new Error("Poin pelanggan tidak cukup atau sudah berubah.");
          }
          const prefix = (await tx.get(ref("settings/general"))).data()?.prefix;
          const timestamp = serverTimestamp();
          if (balance) {
            const moveId = `${operationId}-tukar`;
            tx.set(ref(`posPointMoves/${moveId}`), {
              customerId: input.customer.id,
              orderId: operationId,
              kind: "redeem",
              points,
              createdAt: timestamp,
              createdBy: ctx.uid,
            });
            tx.set(ref(`posPoints/${input.customer.id}`), {
              customerName: customer.name,
              balance: balance.balance - points,
              earned: balance.earned,
              redeemed: balance.redeemed + points,
              lastMoveId: moveId,
              updatedAt: timestamp,
            });
          }
          tx.set(ref(`posOrders/${operationId}`), {
            number: orderNumber(prefix, operationId),
            customerId: input.customer.id,
            customerName: customer.name,
            customerPhone: customer.phone,
            customerAddress: customer.address || "",
            customerLabels: customer.labels || [],
            lines: input.lines,
            outletId: input.outletId,
            outletName: outlet.name,
            channel: input.channel,
            dropPointId:
              input.channel === "drop_point" ? input.dropPointId : "",
            dropPointName,
            deliveryAddress: input.deliveryAddress,
            deliveryFee: input.deliveryFee,
            dueAt: input.dueAt,
            status: "processing",
            collected: false,
            cancelled: false,
            ...totals,
            discountInput: input.discountInput,
            paid: input.initialPayment,
            balance: totals.total - input.initialPayment,
            notes: input.notes,
            createdAt: timestamp,
            updatedAt: timestamp,
            createdBy: ctx.uid,
            version: 1,
            lastEventId: operationId,
          });
          for (
            let group = 0;
            group < Math.ceil(input.lines.length / 3);
            group++
          ) {
            const lines = input.lines.slice(group * 3, group * 3 + 3);
            tx.set(ref(`posOrders/${operationId}/lineGroups/${group}`), {
              lines,
              subtotal: lines.reduce(
                (sum, l) => sum + l.quantity * l.unitPrice,
                0,
              ),
              costTotal: lines.reduce(
                (sum, l) => sum + l.quantity * l.unitCost,
                0,
              ),
            });
          }
          event(
            tx,
            operationId,
            operationId,
            "create",
            0,
            "",
            input.initialPayment ? operationId : "",
          );
          // Tersimpan bersama order, jadi tidak hilang walau halaman langsung ditutup.
          if (input.workers)
            tx.set(ref(`posFollowUps/${operationId}`), {
              stock: true,
              workers: input.workers,
              createdAt: timestamp,
              createdBy: ctx.uid,
            });
          if (input.initialPayment) {
            const p = paymentData(
              operationId,
              {
                kind: "payment",
                amount: input.initialPayment,
                method: input.method,
                tendered: input.tendered,
                reason: "",
                refId: "",
              },
              input.outletId,
              1,
              shift,
            );
            tx.set(ref(`posPayments/${operationId}`), p);
            tx.set(ref(`posOrders/${operationId}/payments/${operationId}`), p);
            shiftDelta(
              tx,
              shift,
              input.initialPayment,
              false,
              operationId,
              "payment",
            );
          }
          return operationId;
        }),
      operationId,
      async (saved) => {
        const paid = (
          await getDocFromServer(
            ref(`posOrders/${operationId}/payments/${operationId}`),
          )
        ).data();
        return (
          saved.customerId === input.customer.id &&
          saved.outletId === input.outletId &&
          saved.channel === input.channel &&
          saved.deliveryFee === input.deliveryFee &&
          alike(saved.lines, input.lines) &&
          alike(saved.discountInput, input.discountInput) &&
          (paid?.amount || 0) === input.initialPayment &&
          (!paid ||
            (paid.method === input.method &&
              (paid.method !== "tunai" || paid.tendered === input.tendered))) &&
          // Sesudah versi pertama, isian ini bisa diubah dari detail order.
          (saved.version > 1 ||
            (saved.notes === input.notes &&
              saved.deliveryAddress === input.deliveryAddress &&
              saved.dueAt.toMillis() === input.dueAt.toMillis()))
        );
      },
      "Order ini sudah tersimpan sebelum isinya diubah, jadi perubahan terakhir belum masuk. Buka order yang tersimpan, lalu kosongkan keranjang ini.",
    );
  }
  async function getPosOrder(id: string) {
    guard();
    const snap = await getDocFromServer(ref(`posOrders/${identifier(id)}`));
    if (!snap.exists()) throw new Error("Order tidak ditemukan.");
    return { id: snap.id, ...snap.data() } as PosOrder;
  }
  async function findPosOrder(id: string) {
    guard();
    const snap = await getDocFromServer(ref(`posOrders/${identifier(id)}`));
    return snap.exists()
      ? ({ id: snap.id, ...snap.data() } as PosOrder)
      : null;
  }
  async function listPosOrders(
    filters: PosOrderFilters = {},
    cursor?: unknown,
  ) {
    guard();
    const clauses: QueryConstraint[] = [];
    const equality = new Map<string, unknown>();
    if (filters.customerId) equality.set("customerId", filters.customerId);
    if (filters.outletId) equality.set("outletId", filters.outletId);
    if (filters.status === "cancelled") equality.set("cancelled", true);
    else if (filters.status === "collected") {
      equality.set("collected", true);
      equality.set("cancelled", false);
    } else if (filters.status) {
      equality.set("status", filters.status);
      equality.set("cancelled", false);
      equality.set("collected", false);
    }
    if (filters.unpaid || filters.overdue) equality.set("cancelled", false);
    if (filters.overdue) {
      equality.set("status", "processing");
      equality.set("collected", false);
      clauses.push(where("dueAt", "<", Timestamp.now()));
    }
    if (filters.unpaid) {
      // Order yang sudah diambil lalu direfund bukan tagihan lagi.
      if (filters.status !== "collected") equality.set("collected", false);
      clauses.push(where("balance", ">", 0));
    }
    for (const [key, value] of equality) clauses.push(where(key, "==", value));
    if (filters.from)
      clauses.push(where("createdAt", ">=", dayRange(filters.from).start));
    if (filters.to)
      clauses.push(where("createdAt", "<", dayRange(filters.to).end));
    clauses.push(orderBy("createdAt", "desc"));
    if (cursor) clauses.push(startAfter(cursor as QueryDocumentSnapshot));
    const snap = await getDocsFromServer(
      query(col("posOrders"), ...clauses, limit(26)),
    );
    return {
      rows: snap.docs
        .slice(0, 25)
        .map((d) => ({ id: d.id, ...d.data() }) as PosOrder),
      cursor: snap.docs[24] ?? null,
      hasMore: snap.size > 25,
    };
  }
  /** Nomor order dari awal, kode pendeknya, atau semua order milik pelanggan yang cocok. */
  async function searchPosOrders(text: string, customerIds: string[]) {
    guard();
    const { number, code } = orderSearch(text);
    const queries = [
      ...(number
        ? [
            query(
              col("posOrders"),
              where("number", ">=", number),
              where("number", "<=", number + "\uf8ff"),
              limit(25),
            ),
          ]
        : []),
      ...(code
        ? [
            query(
              col("posOrders"),
              where(documentId(), ">=", code),
              where(documentId(), "<=", code + "\uf8ff"),
              limit(25),
            ),
          ]
        : []),
      ...customerIds
        .slice(0, 10)
        .map((id) =>
          query(
            col("posOrders"),
            where("customerId", "==", id),
            orderBy("createdAt", "desc"),
            limit(25),
          ),
        ),
    ];
    const pages = await Promise.all(queries.map((q) => getDocsFromServer(q)));
    const found = new Map(
      pages
        .flatMap((page) => page.docs)
        .map((d) => [d.id, { id: d.id, ...d.data() } as PosOrder]),
    );
    return [...found.values()]
      .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
  }
  /** Order terbuka yang masuk lebih dari sekian hari lalu, terlama dulu. */
  async function listWaitingOrders(days: number, outletId?: string) {
    guard();
    const constraints: QueryConstraint[] = [
      where("cancelled", "==", false),
      where("collected", "==", false),
      where("createdAt", "<", Timestamp.fromMillis(Date.now() - days * 86400000)),
      orderBy("createdAt", "desc"),
      limit(100),
    ];
    if (outletId) constraints.unshift(where("outletId", "==", outletId));
    const snap = await getDocsFromServer(query(col("posOrders"), ...constraints));
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as PosOrder)
      .reverse();
  }
  /** Hasilnya poin yang ditarik oleh refund dan yang kurang karena sudah dipakai. */
  async function recordPosPayment(
    orderId: string,
    input: PosPaymentInput,
    operationId: string,
  ): Promise<{ revoked: number; short: number } | undefined> {
    guard(input.kind !== "payment");
    identifier(operationId);
    identifier(orderId);
    return witness(
      `posOrders/${orderId}/payments/${operationId}`,
      "createdBy",
      () =>
        runTransaction(ctx.db, async (tx) => {
          const exists = await tx.get(
            ref(`posOrders/${orderId}/payments/${operationId}`),
          );
          if (exists.exists()) {
            if (
              exists.data().createdBy !== ctx.uid ||
              exists.data().orderId !== orderId
            )
              throw new Error("ID pembayaran sudah digunakan.");
            return repeated;
          }
          const o = await read<PosOrder>(tx, `posOrders/${orderId}`);
          if (input.kind === "payment" && (o.cancelled || o.collected))
            throw new Error("Order sudah ditutup.");
          const delta = input.kind === "payment" ? input.amount : -input.amount;
          if (o.paid + delta < 0 || o.paid + delta > o.total)
            throw new Error(
              "Pembayaran atau pengembalian melebihi saldo order.",
            );
          if (
            (input.kind === "payment" && input.refId) ||
            (input.kind === "refund" && input.refId)
          )
            throw new Error("Pembayaran asal hanya dipilih saat mengoreksi pembayaran.");
          if (input.kind === "void") {
            if (o.collected)
              throw new Error("Barang sudah diambil. Catat sebagai pengembalian dana.");
            const original = await read<PosPayment>(
              tx,
              `posPayments/${identifier(input.refId)}`,
            );
            const marker = await tx.get(ref(`posVoids/${input.refId}`));
            if (
              original.kind !== "payment" ||
              original.orderId !== orderId ||
              original.amount !== input.amount ||
              original.method !== input.method ||
              marker.exists()
            )
              throw new Error("Pembayaran asal tidak dapat dikoreksi.");
          }
          let revoked = 0,
            short = 0,
            points: PointBalance | undefined;
          if (input.kind === "refund" && o.collected) {
            const [earned, balance] = [
              await tx.get(ref(`posPointMoves/${orderId}-dapat`)),
              await tx.get(ref(`posPoints/${o.customerId}`)),
            ];
            if (earned.exists() && balance.exists()) {
              points = balance.data() as PointBalance;
              const due = pointsRevoked(
                (earned.data() as PointMove).points,
                o.total,
                o.paid,
                o.paid + delta,
              );
              revoked = Math.min(due, points.balance);
              short = due - revoked;
            }
          }
          const shift = await cashShift(tx, o.outletId, input.method),
            p = paymentData(orderId, input, o.outletId, o.version + 1, shift);
          tx.set(ref(`posPayments/${operationId}`), p);
          tx.set(ref(`posOrders/${orderId}/payments/${operationId}`), p);
          tx.update(ref(`posOrders/${orderId}`), {
            paid: o.paid + delta,
            balance: o.balance - delta,
            version: o.version + 1,
            lastEventId: operationId,
            updatedAt: serverTimestamp(),
          });
          event(
            tx,
            orderId,
            operationId,
            input.kind,
            o.version,
            input.reason,
            operationId,
          );
          if (input.kind === "void")
            tx.set(ref(`posVoids/${input.refId}`), {
              orderId,
              reversalId: operationId,
              createdAt: serverTimestamp(),
            });
          shiftDelta(
            tx,
            shift,
            input.amount,
            input.kind !== "payment",
            operationId,
            "payment",
          );
          if (points && revoked) {
            const moveId = `${operationId}-tarik`;
            tx.set(ref(`posPointMoves/${moveId}`), {
              customerId: o.customerId,
              orderId,
              kind: "revoke",
              points: revoked,
              paymentId: operationId,
              createdAt: serverTimestamp(),
              createdBy: ctx.uid,
            });
            tx.update(ref(`posPoints/${o.customerId}`), {
              balance: points.balance - revoked,
              earned: points.earned - revoked,
              lastMoveId: moveId,
              updatedAt: serverTimestamp(),
            });
          }
          return { revoked, short };
        }),
      undefined,
      (saved) =>
        saved.kind === input.kind &&
        saved.amount === input.amount &&
        saved.method === input.method &&
        saved.refId === input.refId,
      "Pembayaran ini sudah tercatat sebelum isinya diubah, jadi perubahan terakhir belum masuk. Tutup jendela ini dan periksa riwayat pembayaran.",
    );
  }
  async function mutate(
    orderId: string,
    kind: string,
    reason: string,
    change: (o: PosOrder) => DocumentData,
  ) {
    guard(kind === "cancel");
    identifier(orderId);
    const id: string = crypto.randomUUID();
    await witness<void>(
      `posOrders/${orderId}/events/${id}`,
      "actor",
      () =>
        runTransaction(ctx.db, async (tx) => {
          const o = await read<PosOrder>(tx, `posOrders/${orderId}`);
          if (o.cancelled || o.collected)
            throw new Error("Order sudah ditutup.");
          const next = change(o),
            track = await trackWriter(ctx, tx, orderId);
          track({ ...o, ...next } as PosOrder);
          tx.update(ref(`posOrders/${orderId}`), {
            ...next,
            version: o.version + 1,
            lastEventId: id,
            updatedAt: serverTimestamp(),
          });
          event(tx, orderId, id, kind, o.version, reason);
        }),
      undefined,
      () => true,
      "",
    );
  }
  const setPosStatus = (
    id: string,
    status: "processing" | "done",
    reason = "",
  ) =>
    mutate(id, "status", reason, (o) => {
      if (!["processing", "done"].includes(status))
        throw new Error("Status tidak valid.");
      if (o.status === status)
        throw new Error("Status order ini sudah diubah dari perangkat lain.");
      if (
        o.status === "done" &&
        status === "processing" &&
        (ctx.role !== "owner" || !reason.trim())
      )
        throw new Error("Hanya pemilik yang bisa mengembalikan status, dan alasannya wajib diisi.");
      return { status };
    });
  const collectPosOrder = (id: string) =>
    mutate(id, "collect", "", (o) => {
      if (o.status !== "done" || o.balance !== 0)
        throw new Error("Order harus selesai dan lunas sebelum diambil.");
      return { collected: true };
    });
  /** `settled`: tolak bila masih ada uang di order, dibaca dalam transaksi yang sama. */
  const cancelPosOrder = (id: string, reason: string, settled = false) =>
    mutate(id, "cancel", reason, (o) => {
      if (settled && o.paid > 0)
        throw new Error(
          "Kembalikan atau koreksi pembayaran sebelum membatalkan order.",
        );
      if (!reason.trim()) throw new Error("Alasan pembatalan wajib diisi.");
      return { cancelled: true };
    });
  /** `version` adalah versi yang dilihat petugas; bila sudah berbeda, tidak ada yang ditimpa. */
  async function editPosOrder(
    orderId: string,
    input: PosOrderEdit,
    version: number,
    operationId: string,
  ) {
    guard();
    identifier(orderId);
    identifier(operationId);
    const eventPath = `posOrders/${orderId}/events/${operationId}`;
    return witness(
      eventPath,
      "actor",
      () =>
        runTransaction(ctx.db, async (tx) => {
          if ((await tx.get(ref(eventPath))).exists()) return repeated;
          const o = await read<PosOrder>(tx, `posOrders/${orderId}`);
          if (o.cancelled || o.collected)
            throw new Error("Order sudah ditutup.");
          if (o.version !== version)
            throw new Error(
              "Order ini baru saja berubah. Muat isi terbaru, lalu ubah lagi.",
            );
          const next: PosOrderEdit = {
            dueAt: input.dueAt,
            notes: input.notes.trim(),
            deliveryAddress:
              o.channel === "pickup_delivery"
                ? input.deliveryAddress.trim()
                : o.deliveryAddress,
          };
          if (o.channel === "pickup_delivery" && !next.deliveryAddress)
            throw new Error("Alamat antar jemput wajib diisi.");
          if (next.notes.length > 1000 || next.deliveryAddress.length > 1000)
            throw new Error("Catatan dan alamat maksimal 1000 karakter.");
          const moved = next.dueAt.toMillis() !== o.dueAt.toMillis();
          if (moved && next.dueAt.toMillis() < Date.now() - 60000)
            throw new Error("Pilih estimasi selesai yang belum lewat.");
          if (
            !moved &&
            next.notes === o.notes &&
            next.deliveryAddress === o.deliveryAddress
          )
            throw new Error("Belum ada yang diubah.");
          (await trackWriter(ctx, tx, orderId))({ ...o, ...next });
          tx.update(ref(`posOrders/${orderId}`), {
            ...next,
            version: o.version + 1,
            lastEventId: operationId,
            updatedAt: serverTimestamp(),
          });
          tx.set(ref(eventPath), {
            kind: "edit",
            reason: "",
            paymentId: "",
            actor: ctx.uid,
            createdAt: serverTimestamp(),
            beforeVersion: o.version,
            afterVersion: o.version + 1,
            before: {
              dueAt: o.dueAt,
              notes: o.notes,
              deliveryAddress: o.deliveryAddress,
            },
            after: next,
          });
        }),
      undefined,
      ({ after }) =>
        after.notes === input.notes.trim() &&
        after.dueAt.toMillis() === input.dueAt.toMillis() &&
        [input.deliveryAddress.trim(), ""].includes(after.deliveryAddress),
      "Perubahan ini sudah tersimpan sebelum isinya diubah lagi. Muat isi terbaru, lalu ubah lagi.",
    );
  }
  const listPosPayments = async (orderId: string) =>
    (await list<PosPayment>(`posOrders/${identifier(orderId)}/payments`)).sort(
      (a, b) => a.createdAt.toMillis() - b.createdAt.toMillis(),
    );
  const listPosEvents = async (orderId: string) =>
    list<DocumentData>(`posOrders/${identifier(orderId)}/events`);
  async function getOpenShift(outletId: string) {
    guard();
    identifier(outletId);
    const lock = await getDocFromServer(ref(`posActiveShifts/${outletId}`));
    if (!lock.exists()) return null;
    const s = await getDocFromServer(ref(`posShifts/${lock.data().shiftId}`));
    return s.exists() ? ({ id: s.id, ...s.data() } as Shift) : null;
  }
  async function listOpenPosShifts(outletId?: string) {
    guard();
    const constraints: QueryConstraint[] = [where("status", "==", "open")];
    if (outletId) constraints.push(where("outletId", "==", outletId));
    return (
      await getDocsFromServer(query(col("posShifts"), ...constraints))
    ).docs.map((d) => ({ id: d.id, ...d.data() }) as Shift);
  }
  async function listPosShifts(outletId?: string) {
    return (await list<Shift>("posShifts"))
      .filter((s) => !outletId || s.outletId === outletId)
      .sort((a, b) => b.openedAt.toMillis() - a.openedAt.toMillis());
  }
  async function openPosShift(
    input: {
      outletId: string;
      openingCash: number;
      notes: string;
    },
    operationId: string,
  ) {
    guard();
    identifier(operationId);
    identifier(input.outletId);
    posMoney(input.openingCash);
    if (input.notes.length > 1000)
      throw new Error("Catatan maksimal 1000 karakter.");
    return witness(
      `posShifts/${operationId}`,
      "openedBy",
      () =>
        runTransaction(ctx.db, async (tx) => {
          const existing = await tx.get(ref(`posShifts/${operationId}`));
          if (existing.exists()) {
            if (existing.data().openedBy !== ctx.uid)
              throw new Error("ID shift sudah digunakan.");
            return repeated;
          }
          const lock = await tx.get(ref(`posActiveShifts/${input.outletId}`));
          const location = await read<Location>(
            tx,
            `posLocations/${input.outletId}`,
          );
          if (lock.exists())
            throw new Error("Outlet ini sudah memiliki shift terbuka.");
          if (!location.active || location.kind !== "outlet")
            throw new Error("Pilih outlet aktif.");
          tx.set(ref(`posShifts/${operationId}`), {
            outletId: input.outletId,
            outletName: location.name,
            openedBy: ctx.uid,
            openedAt: serverTimestamp(),
            openingCash: input.openingCash,
            cashIn: 0,
            cashOut: 0,
            status: "open",
            closedAt: null,
            closedBy: "",
            countedCash: 0,
            expectedCash: input.openingCash,
            difference: 0,
            notes: input.notes,
            lastOperationId: "",
            lastOperationKind: "",
          });
          tx.set(ref(`posActiveShifts/${input.outletId}`), {
            shiftId: operationId,
          });
          return operationId;
        }),
      operationId,
      (saved) =>
        saved.outletId === input.outletId &&
        saved.openingCash === input.openingCash,
      "Shift ini sudah tersimpan sebelum isinya diubah. Tutup jendela ini dan periksa saldo awalnya.",
    );
  }
  async function closePosShift(id: string, countedCash: number, notes: string) {
    guard();
    identifier(id);
    posMoney(countedCash);
    if (notes.length > 1000) throw new Error("Catatan maksimal 1000 karakter.");
    await runTransaction(ctx.db, async (tx) => {
      const s = await read<Shift>(tx, `posShifts/${id}`);
      if (s.status === "closed") return;
      if (ctx.role !== "owner" && s.openedBy !== ctx.uid)
        throw new Error(
          "Shift ini hanya bisa ditutup oleh pembukanya atau pemilik toko.",
        );
      const lock = await tx.get(ref(`posActiveShifts/${s.outletId}`));
      if (!lock.exists() || lock.data().shiftId !== id)
        throw new Error("Shift tidak aktif.");
      const expectedCash = s.openingCash + s.cashIn - s.cashOut;
      tx.update(ref(`posShifts/${id}`), {
        status: "closed",
        closedAt: serverTimestamp(),
        closedBy: ctx.uid,
        countedCash,
        expectedCash,
        difference: countedCash - expectedCash,
        notes,
      });
      tx.delete(ref(`posActiveShifts/${s.outletId}`));
    });
  }
  async function recordPosExpense(
    input: {
      description: string;
      amount: number;
      method: PosMethod;
      outletId: string;
      category?: ExpenseCategory;
    },
    operationId: string,
  ) {
    guard(true);
    identifier(operationId);
    identifier(input.outletId);
    posMoney(input.amount);
    if (
      !input.description.trim() ||
      input.description.length > 500 ||
      !input.amount ||
      !paymentMethods.some((m) => m.value === input.method)
    )
      throw new Error("Isi keperluan dan nominal pengeluaran.");
    if (
      input.category !== undefined &&
      !Object.hasOwn(expenseCategories, input.category)
    )
      throw new Error("Pilih kategori pengeluaran.");
    await witness(
      `posExpenses/${operationId}`,
      "createdBy",
      () =>
        runTransaction(ctx.db, async (tx) => {
          const existing = await tx.get(ref(`posExpenses/${operationId}`));
          if (existing.exists()) return repeated;
          const outlet = await read<Location>(
            tx,
            `posLocations/${input.outletId}`,
          );
          if (!outlet.active || outlet.kind !== "outlet")
            throw new Error("Pilih outlet aktif.");
          const shift = await cashShift(tx, input.outletId, input.method);
          tx.set(ref(`posExpenses/${operationId}`), {
            description: input.description,
            amount: input.amount,
            method: input.method,
            outletId: input.outletId,
            ...(input.category ? { category: input.category } : {}),
            shiftId: shift?.id || "",
            createdBy: ctx.uid,
            createdAt: serverTimestamp(),
          });
          shiftDelta(tx, shift, input.amount, true, operationId, "expense");
        }),
      undefined,
      (saved) =>
        saved.description === input.description &&
        saved.amount === input.amount &&
        saved.method === input.method &&
        saved.outletId === input.outletId &&
        saved.category === input.category,
      "Pengeluaran ini sudah tercatat sebelum isinya diubah, jadi perubahan terakhir belum masuk. Tutup formulir ini dan periksa daftarnya.",
    );
  }
  /** Dihitung server dari order aslinya. `value` adalah nilai order, bukan uang masuk. */
  async function getCustomerSummary(customerId: string) {
    guard();
    identifier(customerId);
    const active = [
      where("customerId", "==", customerId),
      where("cancelled", "==", false),
    ];
    const [all, open] = await Promise.all([
      getAggregateFromServer(query(col("posOrders"), ...active), {
        orders: count(),
        value: sum("total"),
      }),
      getAggregateFromServer(
        query(col("posOrders"), ...active, where("collected", "==", false)),
        { balance: sum("balance") },
      ),
    ]);
    return { ...all.data(), ...open.data() };
  }
  async function getPosOperationalSummary(outletId?: string) {
    guard();
    const base: QueryConstraint[] = [
      where("cancelled", "==", false),
      where("collected", "==", false),
      orderBy("createdAt", "desc"),
    ];
    if (outletId) base.push(where("outletId", "==", outletId));
    const aggregate = async (extra: QueryConstraint[]) => {
      const result = await getAggregateFromServer(
        query(col("posOrders"), ...base, ...extra),
        { count: count() },
      );
      return result.data().count;
    };
    const [processing, done, overdue, unpaid, recent] = await Promise.all([
      aggregate([where("status", "==", "processing")]),
      aggregate([where("status", "==", "done")]),
      aggregate([
        where("status", "==", "processing"),
        where("dueAt", "<", Timestamp.now()),
      ]),
      aggregate([where("balance", ">", 0)]),
      listPosOrders({ outletId }),
    ]);
    return {
      processing,
      done,
      overdue,
      unpaid,
      recent: recent.rows.slice(0, 8),
    };
  }
  async function getPosReport(from: string, to: string, outletId?: string) {
    guard(true);
    const start = dayRange(from).start,
      end = dayRange(to).end;
    if (start.toMillis() >= end.toMillis())
      throw new Error("Pilih tanggal awal dan akhir laporan dengan benar.");
    const scoped = async <
      T extends {
        outletId: string;
      },
    >(
      name: string,
    ) => {
      const rows: T[] = [];
      let cursor: QueryDocumentSnapshot | undefined;
      while (true) {
        const constraints: QueryConstraint[] = [
          where("createdAt", ">=", start),
          where("createdAt", "<", end),
          orderBy("createdAt"),
          limit(1000),
        ];
        if (outletId) constraints.push(where("outletId", "==", outletId));
        if (cursor) constraints.push(startAfter(cursor));
        const page = await getDocsFromServer(query(col(name), ...constraints));
        rows.push(
          ...page.docs.map((d) => ({ id: d.id, ...d.data() }) as unknown as T),
        );
        if (page.size < 1000) break;
        if (rows.length >= 10000)
          throw new Error(
            "Laporan terlalu besar. Pilih periode atau outlet lebih kecil.",
          );
        cursor = page.docs.at(-1);
      }
      return rows;
    };
    const [orders, payments, expenses] = await Promise.all([
      scoped<PosOrder>("posOrders"),
      scoped<PosPayment>("posPayments"),
      scoped<PosExpense>("posExpenses"),
    ]);
    return buildPosReport(orders, payments, expenses);
  }
  return {
    listOpenPosShifts,
    getPosOperationalSummary,
    listCatalog,
    saveCatalog,
    listLocations,
    saveLocation,
    listPromotions,
    savePromotion,
    createPosOrder,
    getPosOrder,
    findPosOrder,
    listPosOrders,
    searchPosOrders,
    listWaitingOrders,
    recordPosPayment,
    setPosStatus,
    collectPosOrder,
    cancelPosOrder,
    editPosOrder,
    listPosPayments,
    listPosEvents,
    getPosReport,
    recordPosExpense,
    getCustomerSummary,
    getOpenShift,
    listPosShifts,
    openPosShift,
    closePosShift,
  };
}
function operations() {
  const s = useSession();
  if (!s.online || !s.user || !s.member || !s.accessValid)
    throw new Error("Akses toko tidak aktif atau perangkat offline.");
  return createCommerceOperations({
    db: db as Firestore,
    storeId,
    uid: s.user.uid,
    role: s.member.role,
  });
}
type Operations = ReturnType<typeof createCommerceOperations>;
export const listCatalog: Operations["listCatalog"] = (...args) =>
  operations().listCatalog(...args);
export const saveCatalog: Operations["saveCatalog"] = (...args) =>
  operations().saveCatalog(...args);
export const listLocations: Operations["listLocations"] = (...args) =>
  operations().listLocations(...args);
export const saveLocation: Operations["saveLocation"] = (...args) =>
  operations().saveLocation(...args);
export const listPromotions: Operations["listPromotions"] = (...args) =>
  operations().listPromotions(...args);
export const savePromotion: Operations["savePromotion"] = (...args) =>
  operations().savePromotion(...args);
export const createPosOrder: Operations["createPosOrder"] = (...args) =>
  operations().createPosOrder(...args);
export const getPosOrder: Operations["getPosOrder"] = (...args) =>
  operations().getPosOrder(...args);
export const findPosOrder: Operations["findPosOrder"] = (...args) =>
  operations().findPosOrder(...args);
export const listPosOrders: Operations["listPosOrders"] = (...args) =>
  operations().listPosOrders(...args);
export const recordPosPayment: Operations["recordPosPayment"] = (...args) =>
  operations().recordPosPayment(...args);
export const setPosStatus: Operations["setPosStatus"] = (...args) =>
  operations().setPosStatus(...args);
export const collectPosOrder: Operations["collectPosOrder"] = (...args) =>
  operations().collectPosOrder(...args);
export const cancelPosOrder: Operations["cancelPosOrder"] = (...args) =>
  operations().cancelPosOrder(...args);
export const editPosOrder: Operations["editPosOrder"] = (...args) =>
  operations().editPosOrder(...args);
export const listPosPayments: Operations["listPosPayments"] = (...args) =>
  operations().listPosPayments(...args);
export const listPosEvents: Operations["listPosEvents"] = (...args) =>
  operations().listPosEvents(...args);
export const getPosReport: Operations["getPosReport"] = (...args) =>
  operations().getPosReport(...args);
export const getCustomerSummary: Operations["getCustomerSummary"] = (...args) =>
  operations().getCustomerSummary(...args);
export const recordPosExpense: Operations["recordPosExpense"] = (...args) =>
  operations().recordPosExpense(...args);
export const getOpenShift: Operations["getOpenShift"] = (...args) =>
  operations().getOpenShift(...args);
export const listPosShifts: Operations["listPosShifts"] = (...args) =>
  operations().listPosShifts(...args);
export const openPosShift: Operations["openPosShift"] = (...args) =>
  operations().openPosShift(...args);
export const closePosShift: Operations["closePosShift"] = (...args) =>
  operations().closePosShift(...args);
export const getPosOperationalSummary: Operations["getPosOperationalSummary"] =
  (...args) => operations().getPosOperationalSummary(...args);
export const listOpenPosShifts: Operations["listOpenPosShifts"] = (...args) =>
  operations().listOpenPosShifts(...args);
export const searchPosOrders: Operations["searchPosOrders"] = (...args) =>
  operations().searchPosOrders(...args);
export const listWaitingOrders: Operations["listWaitingOrders"] = (...args) =>
  operations().listWaitingOrders(...args);
