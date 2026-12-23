import { readFileSync, writeFileSync } from 'node:fs';

const filename = new URL('../firestore.indexes.json', import.meta.url);
const document = JSON.parse(readFileSync(filename, 'utf8'));
const key = value => JSON.stringify(value);
const existing = new Set(document.indexes.map(key));
function add(collectionGroup, fields) {
  if (fields.length < 2) return;
  const index = { collectionGroup, queryScope: 'COLLECTION', fields };
  if (!existing.has(key(index))) { document.indexes.push(index); existing.add(key(index)); }
}
const asc = fieldPath => ({ fieldPath, order: 'ASCENDING' });
const desc = fieldPath => ({ fieldPath, order: 'DESCENDING' });
const equality = ['outletId', 'customerId', 'cancelled', 'collected', 'status'];
for (let mask = 0; mask < 1 << equality.length; mask++) {
  const fields = equality.filter((_, n) => mask & (1 << n)).map(asc);
  for (let ranges = 0; ranges < 4; ranges++) {
    add('posOrders', [...fields, desc('createdAt'), ...(ranges & 1 ? [desc('balance')] : []), ...(ranges & 2 ? [desc('dueAt')] : [])]);
  }
}
for (const name of ['posOrders', 'posPayments', 'posExpenses']) {
  add(name, [asc('outletId'), asc('createdAt')]);
  add(name, [asc('outletId'), desc('createdAt')]);
}
// Ringkasan pelanggan: count, sum(total), dan sum(balance).
add('posOrders', [asc('customerId'), asc('cancelled'), asc('total')]);
add('posOrders', [asc('customerId'), asc('cancelled'), asc('collected'), asc('balance')]);
add('posPayments', [asc('orderId'), desc('createdAt')]);
add('posShifts', [asc('outletId'), desc('openedAt')]);
add('posShifts', [asc('status'), asc('outletId')]);
for (const [collectionGroup, fieldPath] of [['posOrders', 'lines'], ['posOrders', 'notes'], ['posOrders', 'customerLabels'], ['posCatalog', 'description']]) {
  if (!document.fieldOverrides.some(x => x.collectionGroup === collectionGroup && x.fieldPath === fieldPath))
    document.fieldOverrides.push({ collectionGroup, fieldPath, indexes: [] });
}
writeFileSync(filename, JSON.stringify(document, null, 2) + '\n');
console.log(`${document.indexes.length} composite indexes prepared (legacy + general POS).`);
