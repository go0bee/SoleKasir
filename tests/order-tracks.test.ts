import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { database, ops, seed } from './fixture';
import { createCommerceOperations } from '../src/data/commerce';
import { createTrackOperations, readTrack } from '../src/data/order-tracks';
import { emptyDiscount } from '../src/domain/commerce';
let env: RulesTestEnvironment;
const M = 'stores/main/', T = 'a'.repeat(64), ts = () => serverTimestamp(), days = (n: number) => Timestamp.fromMillis(Date.now() + n * 86400000);
const ctx = (uid = 'kasir') => ({ db: database(env, uid), storeId: 'main', uid, role: uid === 'owner' ? 'owner' as const : 'kasir' as const });
const shop = (uid = 'kasir') => createCommerceOperations(ctx(uid)), tracks = (uid = 'kasir') => createTrackOperations(ctx(uid));
const anon = () => env.unauthenticatedContext().firestore() as unknown as Firestore;
const see = (token: string) => readTrack(anon(), token);
const admin = (job: (d: Firestore) => Promise<unknown>) => env.withSecurityRulesDisabled(async (c) => { await job(c.firestore() as unknown as Firestore); });
beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-solekasir-tracks', firestore: { host: '127.0.0.1', port: 8181, rules: readFileSync('firestore.rules', 'utf8') } }); }, 60000);
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await seed(env); await shop('owner').saveLocation({ kind: 'outlet', name: 'Utama', address: '', phone: '', active: true }, 'outlet');
  const id = await ops(env).saveCustomer({ name: 'Alya', phone: '081234567890', notes: '', address: 'Jl. Rahasia', labels: [] }, 'alya');
  await shop().createPosOrder({ customer: { id } as any, lines: Array.from({ length: 20 }, (_, i) => ({ id: 'l' + i, kind: 'service' as const, name: 'Sepatu', quantity: 1, serviceIds: ['a'], serviceNames: ['A'], unitPrice: 5000, unitCost: 0, notes: 'x' })), outletId: 'outlet', channel: 'pickup_delivery', dropPointId: '', deliveryAddress: 'Jl. Rahasia', deliveryFee: 0, dueAt: days(1), discountInput: emptyDiscount(), notes: 'Catatan', initialPayment: 100000, method: 'qris', tendered: 100000 }, 'x');
});
const KEYS = ['createdAt', 'dueAt', 'enabled', 'expiresAt', 'number', 'orderId', 'outletName', 'stage', 'storeId', 'storeName', 'storePhone', 'updatedAt'];
async function raw(change: object = {}, link: object | null = {}, uid = 'kasir') {
  const o = await shop('owner').getPosOrder('x'), d = database(env, uid), b = writeBatch(d);
  b.set(doc(d, 'orderTracks/' + T), { storeId: 'main', orderId: 'x', enabled: true, number: o.number, storeName: 'SoleKasir', storePhone: '', outletName: 'Utama', stage: 'processing', dueAt: o.dueAt, createdAt: ts(), updatedAt: ts(), expiresAt: days(89), ...change });
  if (link) b.set(doc(d, M + 'posTrackLinks/x'), { token: T, updatedAt: ts(), updatedBy: uid, ...link }); return b.commit();
}
it('pengunjung hanya melihat status satu order, tanpa data pelanggan dan uang', async () => {
  const track = await tracks().publishTrack('x'), snap = await getDoc(doc(anon(), 'orderTracks/' + track.token));
  expect(Object.keys(snap.data()!).sort()).toEqual(KEYS); expect(JSON.stringify(snap.data())).not.toMatch(/Alya|6281234567890|Rahasia|Catatan|Sepatu/);
  await assertFails(getDocs(collection(anon(), 'orderTracks'))); await assertFails(getDocs(collection(database(env, 'owner'), 'orderTracks')));
  for (const path of ['posOrders/x', 'posTrackLinks/x', 'settings/general']) await assertFails(getDoc(doc(anon(), M + path)));
  await assertFails(updateDoc(doc(anon(), 'orderTracks/' + track.token), { stage: 'done', updatedAt: ts() })); await assertFails(deleteDoc(doc(database(env, 'owner'), 'orderTracks/' + track.token)));
  expect(await see('b'.repeat(64))).toBeNull(); expect(await see('../x')).toBeNull();
});
it('status, estimasi, ambil, dan batal ikut memperbarui tautan dalam transaksi yang sama', async () => {
  const { token } = await tracks().publishTrack('x'), stage = async () => (await see(token))!.stage; expect(await stage()).toBe('processing');
  const due = days(5), o = await shop().getPosOrder('x'); await shop().editPosOrder('x', { dueAt: due, notes: o.notes, deliveryAddress: o.deliveryAddress }, 1, 'ubah'); expect((await see(token))!.dueAt.toMillis()).toBe(due.toMillis());
  await shop().setPosStatus('x', 'done'); expect(await stage()).toBe('done'); await shop('owner').setPosStatus('x', 'processing', 'Ulang'); expect(await stage()).toBe('processing');
  await shop().setPosStatus('x', 'done'); await shop().collectPosOrder('x'); expect(await stage()).toBe('collected');
});
it('order batal terlihat batal, dan pembayaran tidak menyentuh tautan', async () => {
  const { token } = await tracks().publishTrack('x'), before = (await see(token))!.updatedAt.toMillis(); await shop('owner').recordPosPayment('x', { kind: 'refund', amount: 1000, method: 'qris', tendered: 1000, reason: 'r', refId: '' }, 'rf'); expect((await see(token))!.updatedAt.toMillis()).toBe(before);
  await shop('owner').cancelPosOrder('x', 'Batal'); expect((await see(token))!.stage).toBe('cancelled');
});
it('klien yang dimodifikasi: kolom tambahan, isi palsu, dan pihak luar ditolak', async () => {
  for (const change of [{ balance: 0 }, { customerName: 'Alya' }, { createdBy: 'kasir' }, { stage: 'done' }, { stage: 'lain' }, { number: 'POS-Y' }, { storeName: 'Bank' }, { storePhone: '6281111111111' }, { outletName: 'Lain' }, { dueAt: days(9) }, { expiresAt: days(91) }, { expiresAt: days(-1) }, { enabled: false }, { orderId: 'y' }, { storeId: 'other' }, { updatedAt: days(-1) }, { createdAt: days(-1) }]) await assertFails(raw(change));
  await assertFails(raw({}, null)); await assertFails(raw({}, { token: 'b'.repeat(64) })); await assertFails(raw({}, { updatedBy: 'owner' })); await assertFails(raw({}, { note: 'x' }));
  for (const uid of ['outsider', 'inactive']) await assertFails(raw({}, {}, uid)); await assertSucceeds(raw());
  const d = database(env, 'kasir'); for (const change of [{ stage: 'done' }, { expiresAt: days(91) }, { storeId: 'other' }, { orderId: 'y' }, { balance: 1 }, { createdAt: ts() }]) await assertFails(updateDoc(doc(d, 'orderTracks/' + T), { ...change, updatedAt: ts() }));
  await assertFails(updateDoc(doc(database(env, 'outsider'), 'orderTracks/' + T), { enabled: false, updatedAt: ts() })); await assertFails(getDoc(doc(database(env, 'outsider'), M + 'posTrackLinks/x')));
});
it('cabut dan ganti: token lama mati selamanya, hanya satu tautan hidup', async () => {
  const first = await tracks().publishTrack('x'); expect((await tracks('owner').publishTrack('x')).token).toBe(first.token);
  const second = await tracks().publishTrack('x', true); expect(second.token).not.toBe(first.token); expect(await see(first.token)).toBeNull(); expect(await see(second.token)).not.toBeNull();
  const d = database(env, 'owner'); await assertFails(updateDoc(doc(d, 'orderTracks/' + first.token), { enabled: true, updatedAt: ts() })); await assertFails(setDoc(doc(d, M + 'posTrackLinks/x'), { token: first.token, updatedAt: ts(), updatedBy: 'owner' }));
  await assertFails(raw()); // memasang tautan baru tanpa mematikan yang lama
  await tracks().revokeTrack('x'); expect(await see(second.token)).toBeNull(); for (const token of [first.token, second.token]) await assertFails(setDoc(doc(d, M + 'posTrackLinks/x'), { token, updatedAt: ts(), updatedBy: 'owner' })); await shop().setPosStatus('x', 'done'); expect(await see(second.token)).toBeNull();
  const third = await tracks().publishTrack('x'); expect((await see(third.token))!.stage).toBe('done');
});
it('kedaluwarsa tertutup untuk publik, tidak menghalangi kerja kasir, dan bisa dibuat lagi', async () => {
  const { token } = await tracks().publishTrack('x'); await admin((d) => updateDoc(doc(d, 'orderTracks/' + token), { expiresAt: days(-1) })); await assertFails(getDoc(doc(anon(), 'orderTracks/' + token)));
  await shop().setPosStatus('x', 'done'); const next = await tracks().publishTrack('x'); expect(next.token).not.toBe(token); expect((await see(next.token))!.stage).toBe('done');
});
it('isi yang tertinggal karena PWA lama atau nama toko berubah diperbaiki saat order dibuka', async () => {
  const { token } = await tracks().publishTrack('x'); await admin(async (d) => { await updateDoc(doc(d, M + 'posOrders/x'), { status: 'done' }); await updateDoc(doc(d, M + 'settings/general'), { name: 'Toko Baru' }); });
  expect((await see(token))!.stage).toBe('processing'); await tracks().syncTrack('x'); expect(await see(token)).toMatchObject({ stage: 'done', storeName: 'Toko Baru' });
  const at = (await see(token))!.updatedAt.toMillis(); await tracks().syncTrack('x'); expect((await see(token))!.updatedAt.toMillis()).toBe(at);
});
it('dua petugas menerbitkan bersamaan menghasilkan satu tautan', async () => {
  const [a, b] = await Promise.all([tracks().publishTrack('x'), tracks('owner').publishTrack('x')]); expect(a.token).toBe(b.token); expect(await see(a.token)).not.toBeNull();
});
