import { api } from "./client";
import { guard } from "./guard";
import {
  methodCodes,
  roleCodes,
  toEmployee,
  toMemberPlan,
  toMembership,
  toPayroll,
  toPayrollSummary,
  toPointRules,
  toPoints,
  toSalary,
  toStockItem,
  toStockMove,
  toWork,
  unitCodes,
} from "./api-map";
import type {
  ApiEmployee,
  ApiMemberPlan,
  ApiMembership,
  ApiPayroll,
  ApiPayrollSummary,
  ApiPointRules,
  ApiPoints,
  ApiStockItem,
  ApiStockMovement,
  ApiWork,
} from "./api-map";
import type {
  CommissionBasis,
  Employee,
  Loyalty,
  MemberPlan,
  PointRules,
  RecipeItem,
  Recipes,
  Salary,
  Slip,
  StockItem,
} from "../domain/backoffice";
import type { PosMethod } from "../domain/commerce";
import { posMoney } from "../domain/commerce";

/* Karyawan dan pekerjaan */
export async function listEmployees() {
  guard();
  return (await api.all<ApiEmployee>("/employees")).map(toEmployee);
}
/** Karyawan beserta komponen gajinya; gaji hanya dikirim server ke pemilik. */
export async function listStaff() {
  guard(true);
  return (await api.all<ApiEmployee>("/employees")).map((row) => ({
    ...toEmployee(row),
    salary: toSalary(row),
  }));
}
export async function saveEmployee(
  data: Omit<Employee, "id">,
  salary: Salary,
  id?: string,
) {
  guard(true);
  if (!data.name.trim() || !data.roles.length)
    throw new Error("Isi nama dan pilih minimal satu peran.");
  posMoney(salary.base, "Gaji pokok");
  posMoney(salary.perItem, "Komisi per pekerjaan");
  if (
    !Number.isInteger(salary.percent) ||
    salary.percent < 0 ||
    salary.percent > 100
  )
    throw new Error("Komisi persen harus antara 0 dan 100.");
  const body = {
    name: data.name.trim(),
    phone: data.phone,
    roles: data.roles.map((role) => roleCodes[role]),
    outlet_id: data.outletId || null,
    is_active: data.active,
    salary: {
      base: salary.base,
      per_item: salary.perItem,
      percent: salary.percent,
    },
  };
  await (id ? api.put(`/employees/${id}`, body) : api.post("/employees", body));
}
export async function listOrderWork(orderId: string) {
  guard();
  return (await api.all<ApiWork>("/work", { order_id: orderId })).map(toWork);
}
export async function listOpenWork() {
  guard();
  return (await api.all<ApiWork>("/work", { is_finished: false })).map(toWork);
}
/** Berlaku untuk semua layanan pada barang yang sama. */
export async function assignWork(
  orderId: string,
  lineIndex: number,
  employeeId: string,
) {
  guard();
  await api.put(`/orders/${orderId}/items/${lineIndex}/work`, {
    employee_id: employeeId,
  });
}
export async function finishWork(orderId: string, lineIndex: number) {
  guard();
  await api.post(`/orders/${orderId}/items/${lineIndex}/work/finish`);
}

/* Gaji */
export async function listPayroll() {
  guard(true);
  return (await api.all<ApiPayrollSummary>("/payrolls")).map(toPayrollSummary);
}
export async function getPayroll(period: string) {
  guard(true);
  return toPayroll(await api.get<ApiPayroll>(`/payrolls/${period}`));
}
type ApiPayrollSettings = { commission_basis: CommissionBasis };
export async function getCommissionBasis() {
  guard(true);
  return (await api.get<ApiPayrollSettings>("/payroll-settings"))
    .commission_basis;
}
/** Berlaku untuk semua gaji yang belum dikunci. */
export async function saveCommissionBasis(basis: CommissionBasis) {
  guard(true);
  return (
    await api.put<ApiPayrollSettings>("/payroll-settings", {
      commission_basis: basis,
    })
  ).commission_basis;
}
/** Hanya penyesuaian yang dikirim; pokok dan komisi dihitung server. */
export async function savePayroll(period: string, slips: Slip[]) {
  guard(true);
  return toPayroll(
    await api.put<ApiPayroll>(`/payrolls/${period}`, {
      adjustments: slips.map((slip) => ({
        employee_id: slip.employeeId,
        bonus: posMoney(slip.bonus, "Tambahan"),
        absence: posMoney(slip.absence, "Potongan absen"),
        damage: posMoney(slip.damage, "Potongan kerusakan"),
        advance: posMoney(slip.advance, "Kasbon"),
      })),
    }),
  );
}
/** Server menolak bila totalnya tidak lagi sama dengan yang dilihat pemilik. */
export async function lockPayroll(period: string, expectedTotal: number) {
  guard(true);
  await api.post(`/payrolls/${period}/lock`, { expected_total: expectedTotal });
}
/** Pengeluaran gajinya dicatat server bersamaan. */
export async function payPayroll(
  period: string,
  outletId: string,
  method: PosMethod,
  operationId: string,
) {
  guard(true);
  await api.post(
    `/payrolls/${period}/pay`,
    { outlet_id: outletId, method: methodCodes[method] },
    operationId,
  );
}

/* Stok */
export async function listStock() {
  guard();
  return (await api.all<ApiStockItem>("/stock-items")).map(toStockItem);
}
export async function listStockMoves() {
  guard();
  return (
    await api.page<ApiStockMovement>("/stock-movements", {}, 1, 50)
  ).rows.map(toStockMove);
}
const stockBody = (data: Omit<StockItem, "id" | "quantity">) => ({
  kind: data.kind,
  catalog_item_id: data.catalogId || null,
  name: data.name.trim(),
  unit: unitCodes[data.unit],
  minimum: data.minimum,
  is_active: data.active,
});
export async function createStockItem(
  data: Omit<StockItem, "id" | "quantity">,
  initial: number,
) {
  guard(true);
  await api.post("/stock-items", {
    ...stockBody(data),
    initial_quantity: initial,
  });
}
export async function saveStockItem(
  data: Omit<StockItem, "id" | "quantity">,
  id: string,
) {
  guard(true);
  await api.put(`/stock-items/${id}`, stockBody(data));
}
/** `quantity` adalah jumlah masuk, atau jumlah sebenarnya untuk hitung ulang. */
export async function moveStock(
  id: string,
  kind: "restock" | "adjust",
  quantity: number,
  reason: string,
  operationId: string,
) {
  guard(true);
  await api.post(
    `/stock-items/${id}/movements`,
    { kind, quantity, reason: reason.trim() },
    operationId,
  );
}
export async function listRecipes(): Promise<Recipes> {
  guard();
  const rows = await api.all<{
    service_id: string;
    items: { stock_item_id: string; quantity: number }[];
  }>("/recipes");
  return Object.fromEntries(
    rows.map((row) => [
      row.service_id,
      row.items.map((item) => ({
        stockId: item.stock_item_id,
        quantity: item.quantity,
      })),
    ]),
  );
}
export async function saveRecipe(serviceId: string, items: RecipeItem[]) {
  guard(true);
  if (new Set(items.map((item) => item.stockId)).size !== items.length)
    throw new Error("Bahan yang sama cukup ditulis sekali.");
  await api.put(`/recipes/${serviceId}`, {
    items: items.map((item) => ({
      stock_item_id: item.stockId,
      quantity: item.quantity,
    })),
  });
}

/* Member dan poin */
export async function getLoyalty(customerId: string): Promise<Loyalty> {
  guard();
  const row = await api.get<{
    membership: ApiMembership | null;
    points: ApiPoints;
    point_rules: ApiPointRules;
  }>(`/customers/${customerId}/loyalty`);
  return {
    member: row.membership && toMembership(row.membership),
    points: toPoints(row.points),
    rules: toPointRules(row.point_rules),
  };
}
export async function listMemberPlans() {
  guard();
  return (await api.all<ApiMemberPlan>("/member-plans")).map(toMemberPlan);
}
export async function saveMemberPlan(
  data: Omit<MemberPlan, "id">,
  id?: string,
) {
  guard(true);
  if (!data.name.trim()) throw new Error("Isi nama paket.");
  posMoney(data.price, "Harga paket");
  if (!Number.isInteger(data.days) || data.days < 1 || data.days > 730)
    throw new Error("Masa aktif harus 1 sampai 730 hari.");
  if (
    posMoney(data.value, "Potongan") < 1 ||
    (data.kind === "percent" && data.value > 100)
  )
    throw new Error("Potongan minimal 1, dan paling banyak 100 persen.");
  const body = {
    name: data.name.trim(),
    price: data.price,
    days: data.days,
    kind: data.kind,
    value: data.value,
    is_active: data.active,
  };
  await (id
    ? api.put(`/member-plans/${id}`, body)
    : api.post("/member-plans", body));
}
export async function listMemberships() {
  guard();
  return (await api.all<ApiMembership>("/memberships")).map(toMembership);
}
export async function endMembership(customerId: string) {
  guard(true);
  await api.post(`/customers/${customerId}/membership/end`);
}
export async function getPointRules() {
  guard();
  return toPointRules(await api.get<ApiPointRules>("/point-rules"));
}
export async function savePointRules(rules: PointRules) {
  guard(true);
  if (posMoney(rules.spend, "Belanja untuk 1 poin") < 1)
    throw new Error("Belanja untuk 1 poin minimal Rp1.");
  if (posMoney(rules.value, "Nilai 1 poin") < 1 || rules.value > rules.spend)
    throw new Error("Nilai 1 poin minimal Rp1 dan tidak melebihi belanjanya.");
  await api.put("/point-rules", {
    is_active: rules.active,
    spend: rules.spend,
    value: rules.value,
  });
}
export async function listPoints() {
  guard();
  return (await api.all<ApiPoints>("/points")).map(toPoints);
}
