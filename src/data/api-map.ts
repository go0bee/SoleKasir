/** Bentuk jawaban API backend dan pemetaannya ke tipe aplikasi. */
import { Timestamp } from "../lib/time";
import type {
  CatalogEntry,
  Channel,
  ExpenseCategory,
  Location,
  OrderLine,
  PosEvent,
  PosExpense,
  PosMethod,
  PosOrder,
  PosPayment,
  PosReport,
  Promotion,
  Shift,
} from "../domain/commerce";
import type {
  CustomerMembership,
  Employee,
  MemberPlan,
  Payroll,
  PayrollSummary,
  PointBalance,
  PointRules,
  Salary,
  StaffRole,
  StockItem,
  StockMove,
  Work,
} from "../domain/backoffice";
import type { Customer } from "../domain/types";
import type { OrderLink } from "../domain/order-links";
import type { StaffInvite, StaffMember } from "../domain/staff-access";
import { dateTime, rupiah } from "../domain/business";

const invert = <A extends string, B extends string>(map: Record<A, B>) =>
  Object.fromEntries(
    Object.entries(map).map(([key, value]) => [value, key]),
  ) as Record<B, A>;
export const methodCodes = {
  tunai: "cash",
  transfer: "transfer",
  qris: "qris",
  ewallet: "ewallet",
  debit: "debit_card",
  credit: "credit_card",
  other: "other",
} as const satisfies Record<PosMethod, string>;
export const categoryCodes = {
  bahan: "materials",
  gaji: "payroll",
  sewa: "rent",
  utilitas: "utilities",
  transport: "transport",
  perawatan: "maintenance",
  promosi: "marketing",
  lainnya: "other",
} as const satisfies Record<ExpenseCategory, string>;
export const roleCodes = {
  admin: "admin",
  kasir: "cashier",
  teknisi: "technician",
  kurir: "courier",
} as const satisfies Record<StaffRole, string>;
export const unitCodes = {
  pcs: "pcs",
  ml: "ml",
  gr: "g",
  lembar: "sheet",
  pasang: "pair",
} as const satisfies Record<StockItem["unit"], string>;
const payrollCodes = {
  draft: "draft",
  final: "locked",
  paid: "paid",
} as const satisfies Record<Payroll["status"], string>;
type Values<T> = T[keyof T];
type ApiMethod = Values<typeof methodCodes>;
type ApiCategory = Values<typeof categoryCodes>;
const methods = invert(methodCodes),
  categories = invert(categoryCodes),
  roles = invert(roleCodes),
  units = invert(unitCodes),
  payrollStatuses = invert(payrollCodes);

const time = Timestamp.parse;
const timeOrNull = (value: string | null) => (value ? time(value) : null);
interface Person {
  id: string;
  name: string;
}

export interface ApiCatalogItem {
  id: string;
  kind: CatalogEntry["kind"];
  name: string;
  description: string;
  category: string;
  price: number;
  cost?: number;
  is_active: boolean;
  services?: { id: string; name: string }[];
}
export const toCatalogEntry = (row: ApiCatalogItem): CatalogEntry => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  description: row.description,
  category: row.category,
  price: row.price,
  cost: row.cost ?? 0,
  active: row.is_active,
  serviceIds: (row.services || []).map((service) => service.id),
});

export interface ApiOutlet {
  id: string;
  kind: Location["kind"];
  name: string;
  address: string;
  phone: string;
  is_active: boolean;
}
export const toLocation = ({ is_active, ...row }: ApiOutlet): Location => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  address: row.address,
  phone: row.phone,
  active: is_active,
});

export interface ApiPromotion {
  id: string;
  name: string;
  code: string;
  kind: Promotion["kind"];
  value: number;
  minimum_subtotal: number;
  starts_on: string;
  ends_on: string;
  is_active: boolean;
}
export const toPromotion = (row: ApiPromotion): Promotion => ({
  id: row.id,
  name: row.name,
  code: row.code,
  kind: row.kind,
  value: row.value,
  minimum: row.minimum_subtotal,
  startsOn: row.starts_on || "",
  endsOn: row.ends_on || "",
  active: row.is_active,
});

export interface ApiCustomer {
  id: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  labels: string[] | null;
  created_at: string;
}
export const toCustomer = (row: ApiCustomer): Customer => ({
  id: row.id,
  name: row.name,
  phone: row.phone,
  address: row.address,
  notes: row.notes,
  labels: row.labels || [],
  createdAt: time(row.created_at),
});

export interface ApiOrder {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  outlet_id: string;
  outlet_name: string;
  status: "processing" | "done" | "collected" | "cancelled";
  subtotal: number;
  discount_total: number;
  discount: {
    promotion_id: string | null;
    kind: "fixed" | "percent";
    value: number;
    label: string;
  } | null;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  cost_total?: number;
  notes: string;
  due_at: string | null;
  channel: Channel;
  drop_point_name: string;
  delivery_address: string;
  delivery_fee: number;
  version: number;
  created_at: string;
  updated_at: string;
  items?: {
    catalog_item_id: string | null;
    kind: OrderLine["kind"];
    name: string;
    services: { id: string; name: string }[] | null;
    quantity: number;
    unit_price: number;
    catalog_price: number;
    item_group: number | null;
    notes: string;
  }[];
}
export const toOrder = (row: ApiOrder): PosOrder => ({
  id: row.id,
  number: row.order_number,
  customerId: row.customer_id,
  customerName: row.customer_name,
  customerPhone: row.customer_phone,
  // Posisi baris adalah kunci pekerjaan di server, jadi urutannya dipertahankan.
  lines: (row.items || []).map((item, position) => ({
    id: String(position),
    kind: item.kind,
    name: item.name,
    quantity: item.quantity,
    serviceIds: (item.services || []).map((service) => service.id),
    serviceNames: (item.services || []).map((service) => service.name),
    unitPrice: item.unit_price,
    catalogPrice: item.catalog_price,
    ...(item.item_group ? { itemGroup: item.item_group } : {}),
    notes: item.notes,
  })),
  outletId: row.outlet_id,
  outletName: row.outlet_name,
  channel: row.channel,
  dropPointName: row.drop_point_name || "",
  deliveryAddress: row.delivery_address || "",
  deliveryFee: row.delivery_fee || 0,
  dueAt: timeOrNull(row.due_at),
  status:
    row.status === "done" || row.status === "collected" ? "done" : "processing",
  collected: row.status === "collected",
  cancelled: row.status === "cancelled",
  subtotal: row.subtotal,
  discount: row.discount_total,
  discountInput: {
    kind: row.discount?.kind || "fixed",
    value: row.discount?.value || 0,
    label: row.discount?.label || "",
    promotionId: row.discount?.promotion_id || "",
  },
  total: row.total_amount,
  costTotal: row.cost_total ?? 0,
  paid: row.paid_amount,
  balance: row.balance_amount,
  notes: row.notes,
  version: row.version,
  createdAt: time(row.created_at),
  updatedAt: time(row.updated_at),
});

export interface ApiPayment {
  id: string;
  order_id: string;
  kind: PosPayment["kind"];
  amount: number;
  method: ApiMethod;
  tendered: number;
  change_amount: number;
  reason: string;
  original_payment_id: string | null;
  shift_id: string | null;
  created_at: string;
}
export const toPayment = (row: ApiPayment): PosPayment => ({
  id: row.id,
  orderId: row.order_id,
  kind: row.kind,
  amount: row.amount,
  method: methods[row.method],
  tendered: row.tendered,
  change: row.change_amount,
  reason: row.reason,
  refId: row.original_payment_id || "",
  shiftId: row.shift_id || "",
  createdAt: time(row.created_at),
});

export interface ApiExpense {
  id: string;
  outlet_id: string;
  outlet_name: string;
  category: ApiCategory;
  description: string;
  amount: number;
  method: ApiMethod;
  shift_id: string | null;
  created_at: string;
}
export const toExpense = (row: ApiExpense): PosExpense => ({
  id: row.id,
  description: row.description,
  amount: row.amount,
  method: methods[row.method],
  outletId: row.outlet_id,
  outletName: row.outlet_name,
  shiftId: row.shift_id || "",
  category: categories[row.category],
  createdAt: time(row.created_at),
});

export interface ApiShift {
  id: string;
  outlet_id: string;
  outlet_name: string;
  status: Shift["status"];
  opened_by: Person;
  opened_at: string;
  opening_cash: number;
  opening_notes: string;
  cash_in: number;
  cash_out: number;
  expected_cash: number;
  closing: {
    closed_by: Person;
    closed_at: string;
    counted_cash: number;
    difference: number;
    notes: string;
  } | null;
}
export const toShift = (row: ApiShift): Shift => ({
  id: row.id,
  outletId: row.outlet_id,
  outletName: row.outlet_name,
  openedBy: row.opened_by.name,
  openedAt: time(row.opened_at),
  openingCash: row.opening_cash,
  cashIn: row.cash_in,
  cashOut: row.cash_out,
  status: row.status,
  closedAt: row.closing ? time(row.closing.closed_at) : null,
  closedBy: row.closing?.closed_by.name || "",
  countedCash: row.closing?.counted_cash ?? 0,
  expectedCash: row.expected_cash,
  difference: row.closing?.difference ?? 0,
  notes: [row.opening_notes, row.closing?.notes].filter(Boolean).join(" · "),
});

export interface ApiReport {
  orders: {
    order_count: number;
    processing_count: number;
    done_count: number;
    collected_count: number;
    cancelled_count: number;
    overdue_count: number;
    service_quantity: number;
    product_quantity: number;
    total_amount: number;
    cost_total: number;
    gross_profit: number;
    balance_amount: number;
  };
  money: {
    received: number;
    refunded: number;
    voided: number;
    net: number;
    expenses: number;
    surplus: number;
  };
  days: { date: string; order_count: number; total_amount: number }[] | null;
  items: { name: string; quantity: number }[] | null;
  channels: { channel: Channel; order_count: number }[] | null;
  methods: { method: ApiMethod; net: number }[] | null;
  expense_categories: { category: ApiCategory; amount: number }[] | null;
}
export const toReport = (row: ApiReport): PosReport => ({
  orderCount: row.orders.order_count,
  processingCount: row.orders.processing_count,
  doneCount: row.orders.done_count,
  collectedCount: row.orders.collected_count,
  cancelledCount: row.orders.cancelled_count,
  overdueCount: row.orders.overdue_count,
  itemCount: row.orders.service_quantity,
  productCount: row.orders.product_quantity,
  orderValue: row.orders.total_amount,
  receipts: row.money.received,
  refunds: row.money.refunded,
  corrections: row.money.voided,
  expenseTotal: row.money.expenses,
  net: row.money.net,
  cashSurplus: row.money.surplus,
  costTotal: row.orders.cost_total,
  estimatedProfit: row.orders.gross_profit,
  balance: row.orders.balance_amount,
  daily: (row.days || []).map((day) => ({
    date: day.date,
    value: day.total_amount,
    count: day.order_count,
  })),
  channels: (row.channels || []).map((entry) => ({
    channel: entry.channel,
    count: entry.order_count,
  })),
  popular: (row.items || []).map((item) => ({
    name: item.name,
    count: item.quantity,
  })),
  methods: (row.methods || []).map((entry) => ({
    method: methods[entry.method],
    amount: entry.net,
  })),
  categories: (row.expense_categories || [])
    .map((entry) => ({
      category: categories[entry.category],
      amount: entry.amount,
    }))
    .sort((a, b) => b.amount - a.amount),
});

export interface ApiAuditEntry {
  id: string;
  actor: Person;
  action: string;
  reason: string;
  created_at: string;
  metadata?: {
    changed?: string[];
    before?: { due_at: string | null; notes: string };
    after?: { due_at: string | null; notes: string };
    changed_prices?: {
      name: string;
      catalog_price: number;
      unit_price: number;
    }[];
    link?: string;
  } | null;
}
const orderActions: Record<string, [PosEvent["kind"], string]> = {
  "order.create": ["create", "Order dibuat"],
  "order.complete": ["status", "Ditandai selesai"],
  "order.reopen": ["status", "Dibuka kembali"],
  "order.collect": ["collect", "Barang diambil"],
  "order.cancel": ["cancel", "Order dibatalkan"],
  "order.assign_work": ["work", "Petugas dipilih"],
  "order.finish_work": ["work", "Pekerjaan selesai"],
  "order.edit": ["edit", "Detail order diubah"],
  "order.share": ["link", "Link pelanggan dibuat"],
  "order.unshare": ["link", "Link pelanggan dicabut"],
};
/** Hanya isian yang berubah; alamat dicatat server tanpa isinya. */
function eventChanges(meta: ApiAuditEntry["metadata"]) {
  if (!meta) return [];
  const lines = (meta.changed_prices || []).map(
    (item) =>
      `${item.name}: harga ${rupiah(item.catalog_price)} menjadi ${rupiah(item.unit_price)}`,
  );
  const { before, after } = meta,
    due = (value: string | null | undefined) =>
      value ? dateTime(time(value)) : "belum ditentukan";
  for (const field of Array.isArray(meta.changed) ? meta.changed : [])
    if (field === "due_at")
      lines.push(`Estimasi: ${due(before?.due_at)} menjadi ${due(after?.due_at)}`);
    else if (field === "notes")
      lines.push(
        `Catatan: ${before?.notes || "kosong"} menjadi ${after?.notes || "kosong"}`,
      );
    else if (field === "delivery_address")
      lines.push("Alamat antar jemput diganti");
  if (meta.link)
    lines.push(meta.link === "receipt" ? "Link nota" : "Link status");
  return lines;
}
export const toEvent = (row: ApiAuditEntry): PosEvent => {
  const [kind, label] = orderActions[row.action] || ["status", row.action];
  return {
    id: row.id,
    kind,
    label,
    reason: row.reason,
    changes: eventChanges(row.metadata),
    actor: row.actor.name,
    createdAt: time(row.created_at),
  };
};

export interface ApiEmployee {
  id: string;
  name: string;
  phone: string;
  roles: Values<typeof roleCodes>[];
  outlet_id: string | null;
  is_active: boolean;
  salary?: { base: number; per_item: number; percent: number };
}
export const toEmployee = (row: ApiEmployee): Employee => ({
  id: row.id,
  name: row.name,
  phone: row.phone,
  roles: row.roles.map((role) => roles[role]),
  outletId: row.outlet_id || "",
  active: row.is_active,
});
export const toSalary = (row: ApiEmployee): Salary => ({
  base: row.salary?.base ?? 0,
  perItem: row.salary?.per_item ?? 0,
  percent: row.salary?.percent ?? 0,
});

export interface ApiWork {
  order_id: string;
  order_number: string;
  position: number;
  item_name: string;
  quantity: number;
  amount: number;
  employee_id: string;
  employee_name: string;
  finished_at: string | null;
}
export const toWork = (row: ApiWork): Work => ({
  id: `${row.order_id}/${row.position}`,
  orderId: row.order_id,
  orderNumber: row.order_number,
  lineIndex: row.position,
  lineName: row.item_name,
  quantity: row.quantity,
  amount: row.amount,
  employeeId: row.employee_id,
  employeeName: row.employee_name,
  done: !!row.finished_at,
  doneAt: timeOrNull(row.finished_at),
});

export interface ApiPayrollSummary {
  period: string;
  status: Values<typeof payrollCodes>;
  is_saved: boolean;
  total: number;
}
export interface ApiPayroll extends ApiPayrollSummary {
  commission_basis: Payroll["basis"];
  slips:
    | {
        employee_id: string;
        employee_name: string;
        base: number;
        item_count: number;
        work_amount: number;
        commission: number;
        bonus: number;
        absence: number;
        damage: number;
        advance: number;
        total: number;
      }[]
    | null;
}
export const toPayrollSummary = (row: ApiPayrollSummary): PayrollSummary => ({
  id: row.period,
  status: payrollStatuses[row.status],
  total: row.total,
});
export const toPayroll = (row: ApiPayroll): Payroll => ({
  ...toPayrollSummary(row),
  saved: row.is_saved,
  basis: row.commission_basis,
  slips: (row.slips || []).map((slip) => ({
    employeeId: slip.employee_id,
    name: slip.employee_name,
    base: slip.base,
    items: slip.item_count,
    work: slip.work_amount,
    commission: slip.commission,
    bonus: slip.bonus,
    absence: slip.absence,
    damage: slip.damage,
    advance: slip.advance,
    total: slip.total,
  })),
});

export interface ApiStockItem {
  id: string;
  kind: StockItem["kind"];
  catalog_item_id: string | null;
  name: string;
  unit: Values<typeof unitCodes>;
  minimum: number;
  quantity: number;
  is_active: boolean;
}
export const toStockItem = (row: ApiStockItem): StockItem => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  unit: units[row.unit],
  quantity: row.quantity,
  minimum: row.minimum,
  active: row.is_active,
  catalogId: row.catalog_item_id || "",
});

export interface ApiStockMovement {
  id: string;
  stock_item_id: string;
  stock_item_name: string;
  kind: StockMove["kind"];
  delta: number;
  quantity_after: number;
  reason: string;
  order_id: string | null;
  created_at: string;
}
export const toStockMove = (row: ApiStockMovement): StockMove => ({
  id: row.id,
  stockId: row.stock_item_id,
  stockName: row.stock_item_name,
  delta: row.delta,
  after: row.quantity_after,
  kind: row.kind,
  reason: row.reason,
  orderId: row.order_id || "",
  createdAt: time(row.created_at),
});

export interface ApiMemberPlan {
  id: string;
  name: string;
  price: number;
  days: number;
  kind: MemberPlan["kind"];
  value: number;
  is_active: boolean;
}
export const toMemberPlan = (row: ApiMemberPlan): MemberPlan => ({
  id: row.id,
  name: row.name,
  price: row.price,
  days: row.days,
  kind: row.kind,
  value: row.value,
  active: row.is_active,
});
export interface ApiMembership {
  customer_id: string;
  customer_name: string;
  plan_name: string;
  kind: MemberPlan["kind"];
  value: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
}
export const toMembership = (row: ApiMembership): CustomerMembership => ({
  customerId: row.customer_id,
  customerName: row.customer_name,
  planName: row.plan_name,
  kind: row.kind,
  value: row.value,
  startsAt: time(row.starts_at),
  endsAt: time(row.ends_at),
  active: row.is_active,
});
export interface ApiPoints {
  customer_id: string;
  customer_name: string;
  balance: number;
  earned: number;
  redeemed: number;
}
export const toPoints = (row: ApiPoints): PointBalance => ({
  customerId: row.customer_id,
  customerName: row.customer_name,
  balance: row.balance,
  earned: row.earned,
  redeemed: row.redeemed,
});
export interface ApiPointRules {
  is_active: boolean;
  spend: number;
  value: number;
}
export const toPointRules = (row: ApiPointRules): PointRules => ({
  active: row.is_active,
  spend: row.spend,
  value: row.value,
});

export interface ApiOrderLink {
  kind: OrderLink["kind"];
  token: string;
  expires_at: string;
}
export const toOrderLink = (row: ApiOrderLink): OrderLink => ({
  kind: row.kind,
  token: row.token,
  expiresAt: time(row.expires_at),
});

export interface ApiInvite {
  id: string;
  name: string;
  status: StaffInvite["status"];
  expires_at: string;
  user_id: string | null;
  claimed_at: string | null;
}
export const toInvite = (row: ApiInvite): StaffInvite => ({
  id: row.id,
  name: row.name,
  status: row.status,
  expiresAt: time(row.expires_at),
  userId: row.user_id || "",
  claimedAt: timeOrNull(row.claimed_at),
});
export interface ApiMember {
  user_id: string;
  name: string;
  role: "owner" | "cashier" | "staff";
  state: StaffMember["state"];
  contact: string;
  contact_verified: boolean;
}
export const toMember = (row: ApiMember): StaffMember => ({
  id: row.user_id,
  name: row.name,
  role: row.role === "owner" ? "owner" : "kasir",
  state: row.state,
  contact: row.contact === "-" ? "" : row.contact,
  verified: row.contact_verified,
});
