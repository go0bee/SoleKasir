import { ApiError, isUncertain } from "../lib/api";
import type { Page, Query } from "../lib/api";
import { errorText } from "../lib/error-text";
import { api } from "./client";
import { guard } from "./guard";
import {
  categoryCodes,
  methodCodes,
  toCatalogEntry,
  toEvent,
  toExpense,
  toLocation,
  toOrder,
  toOrderLink,
  toPayment,
  toPromotion,
  toReport,
  toShift,
} from "./api-map";
import type {
  ApiAuditEntry,
  ApiCatalogItem,
  ApiExpense,
  ApiOrder,
  ApiOrderLink,
  ApiOutlet,
  ApiPayment,
  ApiPromotion,
  ApiReport,
  ApiShift,
} from "./api-map";
import { dayRange } from "../domain/business";
import {
  isOverdue,
  maxOrderLines,
  posMoney,
  validatePromotion,
} from "../domain/commerce";
import type { OrderLink } from "../domain/order-links";
import type {
  CatalogEntry,
  DiscountInput,
  ExpenseCategory,
  Location,
  PosEvent,
  PosMethod,
  PosOrder,
  PosOrderEdit,
  PosOrderFilters,
  PosOrderInput,
  PosPaymentInput,
  PosReportRows,
  Promotion,
} from "../domain/commerce";

/* Katalog, promo, dan lokasi */
export async function listCatalog() {
  guard();
  return (await api.all<ApiCatalogItem>("/catalog/items")).map(toCatalogEntry);
}
export async function saveCatalog(data: Omit<CatalogEntry, "id">, id?: string) {
  guard(true);
  posMoney(data.price, "Harga");
  posMoney(data.cost, "Harga pokok");
  if (!data.name.trim())
    throw new Error("Periksa lagi isian katalog. Nama wajib diisi.");
  if (data.kind === "bundle" && !data.serviceIds.length)
    throw new Error("Pilih isi bundling.");
  const body = {
    kind: data.kind,
    name: data.name.trim(),
    description: data.description,
    category: data.category,
    price: data.price,
    cost: data.cost,
    is_active: data.active,
    ...(data.kind === "bundle" ? { service_ids: data.serviceIds } : {}),
  };
  await (id
    ? api.put(`/catalog/items/${id}`, body)
    : api.post("/catalog/items", body));
}
export async function listLocations() {
  guard();
  return (await api.all<ApiOutlet>("/outlets")).map(toLocation);
}
export async function saveLocation(data: Omit<Location, "id">, id?: string) {
  guard(true);
  if (!data.name.trim()) throw new Error("Isi nama lokasi.");
  const body = {
    kind: data.kind,
    name: data.name.trim(),
    address: data.address,
    phone: data.phone,
    is_active: data.active,
  };
  await (id ? api.put(`/outlets/${id}`, body) : api.post("/outlets", body));
}
export async function listPromotions() {
  guard();
  return (await api.all<ApiPromotion>("/promotions")).map(toPromotion);
}
export async function savePromotion(data: Omit<Promotion, "id">, id?: string) {
  guard(true);
  validatePromotion(data);
  const body = {
    name: data.name.trim(),
    code: data.code,
    kind: data.kind,
    value: data.value,
    minimum_subtotal: data.minimum,
    starts_on: data.startsOn,
    ends_on: data.endsOn,
    is_active: data.active,
  };
  await (id
    ? api.put(`/promotions/${id}`, body)
    : api.post("/promotions", body));
}

/* Order */
/** Diulang sekali bila jawabannya tidak sampai; kuncinya sama, jadi tidak tercatat dua kali. */
async function postOnce<T>(path: string, body: unknown, key: string) {
  try {
    return await api.post<T>(path, body, key);
  } catch (error) {
    if (!isUncertain(error)) throw error;
    return api.post<T>(path, body, key);
  }
}
const paymentBody = (
  input: Pick<PosPaymentInput, "amount" | "method" | "tendered">,
) => ({
  amount: input.amount,
  method: methodCodes[input.method],
  ...(input.method === "tunai" ? { tendered: input.tendered } : {}),
});
/** Server menerima tepat satu jenis potongan. */
const discountBody = (discount: DiscountInput) =>
  discount.promotionId
    ? { promotion_id: discount.promotionId }
    : discount.member
      ? { membership: true }
      : discount.points
        ? { points: discount.points }
        : discount.value
          ? {
              kind: discount.kind,
              value: discount.value,
              label: discount.label,
            }
          : null;
/**
 * Order, pembayaran awal, dan petugas adalah permintaan terpisah. Sesudah order
 * tersimpan, kegagalan berikutnya menjadi peringatan supaya order tidak dibuat ulang.
 */
export async function createPosOrder(input: PosOrderInput, operationId: string) {
  guard();
  if (!input.items.length || input.items.length > maxOrderLines)
    throw new Error(`Order harus berisi 1 sampai ${maxOrderLines} baris.`);
  const order = await postOnce<ApiOrder>(
    "/orders",
    {
      customer_id: input.customerId,
      outlet_id: input.outletId,
      notes: input.notes,
      due_at: input.dueAt?.toJSON() ?? null,
      channel: input.channel,
      ...(input.channel === "drop_point"
        ? { drop_point_id: input.dropPointId }
        : {}),
      ...(input.channel === "pickup_delivery"
        ? {
            delivery_address: input.deliveryAddress,
            delivery_fee: input.deliveryFee,
          }
        : {}),
      discount: discountBody(input.discountInput),
      items: input.items.map((item) => ({
        ...(item.planId
          ? { member_plan_id: item.planId }
          : { catalog_item_id: item.catalogId }),
        ...(item.unitPrice === undefined ? {} : { unit_price: item.unitPrice }),
        ...(item.itemGroup ? { item_group: item.itemGroup } : {}),
        quantity: item.quantity,
        notes: item.notes,
      })),
    },
    operationId,
  );
  const warnings: string[] = [];
  if (input.initialPayment)
    try {
      await postOnce(
        `/orders/${order.id}/payments`,
        paymentBody({ ...input, amount: input.initialPayment }),
        `${operationId}:bayar`,
      );
    } catch (error) {
      warnings.push(
        `Order tersimpan, tetapi pembayarannya belum tercatat. ${errorText(error)} Periksa riwayat pembayaran, lalu catat dari halaman ini.`,
      );
    }
  try {
    // Server menetapkan petugas untuk seluruh barang, jadi cukup sekali per barang.
    const staffed = new Set<number>();
    for (const [position, item] of input.items.entries()) {
      if (!item.workerId || staffed.has(item.itemGroup ?? 0)) continue;
      if (item.itemGroup) staffed.add(item.itemGroup);
      await api.put(`/orders/${order.id}/items/${position}/work`, {
        employee_id: item.workerId,
      });
    }
  } catch (error) {
    warnings.push(
      `Petugas belum semuanya tercatat. ${errorText(error)} Pilih petugasnya di halaman ini.`,
    );
  }
  return { id: order.id, warnings };
}
export async function getPosOrder(id: string) {
  guard();
  return toOrder(await api.get<ApiOrder>(`/orders/${id}`));
}
const openStatuses = ["processing", "done"] as const;
async function allOrders(query: Query) {
  return (await api.all<ApiOrder>("/orders", query)).map(toOrder);
}
/** Order yang belum diambil, terbaru dulu. */
async function openOrders(query: Query) {
  const lists = await Promise.all(
    openStatuses.map((status) => allOrders({ ...query, status })),
  );
  return lists
    .flat()
    .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
}
const period = (from?: string, to?: string) => ({
  created_from: from
    ? dayRange(from).start.toDate().toISOString()
    : undefined,
  created_to: to ? dayRange(to).end.toDate().toISOString() : undefined,
});
export async function listPosOrders(
  filters: PosOrderFilters = {},
  cursor?: unknown,
): Promise<Page<PosOrder>> {
  guard();
  if (filters.from && filters.to && filters.from > filters.to)
    throw new Error("Tanggal akhir harus sama atau setelah tanggal mulai.");
  const query = {
    customer_id: filters.customerId,
    outlet_id: filters.outletId,
    ...period(filters.from, filters.to),
  };
  if (filters.unpaid || filters.overdue) {
    // Server belum punya saringan ini, jadi disaring dari order yang masih terbuka.
    const rows =
      filters.status === "collected" || filters.status === "cancelled"
        ? []
        : filters.status
          ? await allOrders({ ...query, status: filters.status })
          : await openOrders(query);
    return {
      rows: rows.filter(
        (order) =>
          (!filters.unpaid || order.balance > 0) &&
          (!filters.overdue || isOverdue(order)),
      ),
      cursor: 1,
      hasMore: false,
    };
  }
  const page = await api.page<ApiOrder>(
    "/orders",
    { ...query, status: filters.status },
    cursor,
  );
  return { ...page, rows: page.rows.map(toOrder) };
}
/** Nomor nota lengkap memuat ID order; selain itu cari lewat pelanggan. */
export async function searchPosOrders(text: string, customerIds: string[]) {
  guard();
  const id = text.replace(/^pos-/i, "").toLowerCase();
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))
    try {
      return [await getPosOrder(id)];
    } catch (error) {
      if (error instanceof ApiError && error.code === "ORDER_NOT_FOUND")
        return [];
      throw error;
    }
  if (/^pos-/i.test(text))
    throw new Error(
      "Isi nomor nota lengkap, atau cari dengan nama atau WhatsApp pelanggan.",
    );
  const pages = await Promise.all(
    customerIds
      .slice(0, 10)
      .map((customer) => api.page<ApiOrder>("/orders", { customer_id: customer })),
  );
  return pages
    .flatMap((page) => page.rows.map(toOrder))
    .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
}
/** Sudah lebih dari sekian hari dan barangnya belum diambil. */
export async function listWaitingOrders(days: number, outletId?: string) {
  guard();
  return openOrders({
    outlet_id: outletId,
    created_to: new Date(Date.now() - days * 86400000).toISOString(),
  });
}
/** Isi yang tidak dikirim dikosongkan server, jadi ketiganya selalu ikut. */
export async function editPosOrder(
  id: string,
  edit: PosOrderEdit,
  version: number,
) {
  guard();
  await api.put(`/orders/${id}/details`, {
    version,
    due_at: edit.dueAt?.toJSON() ?? null,
    notes: edit.notes.trim(),
    delivery_address: edit.deliveryAddress.trim(),
  });
}
export async function setPosStatus(
  id: string,
  status: PosOrder["status"],
  reason = "",
) {
  guard();
  await (status === "done"
    ? api.post(`/orders/${id}/complete`)
    : api.post(`/orders/${id}/reopen`, { reason: reason.trim() }));
}
export async function collectPosOrder(id: string) {
  guard();
  await api.post(`/orders/${id}/collect`);
}
export async function cancelPosOrder(id: string, reason: string) {
  guard(true);
  if (!reason.trim()) throw new Error("Isi alasan pembatalan.");
  await api.post(`/orders/${id}/cancel`, { reason: reason.trim() });
}

/* Link untuk pelanggan */
export async function listOrderLinks(id: string) {
  guard();
  return (await api.get<ApiOrderLink[] | null>(`/orders/${id}/links`) || []).map(
    toOrderLink,
  );
}
/** Link nota diperpanjang tiap kali dibagikan; link status dipakai sampai kedaluwarsa. */
export async function shareOrderLink(id: string, kind: OrderLink["kind"]) {
  guard();
  return toOrderLink(
    await api.post<ApiOrderLink>(`/orders/${id}/links/${kind}`),
  );
}
export async function revokeOrderLink(id: string, kind: OrderLink["kind"]) {
  guard();
  await api.post(`/orders/${id}/links/${kind}/revoke`);
}

/* Pembayaran */
export async function listPosPayments(orderId: string) {
  guard();
  return (await api.all<ApiPayment>(`/orders/${orderId}/payments`)).map(
    toPayment,
  );
}
export async function recordPosPayment(
  orderId: string,
  input: PosPaymentInput,
  operationId: string,
) {
  guard(input.kind !== "payment");
  if (input.kind === "payment") {
    if (posMoney(input.amount) < 1)
      throw new Error("Pembayaran harus lebih dari nol.");
    if (input.method === "tunai" && input.tendered < input.amount)
      throw new Error("Uang tunai kurang.");
    await api.post(`/orders/${orderId}/payments`, paymentBody(input), operationId);
    return;
  }
  if (!input.refId) throw new Error("Pilih pembayaran asalnya.");
  if (!input.reason.trim()) throw new Error("Isi alasannya.");
  await (input.kind === "refund"
    ? api.post(
        `/payments/${input.refId}/refunds`,
        {
          amount: posMoney(input.amount),
          method: methodCodes[input.method],
          reason: input.reason.trim(),
        },
        operationId,
      )
    : api.post(
        `/payments/${input.refId}/void`,
        { reason: input.reason.trim() },
        operationId,
      ));
}
/** Catatan siapa melakukan apa; server hanya membukanya untuk pemilik. */
export async function listPosEvents(orderId: string): Promise<PosEvent[]> {
  guard(true);
  return (
    await api.all<ApiAuditEntry>("/audit-logs", {
      entity_type: "order",
      entity_id: orderId,
    })
  ).map(toEvent);
}

/* Shift dan pengeluaran */
async function openShifts(outletId?: string) {
  guard();
  return (
    await api.all<ApiShift>("/shifts", { outlet_id: outletId, status: "open" })
  ).map(toShift);
}
export const listOpenPosShifts = openShifts;
export const getOpenShift = async (outletId: string) =>
  (await openShifts(outletId))[0] || null;
export async function listPosShifts(outletId?: string) {
  guard();
  return (
    await api.page<ApiShift>("/shifts", { outlet_id: outletId }, 1, 30)
  ).rows.map(toShift);
}
export async function openPosShift(
  input: { outletId: string; openingCash: number; notes: string },
  operationId: string,
) {
  guard();
  await api.post(
    "/shifts",
    {
      outlet_id: input.outletId,
      opening_cash: posMoney(input.openingCash, "Uang awal"),
      notes: input.notes.trim(),
    },
    operationId,
  );
}
export async function closePosShift(
  id: string,
  countedCash: number,
  notes: string,
  operationId: string,
) {
  guard();
  await api.post(
    `/shifts/${id}/close`,
    { counted_cash: posMoney(countedCash, "Uang dihitung"), notes: notes.trim() },
    operationId,
  );
}
export async function listPosExpenses(
  from: string,
  to: string,
  outletId?: string,
) {
  guard(true);
  return (
    await api.all<ApiExpense>("/expenses", {
      outlet_id: outletId,
      ...period(from, to),
    })
  ).map(toExpense);
}
export async function recordPosExpense(
  input: {
    description: string;
    amount: number;
    method: PosMethod;
    outletId: string;
    category: ExpenseCategory;
  },
  operationId: string,
) {
  guard(true);
  if (!input.description.trim() || posMoney(input.amount) < 1)
    throw new Error("Isi deskripsi dan nominal pengeluaran.");
  await api.post(
    "/expenses",
    {
      outlet_id: input.outletId,
      category: categoryCodes[input.category],
      description: input.description.trim(),
      amount: input.amount,
      method: methodCodes[input.method],
    },
    operationId,
  );
}

/* Ringkasan dan laporan */
export async function getPosOperationalSummary(outletId?: string) {
  guard();
  const query = { outlet_id: outletId };
  const [open, recent] = await Promise.all([
    api.get<{
      processing_count: number;
      done_count: number;
      overdue_count: number;
      unpaid_count: number;
    }>("/reports/open-orders", query),
    api.page<ApiOrder>("/orders", query, 1, 8),
  ]);
  return {
    processing: open.processing_count,
    done: open.done_count,
    overdue: open.overdue_count,
    unpaid: open.unpaid_count,
    recent: recent.rows.map(toOrder),
  };
}
function checkPeriod(from: string, to: string) {
  dayRange(from, to);
  if ((Date.parse(to) - Date.parse(from)) / 86400000 >= 366)
    throw new Error("Pilih periode laporan paling lama 366 hari.");
}
export async function getPosReport(from: string, to: string, outletId?: string) {
  guard(true);
  checkPeriod(from, to);
  return toReport(
    await api.get<ApiReport>("/reports/sales", { from, to, outlet_id: outletId }),
  );
}
/** Order, pembayaran, dan pengeluaran satu periode untuk tabel dan CSV. */
export async function getPosReportRows(
  from: string,
  to: string,
  outletId?: string,
): Promise<PosReportRows> {
  guard(true);
  checkPeriod(from, to);
  const query = { outlet_id: outletId, ...period(from, to) };
  const [orders, payments, expenses] = await Promise.all([
    allOrders(query),
    api.all<ApiPayment>("/payments", query),
    listPosExpenses(from, to, outletId),
  ]);
  return { orders, payments: payments.map(toPayment), expenses };
}
