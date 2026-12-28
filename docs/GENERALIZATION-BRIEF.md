# SoleKasir general service POS

> Brief awal, disimpan sebagai riwayat. Data sekarang lewat API backend, bukan Firestore.

User requested implementation, not a mockup. Preserve green/cream existing Vue 3 design and all unrelated working changes. Indonesian, integer rupiah, Asia/Jakarta. No external image assets needed. Typography and components follow src/style.css. Objective: a compact POS for general services with owner finance, simple order entry, and manual payment recording. Make controls >=44px, responsive 375px–desktop, accessible labels, empty/error/loading states.

## Shared contract (new v2 module; preserve legacy data)

Backend owns `src/domain/commerce.ts`, `src/data/commerce.ts`, Firestore rules, backend tests. UI reads these files as they appear. New collections are prefixed `pos`: posOrders, posPayments, posEvents (nested order events okay), posCatalog, posLocations, posPromotions, posShifts, posActiveShifts, posExpenses. Existing orders remain available via /legacy/orders and /legacy/orders/:id. Existing customers reused and extended with optional address:string and labels:string[]. No deletion/migration of user data. Session/store guard as existing repository. Never weaken legacy rules.

### Types in domain/commerce.ts

CatalogEntry: id, kind:'service'|'bundle'|'product', name, description, category, price:number, cost:number, active:boolean, serviceIds:string[] (bundle only). Bundles have fixed package price; selected services are included, not charged again.
Location: id, kind:'outlet'|'drop_point', name, address, phone, active.
Promotion: id, name, code, kind:'fixed'|'percent', value, minimum:number, startsOn:string (YYYY-MM-DD or empty), endsOn:string, active:boolean.
OrderLine: id, kind:'service'|'bundle'|'product', name (customer item or product), quantity:number, serviceIds:string[], serviceNames:string[], unitPrice:number, unitCost:number, notes:string.
DiscountInput: kind:'fixed'|'percent', value:number, label:string, promotionId:string.
PosOrder: id, number, customerId, customerName, customerPhone, customerAddress, customerLabels:string[], lines:OrderLine[], outletId,outletName, channel:'outlet'|'pickup_delivery'|'drop_point', dropPointId,dropPointName, deliveryAddress, deliveryFee:number, dueAt:Timestamp, status:'processing'|'done', collected:boolean, cancelled:boolean, subtotal,discount,discountInput,total,costTotal,paid,balance,notes,createdAt,updatedAt,createdBy,version.
PosPayment: id, orderId, kind:'payment'|'refund'|'void', amount, method: string union cash='tunai', 'transfer','qris','ewallet','debit','credit','other', tendered,change,reason,refId,outletId,shiftId,createdAt,createdBy.
PosExpense: id,description,amount,method,outletId,shiftId,createdAt,createdBy.
Shift: id,outletId,outletName,openedBy,openedAt,openingCash,cashIn,cashOut,status:'open'|'closed',closedAt,closedBy,countedCash,expectedCash,difference,notes.
PosOrderInput: customer:Customer, lines, outletId, channel, dropPointId,deliveryAddress,deliveryFee,dueAt,discountInput,notes,initialPayment:number,method,tendered.
PosPaymentInput: kind,amount,method,tendered,reason,refId.
PosOrderFilters: from?,to?,outletId?,status? ('processing'|'done'|'collected'|'cancelled'),unpaid?:boolean,overdue?:boolean.
PosReport: orders:PosOrder[],payments:PosPayment[],expenses:PosExpense[],orderCount,itemCount,productCount,orderValue,receipts,refunds,corrections,expenseTotal,net,cashSurplus,costTotal,estimatedProfit,balance,daily:{date,value,count}[],channels:{channel,count}[],popular:{name,count}[],methods:{method,amount}[] (scope financial values by event date, order value/cost by creation date; estimatedProfit explicitly estimate from recorded order costs).

### Exported backend APIs

listCatalog():Promise<CatalogEntry[]>; saveCatalog(data:Omit<CatalogEntry,'id'>,id?:string):Promise<string>.
listLocations():Promise<Location[]>; saveLocation(data:Omit<Location,'id'>,id?:string):Promise<string>.
listPromotions():Promise<Promotion[]>; savePromotion(data:Omit<Promotion,'id'>,id?:string):Promise<string>.
createPosOrder(input:PosOrderInput,operationId:string):Promise<string>.
getPosOrder(id:string):Promise<PosOrder>.
listPosOrders(filters?:PosOrderFilters,cursor?:unknown):Promise<{rows:PosOrder[],cursor:unknown,hasMore:boolean}>.
recordPosPayment(orderId:string,input:PosPaymentInput,operationId:string):Promise<void>.
setPosStatus(orderId:string,status:'processing'|'done',reason?:string):Promise<void>.
collectPosOrder(orderId:string):Promise<void>; cancelPosOrder(orderId:string,reason:string):Promise<void>.
listPosPayments(orderId:string):Promise<PosPayment[]>; listPosEvents(orderId:string):Promise<any[]>.
getPosReport(from:string,to:string,outletId?:string):Promise<PosReport> (owner only).
recordPosExpense(input:{description,amount,method,outletId},operationId:string):Promise<void> (owner only).
getOpenShift(outletId:string):Promise<Shift|null>.
listPosShifts(outletId?:string):Promise<Shift[]>.
openPosShift(input:{outletId:string,openingCash:number,notes:string},operationId:string):Promise<string>.
closePosShift(id:string,countedCash:number,notes:string):Promise<void>.

Money calculations and payment method labels/constants exported from domain module, API may add helpers. Limits: up to 20 item lines per order, quantity up to 999 each; line quantity removes old four-pair limit. Up to 10 services per line. Validate money, quantity, dates and sum in both client and security rules. Historical values immutable. Manual negotiated line prices accepted for general service POS, but stored totals must equal line arithmetic. Payment/refund/void append only, idempotent, preserve cash and balance correctness. Cash operations require an open shift of chosen outlet and update shift atomically; noncash allowed without shift. One open shift per outlet across devices. No stock decrement/inventory requested.

## File ownership

Order design implementer: CommerceOrdersView.vue, CommerceNewOrderView.vue, CommerceOrderDetailView.vue, CommerceInvoice.vue, optional order-only components/styles. Use existing listCustomers/saveCustomer/getSettings. Owner+cashier use orders. Show old order access. Simplify fields to name, quantity, optional notes, multi-service/bundle; order-level due date shortcuts; two progress states; product rows, promotions fixed/percent; manual methods; confirmation and balance; render/download PNG/PDF via existing invoice-export, browser print and manual WhatsApp. Printer preferences are separate parent-owned page; read via `getPrinterPreferences` from data/printer.ts (format '58mm'|'80mm'|'a4',showTerms:boolean,copies:number). No invented public invoice link: legacy links remain.

Management design implementer: CommerceDashboardView.vue, CommerceCatalogView.vue (tabs services/bundles/products/promotions; role owner), CommerceLocationsView.vue (owner management), CommerceReportsView.vue (owner), CommerceShiftView.vue (staff), src/commerce-management.css. Dashboard: period today/7d/month, outlet selector, owner finance cards with estimated gross profit label, cash surplus and expenses, active shift, operational counts and quick access. Cashier only operational metrics/current shift, never fetch owner-only reports. Reports sales/finance/operations, period+outlet, daily chart+calendar, channel/method breakdown, popular services, CSV, expenses. Locations CRUD active/nonactive for outlets/drop points, shift history/counting variance.

Parent integration owns router/App/MoreView/CustomersView, existing customer types/saveCustomer address-label extension coordination, printer.ts/PrinterSettingsView, landing copy, docs, verification.

## Verification

Build/type check, meaningful domain+Firestore emulator integration tests (20 lines, qty, bundle price, promo boundary, idempotency, cash shifts concurrent close/payment, multioutlet scope, role/security denies). Browser emulator with synthetic data only. Inspect 375px and desktop pages, complete an order/payment/finish/collect and a shift, check CSV and invoice. Never deploy production or replace .env/user auth.
