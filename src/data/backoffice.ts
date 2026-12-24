import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import type { Firestore, QueryConstraint } from "firebase/firestore";
import type { Context } from "./transactions";
import type { PosOrder } from "../domain/commerce";
import { posMoney } from "../domain/commerce";
import type {
  Employee,
  FollowUp,
  Membership,
  MemberPlan,
  Payroll,
  PointBalance,
  PointMove,
  PointSettings,
  RecipeItem,
  Recipes,
  Salary,
  Slip,
  StockItem,
  StockMove,
  Work,
} from "../domain/backoffice";
import {
  defaultPointSettings,
  memberActive,
  payrollLockable,
  payrollOpensAt,
  pointsEarned,
  staffRoles,
  stockUnits,
  stockUsage,
  validateSlips,
} from "../domain/backoffice";
import { dateTime, dayRange } from "../domain/business";
import { db, storeId } from "../lib/firebase";
import { useSession } from "../stores/session";

const maxStock = 1000000000;

export function createBackofficeOperations(ctx: Context) {
  const ref = (path: string) => doc(ctx.db, `stores/${ctx.storeId}/${path}`),
    col = (path: string) => collection(ctx.db, `stores/${ctx.storeId}/${path}`);
  const guard = (owner = false) => {
    if (!ctx.uid) throw new Error("Sesi Anda berakhir. Masuk lagi untuk melanjutkan.");
    if (typeof navigator !== "undefined" && navigator.onLine === false)
      throw new Error("Anda offline. Sambungkan internet sebelum menyimpan.");
    if (owner && ctx.role !== "owner")
      throw new Error("Bagian ini hanya untuk pemilik toko.");
  };
  const identifier = (id: string) => {
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id))
      throw new Error("ID data tidak valid.");
    return id;
  };
  const name = (value: string, label: string) => {
    const clean = value.trim();
    if (!clean || clean.length > 160)
      throw new Error(`${label} wajib diisi, maksimal 160 karakter.`);
    return clean;
  };
  async function rows<T>(path: string, ...clauses: QueryConstraint[]) {
    const snap = await getDocsFromServer(query(col(path), ...clauses));
    return snap.docs.map((entry) => ({ id: entry.id, ...entry.data() }) as T);
  }
  async function one<T>(path: string): Promise<T | null> {
    const snap = await getDocFromServer(ref(path));
    return snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null;
  }

  /* Karyawan */
  async function listEmployees() {
    guard();
    return (await rows<Employee>("posEmployees")).sort((a, b) =>
      a.name.localeCompare(b.name, "id"),
    );
  }
  async function saveEmployee(
    data: Omit<Employee, "id">,
    salary: Salary,
    id: string = crypto.randomUUID(),
  ) {
    guard(true);
    identifier(id);
    const clean = {
      name: name(data.name, "Nama karyawan"),
      phone: data.phone.trim(),
      roles: staffRoles
        .map((role) => role.value)
        .filter((role) => data.roles.includes(role)),
      outletId: data.outletId,
      active: data.active,
    };
    if (!clean.roles.length) throw new Error("Pilih minimal satu peran.");
    if (clean.phone.length > 80) throw new Error("Nomor telepon terlalu panjang.");
    posMoney(salary.base, "Gaji pokok");
    posMoney(salary.perItem, "Komisi per barang");
    if (
      !Number.isInteger(salary.percent) ||
      salary.percent < 0 ||
      salary.percent > 100
    )
      throw new Error("Komisi persen harus antara 0 dan 100.");
    await runTransaction(ctx.db, async (tx) => {
      tx.set(ref(`posEmployees/${id}`), clean);
      tx.set(ref(`posSalaries/${id}`), {
        base: salary.base,
        perItem: salary.perItem,
        percent: salary.percent,
      });
    });
    return id;
  }
  async function listSalaries(): Promise<Record<string, Salary>> {
    guard(true);
    return Object.fromEntries(
      (await rows<Salary & { id: string }>("posSalaries")).map((entry) => [
        entry.id,
        { base: entry.base, perItem: entry.perItem, percent: entry.percent },
      ]),
    );
  }

  /* Siapa mengerjakan apa */
  const listOrderWork = async (orderId: string) => {
    guard();
    return rows<Work>("posWork", where("orderId", "==", identifier(orderId)));
  };
  const listOpenWork = async () => {
    guard();
    return rows<Work>("posWork", where("done", "==", false), limit(200));
  };
  async function assignWork(
    orderId: string,
    lineIndex: number,
    employeeId: string,
    /** Biarkan bila barang ini sudah punya petugas. */
    keep = false,
  ) {
    guard();
    const path = `posWork/${identifier(orderId)}-${lineIndex}`;
    await runTransaction(ctx.db, async (tx) => {
      const [order, employee, current] = [
        await tx.get(ref(`posOrders/${orderId}`)),
        await tx.get(ref(`posEmployees/${identifier(employeeId)}`)),
        await tx.get(ref(path)),
      ];
      const data = order.data() as PosOrder | undefined,
        line = data?.lines[lineIndex];
      if (keep && current.exists()) return;
      if (!data || !line || data.cancelled)
        throw new Error("Order ini tidak dapat dibagikan ke karyawan.");
      if (!employee.exists() || !employee.data().active)
        throw new Error("Pilih karyawan yang masih aktif.");
      if (current.exists() && current.data().done)
        throw new Error("Pekerjaan ini sudah ditandai selesai.");
      tx.set(ref(path), {
        orderId,
        orderNumber: data.number,
        lineIndex,
        lineName: line.name,
        quantity: line.quantity,
        amount: line.quantity * line.unitPrice,
        employeeId,
        employeeName: employee.data().name,
        done: false,
        doneAt: null,
        createdBy: ctx.uid,
      });
    });
  }
  async function finishWork(id: string) {
    guard();
    await runTransaction(ctx.db, async (tx) => {
      const snap = await tx.get(ref(`posWork/${identifier(id)}`));
      if (!snap.exists()) throw new Error("Pekerjaan tidak ditemukan.");
      if (snap.data().done) return;
      tx.update(ref(`posWork/${id}`), {
        done: true,
        doneAt: serverTimestamp(),
      });
    });
  }

  /* Gaji */
  const periodPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
  const checkPeriod = (period: string) => {
    if (!periodPattern.test(period)) throw new Error("Pilih bulan gaji.");
    return period;
  };
  async function listPayroll() {
    guard(true);
    return (await rows<Payroll>("posPayroll")).sort((a, b) =>
      b.id.localeCompare(a.id),
    );
  }
  /** Pekerjaan selesai pada bulan itu, tanpa order yang dibatalkan. */
  async function listFinishedWork(period: string) {
    guard(true);
    checkPeriod(period);
    const [year, month] = period.split("-").map(Number) as [number, number];
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const [work, cancelled] = await Promise.all([
      rows<Work>(
        "posWork",
        where("doneAt", ">=", dayRange(`${period}-01`).start),
        where(
          "doneAt",
          "<",
          dayRange(`${period}-${String(last).padStart(2, "0")}`).end,
        ),
      ),
      rows<PosOrder>("posOrders", where("cancelled", "==", true)),
    ]);
    const skip = new Set(cancelled.map((order) => order.id));
    return work.filter((entry) => !skip.has(entry.orderId));
  }
  async function savePayroll(
    period: string,
    slips: Slip[],
    status: Payroll["status"],
  ) {
    guard(true);
    checkPeriod(period);
    const total = validateSlips(slips);
    if (status === "final" && !payrollLockable(period))
      throw new Error(
        `Bulan ini belum selesai. Bisa dikunci mulai ${dateTime(payrollOpensAt(period)).split(",")[0]}.`,
      );
    await runTransaction(ctx.db, async (tx) => {
      const snap = await tx.get(ref(`posPayroll/${period}`)),
        before = snap.exists() ? (snap.data() as Payroll) : null;
      const allowed = !before
        ? status === "draft"
        : before.status === "draft"
          ? status !== "paid"
          : before.status === "final" && status === "paid";
      if (!allowed)
        throw new Error("Periode ini sudah dikunci dan tidak dapat diubah.");
      const audit = { updatedAt: serverTimestamp(), updatedBy: ctx.uid };
      if (before?.status === "final")
        tx.update(ref(`posPayroll/${period}`), { status, ...audit });
      else tx.set(ref(`posPayroll/${period}`), { status, slips, total, ...audit });
    });
  }

  /* Stok */
  async function listStock() {
    guard();
    return (await rows<StockItem>("posStock")).sort((a, b) =>
      a.name.localeCompare(b.name, "id"),
    );
  }
  async function listStockMoves(stockId?: string) {
    guard();
    if (!stockId)
      return rows<StockMove>("posStockMoves", orderBy("createdAt", "desc"), limit(50));
    return (
      await rows<StockMove>(
        "posStockMoves",
        where("stockId", "==", identifier(stockId)),
      )
    ).sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
  }
  async function saveStockItem(
    data: Pick<StockItem, "kind" | "name" | "unit" | "minimum" | "active">,
    id: string = crypto.randomUUID(),
  ) {
    guard(true);
    identifier(id);
    const clean = {
      kind: data.kind,
      name: name(data.name, "Nama barang"),
      unit: data.unit,
      minimum: data.minimum,
      active: data.active,
    };
    if (!stockUnits.includes(clean.unit)) throw new Error("Pilih satuan stok.");
    if (
      !Number.isInteger(clean.minimum) ||
      clean.minimum < 0 ||
      clean.minimum > maxStock
    )
      throw new Error("Batas stok harus angka bulat mulai dari 0.");
    await runTransaction(ctx.db, async (tx) => {
      const snap = await tx.get(ref(`posStock/${id}`));
      tx.set(ref(`posStock/${id}`), {
        ...clean,
        quantity: snap.exists() ? snap.data().quantity : 0,
        lastMoveId: snap.exists() ? snap.data().lastMoveId : "",
        updatedAt: serverTimestamp(),
      });
    });
    return id;
  }
  async function moveStock(
    stockId: string,
    delta: number,
    kind: StockMove["kind"],
    reason: string,
    moveId: string,
    orderId = "",
  ) {
    guard(kind !== "use");
    identifier(stockId);
    if (!Number.isInteger(delta) || !delta || Math.abs(delta) > maxStock)
      throw new Error("Jumlah stok harus angka bulat, bukan 0.");
    if (kind === "adjust" && !reason.trim())
      throw new Error("Tulis alasan koreksi stok.");
    if (reason.length > 500) throw new Error("Alasan maksimal 500 karakter.");
    return runTransaction(ctx.db, async (tx) => {
      const done = await tx.get(ref(`posStockMoves/${moveId}`));
      if (done.exists()) return false;
      const item = await tx.get(ref(`posStock/${stockId}`));
      // Barang yang tidak dilacak stoknya dilewati, penjualan tetap jalan.
      if (!item.exists()) return false;
      const after = (item.data().quantity as number) + delta;
      tx.set(ref(`posStockMoves/${moveId}`), {
        stockId,
        stockName: item.data().name,
        delta,
        after,
        kind,
        reason: reason.trim(),
        orderId,
        createdAt: serverTimestamp(),
        createdBy: ctx.uid,
      });
      tx.update(ref(`posStock/${stockId}`), {
        quantity: after,
        lastMoveId: moveId,
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  }
  async function listRecipes(): Promise<Recipes> {
    guard();
    return Object.fromEntries(
      (await rows<{ id: string; items: RecipeItem[] }>("posRecipes")).map(
        (entry) => [entry.id, entry.items],
      ),
    );
  }
  async function saveRecipe(serviceId: string, items: RecipeItem[]) {
    guard(true);
    identifier(serviceId);
    if (
      items.length > 5 ||
      new Set(items.map((item) => item.stockId)).size !== items.length ||
      items.some(
        (item) =>
          !item.stockId || !Number.isInteger(item.quantity) || item.quantity < 1,
      )
    )
      throw new Error(
        "Satu layanan memakai paling banyak 5 bahan berbeda dengan jumlah bulat.",
      );
    await setDoc(ref(`posRecipes/${serviceId}`), { items });
  }
  /**
   * Aman diulang: tiap barang hanya berkurang sekali per order.
   * Satu barang yang gagal tidak menghalangi barang lain.
   */
  async function applyOrderStock(orderId: string) {
    guard();
    const order = await one<PosOrder>(`posOrders/${identifier(orderId)}`);
    if (!order || order.cancelled) return;
    const usage = stockUsage(order.lines, await listRecipes());
    let failure: unknown;
    for (const [stockId, quantity] of usage)
      try {
        await moveStock(
          stockId,
          -quantity,
          "use",
          order.number,
          `${orderId}-${stockId}-pakai`,
          orderId,
        );
      } catch (error) {
        failure ??= error;
      }
    if (failure) throw failure;
  }

  /* Susulan setelah order tersimpan: potong stok, bagikan pekerjaan. */
  const getFollowUp = async (orderId: string) => {
    guard();
    return one<FollowUp>(`posFollowUps/${identifier(orderId)}`);
  };
  /**
   * Mengerjakan yang masih tertulis di tanda susulan, lalu menghapus tandanya.
   * Order tanpa tanda tidak disentuh. Hasilnya null bila semuanya sudah tercatat.
   */
  async function followUp(orderId: string) {
    const mark = await getFollowUp(orderId);
    if (!mark) return null;
    let stock = mark.stock;
    const missing: number[] = [];
    if (!(await one<PosOrder>(`posOrders/${orderId}`))?.cancelled) {
      if (stock)
        try {
          await applyOrderStock(orderId);
          stock = false;
        } catch (error) {
          console.error("Stok belum terpotong:", error);
        }
      for (const [index, employeeId] of mark.workers.entries()) {
        if (!employeeId) continue;
        try {
          await assignWork(orderId, index, employeeId, true);
        } catch (error) {
          console.error("Petugas belum tersimpan:", error);
          missing.push(index);
        }
      }
      if (stock || missing.length) {
        if (mark.stock && !stock)
          // Bila gagal, stok hanya diperiksa ulang nanti; tidak terpotong dua kali.
          await updateDoc(ref(`posFollowUps/${orderId}`), { stock }).catch(
            () => undefined,
          );
        return { ...mark, stock, missing };
      }
    }
    await deleteDoc(ref(`posFollowUps/${orderId}`));
    return null;
  }
  /** Order yang susulannya belum selesai setelah sekian detik, terlama dulu. */
  async function listUnfinishedOrders(seconds = 60) {
    guard();
    const marks = (
      await rows<FollowUp>("posFollowUps", orderBy("createdAt"), limit(25))
    ).filter(
      (mark) => mark.createdAt.toMillis() <= Date.now() - seconds * 1000,
    );
    const found = await Promise.all(
      marks.map(async (mark) => ({
        mark,
        order: await one<PosOrder>(`posOrders/${mark.id}`),
      })),
    );
    return found.filter(
      (entry): entry is { mark: FollowUp; order: PosOrder } =>
        !!entry.order && !entry.order.cancelled,
    );
  }
  /** Setelah order batal: stok dan poin yang sempat terpakai dikembalikan. */
  async function restoreOrder(orderId: string) {
    guard(true);
    const used = (
      await rows<StockMove>("posStockMoves", where("orderId", "==", orderId))
    ).filter((move) => move.kind === "use");
    for (const move of used)
      await moveStock(
        move.stockId,
        -move.delta,
        "return",
        move.reason,
        `${orderId}-${move.stockId}-kembali`,
        orderId,
      );
    const redeemed = await one<{ points: number; customerId: string }>(
      `posPointMoves/${orderId}-tukar`,
    );
    if (redeemed)
      await movePoints(redeemed.customerId, orderId, "return", redeemed.points);
    // Yang belum selesai dibuang dari daftar pekerjaan; yang selesai tetap jadi catatan.
    for (const work of await listOrderWork(orderId))
      if (!work.done) await deleteDoc(ref(`posWork/${work.id}`));
    await deleteDoc(ref(`posFollowUps/${orderId}`));
  }

  /**
   * Batal atau ambil yang terputus sebelum susulannya selesai.
   * Hasilnya aksi yang perlu diulang, atau kosong bila semua sudah tercatat.
   */
  async function unsettled(order: PosOrder): Promise<"" | "cancel" | "collect"> {
    guard();
    if (order.cancelled) {
      if (ctx.role !== "owner") return "";
      const [stock, points, work, mark] = await Promise.all([
        rows<StockMove>("posStockMoves", where("orderId", "==", order.id)),
        listPointMoves(order.id),
        listOrderWork(order.id),
        getFollowUp(order.id),
      ]);
      const returned = (kind: string) =>
        stock.filter((move) => move.kind === kind).length;
      return returned("use") > returned("return") ||
        (points.some((move) => move.kind === "redeem") &&
          !points.some((move) => move.kind === "return")) ||
        work.some((entry) => !entry.done) ||
        mark
        ? "cancel"
        : "";
    }
    if (!order.collected || order.balance) return "";
    if (!pointsEarned(order.total, await getPointSettings())) return "";
    if (await one<PointMove>(`posPointMoves/${order.id}-dapat`)) return "";
    // Order yang diambil sebelum program poin berjalan memang tidak mendapat poin.
    const [first] = await rows<PointMove>(
      "posPointMoves",
      orderBy("createdAt"),
      limit(1),
    );
    return first && first.createdAt.toMillis() < order.updatedAt.toMillis()
      ? "collect"
      : "";
  }

  /* Membership */
  async function listMemberPlans() {
    guard();
    return (await rows<MemberPlan>("posMemberPlans")).sort(
      (a, b) => a.price - b.price,
    );
  }
  async function saveMemberPlan(
    data: Omit<MemberPlan, "id">,
    id: string = crypto.randomUUID(),
  ) {
    guard(true);
    identifier(id);
    posMoney(data.price, "Harga paket");
    posMoney(data.value, "Potongan");
    if (
      !Number.isInteger(data.days) ||
      data.days < 1 ||
      data.days > 730 ||
      !data.value ||
      (data.kind === "percent" && data.value > 100)
    )
      throw new Error(
        "Masa aktif 1–730 hari dan potongan lebih dari 0 (persen maksimal 100).",
      );
    await setDoc(ref(`posMemberPlans/${id}`), {
      name: name(data.name, "Nama paket"),
      days: data.days,
      price: data.price,
      kind: data.kind,
      value: data.value,
      active: data.active,
    });
    return id;
  }
  const listMemberships = async () => {
    guard();
    return (await rows<Membership>("posMemberships")).sort(
      (a, b) => a.endsAt.toMillis() - b.endsAt.toMillis(),
    );
  };
  const getMembership = async (customerId: string) => {
    guard();
    return one<Membership>(`posMemberships/${identifier(customerId)}`);
  };
  /** Masa aktif dihitung dari order pembelian paket yang sudah lunas. */
  async function activateMembership(orderId: string) {
    guard();
    const order = await one<PosOrder>(`posOrders/${identifier(orderId)}`),
      planId = order?.lines[0]?.id || "";
    if (!order || order.cancelled || order.balance)
      throw new Error("Lunasi pembelian membership sebelum mengaktifkannya.");
    const plan = await one<MemberPlan>(`posMemberPlans/${identifier(planId)}`);
    if (!plan) throw new Error("Order ini bukan pembelian membership.");
    const endsAt = Timestamp.fromMillis(
        order.createdAt.toMillis() + plan.days * 86400000,
      ),
      path = `posMemberships/${order.customerId}`;
    await runTransaction(ctx.db, async (tx) => {
      const current = (await tx.get(ref(path))).data() as
        | Membership
        | undefined;
      if (current?.orderId === orderId) return;
      if (current && current.startsAt.toMillis() >= order.createdAt.toMillis())
        throw new Error(
          "Pelanggan ini sudah punya pembelian member yang lebih baru.",
        );
      if (endsAt.toMillis() <= Date.now())
        throw new Error("Masa paket dari order ini sudah habis.");
      tx.set(ref(path), {
        customerName: order.customerName,
        planId,
        planName: plan.name,
        kind: plan.kind,
        value: plan.value,
        orderId,
        startsAt: order.createdAt,
        endsAt,
        createdBy: ctx.uid,
      });
    });
  }
  /** Tidak dihapus: jejaknya mencegah order lama menghidupkan membership lagi. */
  async function endMembership(customerId: string) {
    guard(true);
    const path = `posMemberships/${identifier(customerId)}`;
    await runTransaction(ctx.db, async (tx) => {
      const current = (await tx.get(ref(path))).data() as
        | Membership
        | undefined;
      if (!current || !memberActive(current)) return;
      tx.update(ref(path), { endsAt: serverTimestamp() });
    });
  }

  /* Poin */
  async function getPointSettings(): Promise<PointSettings> {
    guard();
    const saved = await one<PointSettings & { id: string }>(
      "posSettings/points",
    );
    return saved
      ? { active: saved.active, spend: saved.spend, value: saved.value }
      : { ...defaultPointSettings };
  }
  async function savePointSettings(data: PointSettings) {
    guard(true);
    posMoney(data.spend, "Belanja per poin");
    posMoney(data.value, "Nilai poin");
    if (data.spend < 1 || data.value < 1)
      throw new Error("Belanja per poin dan nilai poin minimal Rp1.");
    if (data.value > data.spend)
      throw new Error("Nilai satu poin tidak boleh melebihi belanjanya.");
    await setDoc(ref("posSettings/points"), {
      active: data.active,
      spend: data.spend,
      value: data.value,
    });
  }
  const listPoints = async () => {
    guard();
    return (await rows<PointBalance>("posPoints")).sort(
      (a, b) => b.balance - a.balance,
    );
  };
  const getPoints = async (customerId: string) => {
    guard();
    return one<PointBalance>(`posPoints/${identifier(customerId)}`);
  };
  const listPointMoves = async (orderId: string) => {
    guard();
    return rows<PointMove>(
      "posPointMoves",
      where("orderId", "==", identifier(orderId)),
    );
  };
  async function movePoints(
    customerId: string,
    orderId: string,
    kind: "earn" | "return",
    points: number,
  ) {
    const id = `${orderId}-${kind === "earn" ? "dapat" : "kembali"}`;
    await runTransaction(ctx.db, async (tx) => {
      if ((await tx.get(ref(`posPointMoves/${id}`))).exists()) return;
      const snap = await tx.get(ref(`posPoints/${customerId}`)),
        order = await tx.get(ref(`posOrders/${orderId}`)),
        before = snap.data() as PointBalance | undefined;
      tx.set(ref(`posPointMoves/${id}`), {
        customerId,
        orderId,
        kind,
        points,
        createdAt: serverTimestamp(),
        createdBy: ctx.uid,
      });
      tx.set(ref(`posPoints/${customerId}`), {
        customerName: order.data()?.customerName || "",
        balance: (before?.balance || 0) + points,
        earned: (before?.earned || 0) + (kind === "earn" ? points : 0),
        redeemed: (before?.redeemed || 0) - (kind === "return" ? points : 0),
        lastMoveId: id,
        updatedAt: serverTimestamp(),
      });
    });
  }
  /** Poin masuk setelah barang diambil, saat tagihan pasti sudah lunas. */
  async function earnPoints(orderId: string) {
    guard();
    const [order, settings] = await Promise.all([
      one<PosOrder>(`posOrders/${identifier(orderId)}`),
      getPointSettings(),
    ]);
    // Setelah ada refund, order ini tidak lagi memberi poin.
    if (!order?.collected || order.cancelled || order.balance) return 0;
    const points = pointsEarned(order.total, settings);
    if (points) await movePoints(order.customerId, orderId, "earn", points);
    return points;
  }

  return {
    listEmployees,
    saveEmployee,
    listSalaries,
    listOrderWork,
    listOpenWork,
    assignWork,
    finishWork,
    listPayroll,
    listFinishedWork,
    savePayroll,
    listStock,
    listStockMoves,
    saveStockItem,
    moveStock,
    listRecipes,
    saveRecipe,
    applyOrderStock,
    getFollowUp,
    followUp,
    listUnfinishedOrders,
    restoreOrder,
    unsettled,
    listMemberPlans,
    saveMemberPlan,
    listMemberships,
    getMembership,
    activateMembership,
    endMembership,
    getPointSettings,
    savePointSettings,
    listPoints,
    getPoints,
    listPointMoves,
    earnPoints,
  };
}


/** Dipanggil saat dipakai, bukan saat modul dimuat, supaya sesi terbaru yang berlaku. */
export function backoffice() {
  const session = useSession();
  if (
    !session.online ||
    !session.user ||
    !session.member ||
    !session.accessValid
  )
    throw new Error("Akses toko tidak aktif atau perangkat offline.");
  return createBackofficeOperations({
    db: db as Firestore,
    storeId,
    uid: session.user.uid,
    role: session.member.role,
  });
}
