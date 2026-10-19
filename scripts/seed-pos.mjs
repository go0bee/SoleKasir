import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp } from 'firebase/firestore';

const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8181';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
if (![firestoreHost, authHost].every(host => /^(127\.0\.0\.1|localhost):\d+$/.test(host)))
  throw new Error('Data contoh POS hanya untuk emulator lokal demo-solekasir.');
const login = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'owner@solekasir.test', password: 'SoleDemo123!', returnSecureToken: true }),
});
if (!login.ok) throw new Error('Jalankan npm run seed terlebih dahulu.');
const owner = (await login.json()).localId;
const environment = await initializeTestEnvironment({ projectId: 'demo-solekasir', firestore: {
  host: firestoreHost.split(':')[0], port: Number(firestoreHost.split(':')[1]),
} });
try {
  await environment.withSecurityRulesDisabled(async context => {
    const db = context.firestore(), now = Timestamp.now();
    const put = (path, value) => setDoc(doc(db, `stores/main/${path}`), value);
    const entries = [
      ['clean', 'service', 'Cleaning', 60000, 10000, 'Perawatan', []],
      ['repair', 'service', 'Perbaikan ringan', 40000, 15000, 'Perbaikan', []],
      ['complete', 'bundle', 'Paket perawatan lengkap', 85000, 25000, 'Paket', ['clean', 'repair']],
      ['brush', 'product', 'Sikat perawatan', 25000, 12000, 'Perlengkapan', []],
    ];
    for (const [id, kind, name, price, cost, category, serviceIds] of entries)
      await put(`posCatalog/${id}`, { kind, name, price, cost, category, serviceIds, active: true, description: 'Data contoh emulator, bukan harga rekomendasi.' });
    for (const [id, kind, name] of [['utama', 'outlet', 'Outlet utama'], ['cabang', 'outlet', 'Outlet cabang'], ['mitra', 'drop_point', 'Drop point mitra']])
      await put(`posLocations/${id}`, { kind, name, address: 'Alamat contoh — data demo', phone: '6281234567890', active: true });
    await put('posPromotions/hemat', { name: 'Hemat 10%', code: 'HEMAT10', kind: 'percent', value: 10, minimum: 50000, startsOn: '', endsOn: '', active: true });
    await put('posSettings/printer', { format: '80mm', showTerms: true, copies: 1 });
    await put('customers/alya', { name: 'Alya Putri', nameLower: 'alya putri', phone: '6281211112222', address: 'Alamat pelanggan demo', labels: ['Langganan'], notes: 'Data contoh', createdAt: now });
    const lines = [{ id: 'demo-line', kind: 'service', name: 'Barang pelanggan', quantity: 2, serviceIds: ['clean'], serviceNames: ['Cleaning'], unitPrice: 60000, unitCost: 10000, notes: '' }];
    const id = 'demo-pos-order';
    await put(`posOrders/${id}`, {
      number: `POS-${id.toUpperCase()}`, customerId: 'alya', customerName: 'Alya Putri', customerPhone: '6281211112222', customerAddress: 'Alamat pelanggan demo', customerLabels: ['Langganan'],
      lines, outletId: 'utama', outletName: 'Outlet utama', channel: 'outlet', dropPointId: '', dropPointName: '', deliveryAddress: '', deliveryFee: 0,
      dueAt: Timestamp.fromMillis(Date.now() + 2 * 86400000), status: 'processing', collected: false, cancelled: false,
      subtotal: 120000, discount: 0, discountInput: { kind: 'fixed', value: 0, label: '', promotionId: '' }, total: 120000, costTotal: 20000,
      paid: 40000, balance: 80000, notes: 'Transaksi contoh emulator', createdAt: now, updatedAt: now, createdBy: owner, version: 1, lastEventId: id,
    });
    await put(`posOrders/${id}/lineGroups/0`, { lines, subtotal: 120000, costTotal: 20000 });
    await put(`posOrders/${id}/events/${id}`, { kind: 'create', reason: '', paymentId: id, actor: owner, createdAt: now, beforeVersion: 0, afterVersion: 1 });
    const payment = { orderId: id, kind: 'payment', amount: 40000, method: 'transfer', tendered: 40000, change: 0, reason: '', refId: '', outletId: 'utama', shiftId: '', createdAt: now, createdBy: owner, orderVersion: 1 };
    await put(`posPayments/${id}`, payment);
    await put(`posOrders/${id}/payments/${id}`, payment);
  });
  console.log('Katalog, outlet, drop point, promo, pelanggan, dan satu transaksi POS demo siap.');
} finally { await environment.cleanup(); }
