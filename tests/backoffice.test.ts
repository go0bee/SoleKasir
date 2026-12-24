import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { database, ops, seed } from './fixture';
import { createCommerceOperations } from '../src/data/commerce';
import { createBackofficeOperations } from '../src/data/backoffice';
import { emptyDiscount } from '../src/domain/commerce';
import type { PosOrderInput } from '../src/domain/commerce';
import { buildSlips, emptySalary, productLineId } from '../src/domain/backoffice';
import { recreateNotes, recreateReason, replacementId } from '../src/lib/order-recreate';
let env: RulesTestEnvironment;
const ctx = (uid: string) => ({ db: database(env, uid), storeId: 'main', uid, role: uid === 'owner' ? 'owner' as const : 'kasir' as const });
const shop = (uid = 'owner') => createCommerceOperations(ctx(uid)), office = (uid = 'owner') => createBackofficeOperations(ctx(uid));
const month = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
const lastMonth = () => { const [year, value] = month().split('-').map(Number) as [number, number]; return value === 1 ? `${year - 1}-12` : `${year}-${String(value - 1).padStart(2, '0')}`; };
let base: PosOrderInput;
const order = async (id: string, change: Partial<PosOrderInput> = {}, uid = 'owner') => shop(uid).createPosOrder({ ...base, ...change }, id);
const close = async (id: string) => { await shop().setPosStatus(id, 'done'); await shop().collectPosOrder(id); };
describe('modul pengelolaan', () => {
  beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-solekasir-backoffice', firestore: { host: '127.0.0.1', port: 8181, rules: readFileSync('firestore.rules', 'utf8') } }); }, 60000);
  afterAll(async () => env?.cleanup());
  beforeEach(async () => {
    await seed(env);
    await shop().saveLocation({ kind: 'outlet', name: 'Utama', address: '', phone: '', active: true }, 'outlet');
    const id = await ops(env).saveCustomer({ name: 'Alya', phone: '081234567890', notes: '', address: '', labels: [] }, 'alya');
    base = { customer: { id, name: 'Alya', nameLower: 'alya', phone: '6281234567890', notes: '', createdAt: Timestamp.now() }, lines: [{ id: 'l', kind: 'service', name: 'Sepatu putih', quantity: 2, serviceIds: ['clean'], serviceNames: ['Cuci'], unitPrice: 50000, unitCost: 0, notes: '' }], outletId: 'outlet', channel: 'outlet', dropPointId: '', deliveryAddress: '', deliveryFee: 0, dueAt: Timestamp.fromMillis(Date.now() + 86400000), discountInput: emptyDiscount(), notes: '', initialPayment: 100000, method: 'qris', tendered: 100000 };
  });
  it('karyawan dan gaji: kasir melihat nama, tidak melihat gaji', async () => {
    const id = await office().saveEmployee({ name: 'Dimas', phone: '', roles: ['teknisi'], outletId: 'outlet', active: true }, { base: 1000000, perItem: 0, percent: 10 }, 'dimas');
    expect(await office('kasir').listEmployees()).toHaveLength(1);
    await assertFails(getDoc(doc(database(env, 'kasir'), `stores/main/posSalaries/${id}`)));
    await assertFails(setDoc(doc(database(env, 'kasir'), 'stores/main/posEmployees/x'), { name: 'X', phone: '', roles: ['kasir'], outletId: '', active: true }));
    await assertFails(setDoc(doc(database(env), 'stores/main/posEmployees/x'), { name: 'X', phone: '', roles: ['bos'], outletId: '', active: true }));
    await assertFails(getDoc(doc(database(env, 'outsider'), 'stores/main/posEmployees/dimas')));
  });
  it('komisi hanya dari pekerjaan selesai pada order yang tidak batal', async () => {
    await office().saveEmployee({ name: 'Dimas', phone: '', roles: ['teknisi'], outletId: '', active: true }, { base: 1000000, perItem: 1000, percent: 10 }, 'dimas');
    await order('satu'); await order('dua'); await order('tiga');
    for (const id of ['satu', 'dua', 'tiga']) await office('kasir').assignWork(id, 0, 'dimas');
    expect(await office('kasir').listOpenWork()).toHaveLength(3);
    await office('kasir').finishWork('satu-0'); await office('kasir').finishWork('dua-0');
    await expect(office().assignWork('satu', 0, 'dimas')).rejects.toThrow('selesai');
    await assertFails(updateDoc(doc(database(env), 'stores/main/posWork/satu-0'), { done: false, doneAt: null }));
    await assertFails(updateDoc(doc(database(env), 'stores/main/posWork/tiga-0'), { amount: 9 }));
    await shop().cancelPosOrder('dua', 'Batal');
    const work = await office().listFinishedWork(month());
    expect(work.map((entry) => entry.id)).toEqual(['satu-0']);
    const slips = buildSlips(await office().listEmployees(), await office().listSalaries(), work);
    expect(slips[0]).toMatchObject({ commission: 12000, total: 1012000 });
    await office().savePayroll(month(), slips, 'draft');
    await expect(office().savePayroll(month(), slips, 'final')).rejects.toThrow('Bisa dikunci mulai');
    await assertFails(updateDoc(doc(database(env), `stores/main/posPayroll/${month()}`), { status: 'final', updatedAt: serverTimestamp() }));
    await office().savePayroll(lastMonth(), slips, 'draft');
    await expect(office().savePayroll(lastMonth(), slips, 'paid')).rejects.toThrow('dikunci');
    await office().savePayroll(lastMonth(), slips, 'final');
    await expect(office().savePayroll(lastMonth(), slips, 'draft')).rejects.toThrow('dikunci');
    await assertFails(updateDoc(doc(database(env), `stores/main/posPayroll/${lastMonth()}`), { total: 1, updatedAt: serverTimestamp() }));
    await office().savePayroll(lastMonth(), slips, 'paid');
    expect((await office().listPayroll()).find((entry) => entry.id === lastMonth())).toMatchObject({ status: 'paid', total: 1012000 });
    await expect(office('kasir').listPayroll()).rejects.toThrow('pemilik toko');
    await assertFails(getDoc(doc(database(env, 'kasir'), `stores/main/posPayroll/${lastMonth()}`)));
  });
  it('stok berkurang sekali per order dan kembali saat batal', async () => {
    await office().saveStockItem({ kind: 'material', name: 'Cairan', unit: 'ml', minimum: 100, active: true }, 'cairan');
    await office().saveStockItem({ kind: 'product', name: 'Semir', unit: 'pcs', minimum: 1, active: true }, 'semir');
    await office().moveStock('cairan', 500, 'restock', 'Belanja', 'isi-1'); await office().moveStock('semir', 3, 'restock', '', 'isi-2');
    await office().saveRecipe('clean', [{ stockId: 'cairan', quantity: 20 }]);
    await order('jual', { lines: [...base.lines, { id: productLineId('semir', 1), kind: 'product', name: 'Semir', quantity: 1, serviceIds: [], serviceNames: [], unitPrice: 0, unitCost: 0, notes: '' }] }, 'kasir');
    await office('kasir').applyOrderStock('jual'); await office('kasir').applyOrderStock('jual');
    const count = async () => Object.fromEntries((await office().listStock()).map((item) => [item.id, item.quantity]));
    expect(await count()).toEqual({ cairan: 460, semir: 2 });
    await assertFails(updateDoc(doc(database(env, 'kasir'), 'stores/main/posStock/cairan'), { quantity: 999, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(database(env), 'stores/main/posStock/cairan'), { quantity: 999, updatedAt: serverTimestamp() }));
    await expect(office('kasir').moveStock('cairan', 5, 'restock', '', 'curang')).rejects.toThrow('pemilik toko');
    await expect(office().moveStock('cairan', -5, 'adjust', '', 'tanpa-alasan')).rejects.toThrow('alasan');
    await office().moveStock('cairan', -60, 'adjust', 'Tumpah', 'koreksi');
    await office().saveStockItem({ kind: 'material', name: 'Cairan pembersih', unit: 'ml', minimum: 50, active: true }, 'cairan');
    await office().saveEmployee({ name: 'Dimas', phone: '', roles: ['teknisi'], outletId: '', active: true }, { base: 0, perItem: 0, percent: 0 }, 'dimas');
    await office('kasir').assignWork('jual', 0, 'dimas');
    await assertFails(deleteDoc(doc(database(env), 'stores/main/posWork/jual-0')));
    await shop().cancelPosOrder('jual', 'Batal'); await office().restoreOrder('jual'); await office().restoreOrder('jual');
    expect(await office().listOpenWork()).toHaveLength(0);
    expect(await count()).toEqual({ cairan: 440, semir: 3 });
    expect(await office().listStockMoves('cairan')).toHaveLength(4);
  });
  it('membership aktif dari pembelian lunas saja', async () => {
    const planId = await office().saveMemberPlan({ name: 'Langganan 30', days: 30, price: 75000, kind: 'percent', value: 10, active: true }, 'plan30');
    const lines = [{ id: planId, kind: 'product' as const, name: 'Membership Langganan 30', quantity: 1, serviceIds: [], serviceNames: [], unitPrice: 75000, unitCost: 0, notes: '' }];
    await order('utang', { lines, initialPayment: 0, tendered: 0 }, 'kasir');
    await expect(office('kasir').activateMembership('utang')).rejects.toThrow('Lunasi');
    await order('beli', { lines, initialPayment: 75000, tendered: 75000 }, 'kasir');
    await office('kasir').activateMembership('beli');
    const member = await office('kasir').getMembership('alya');
    expect(member).toMatchObject({ planName: 'Langganan 30', value: 10 });
    expect(member!.endsAt.toMillis() - member!.startsAt.toMillis()).toBe(30 * 86400000);
    await assertFails(updateDoc(doc(database(env, 'kasir'), 'stores/main/posMemberships/alya'), { endsAt: Timestamp.fromMillis(Date.now() + 9e10) }));
    await expect(office('kasir').endMembership('alya')).rejects.toThrow('pemilik toko');
    await office().endMembership('alya');
    const ended = (await office().getMembership('alya'))!;
    expect(ended.endsAt.toMillis()).toBeLessThan(member!.endsAt.toMillis());
    await assertFails(deleteDoc(doc(database(env), 'stores/main/posMemberships/alya')));
    await office('kasir').activateMembership('beli');
    expect((await office().getMembership('alya'))!.endsAt.toMillis()).toBe(ended.endsAt.toMillis());
  });
  it('membership lama tidak menimpa yang baru, dan yang diakhiri tidak hidup lagi', async () => {
    const planId = await office().saveMemberPlan({ name: 'P', days: 30, price: 5000, kind: 'percent', value: 10, active: true }, 'plan');
    const beli = { lines: [{ id: planId, kind: 'product' as const, name: 'Member P', quantity: 1, serviceIds: [], serviceNames: [], unitPrice: 5000, unitCost: 0, notes: '' }], initialPayment: 5000, tendered: 5000 };
    for (const id of ['lama', 'baru', 'terbaru']) { await order(id, beli, 'kasir'); await new Promise((done) => setTimeout(done, 20)); }
    const raw = async (id: string, uid = 'kasir') => { const o = await shop().getPosOrder(id); return setDoc(doc(database(env, uid), 'stores/main/posMemberships/alya'), { customerName: 'Alya', planId, planName: 'P', kind: 'percent', value: 10, orderId: id, startsAt: o.createdAt, endsAt: Timestamp.fromMillis(o.createdAt.toMillis() + 30 * 86400000), createdBy: uid }); };
    await office('kasir').activateMembership('baru');
    await expect(office('kasir').activateMembership('lama')).rejects.toThrow('lebih baru');
    await assertFails(raw('lama'));
    await assertFails(updateDoc(doc(database(env, 'kasir'), 'stores/main/posMemberships/alya'), { endsAt: serverTimestamp() }));
    await office().endMembership('alya'); await office().endMembership('alya');
    await assertFails(raw('baru')); await assertFails(raw('lama'));
    await office('kasir').activateMembership('terbaru');
    expect((await office().getMembership('alya'))!.orderId).toBe('terbaru');
  });
  it('refund setelah diambil menarik poin sebanding, dan poin tidak bisa didapat sesudahnya', async () => {
    await office().savePointSettings({ active: true, spend: 10000, value: 500 });
    await shop().openPosShift({ outletId: 'outlet', openingCash: 100000, notes: '' }, 'shift');
    await order('x'); await close('x'); await office().earnPoints('x');
    const refund = (id: string, amount: number, target = 'x') => shop().recordPosPayment(target, { kind: 'refund', amount, method: 'tunai', tendered: amount, reason: 'Retur', refId: '' }, id);
    expect(await refund('r1', 25000)).toEqual({ revoked: 3, short: 0 });
    await refund('r1', 25000);
    expect(await office().getPoints('alya')).toMatchObject({ balance: 7, earned: 7 });
    await assertFails(setDoc(doc(database(env), 'stores/main/posPointMoves/r1-tarik'), { customerId: 'alya', orderId: 'x', kind: 'revoke', points: 1, paymentId: 'r1', createdAt: serverTimestamp(), createdBy: 'owner' }));
    expect((await office().listPointMoves('x')).map((move) => move.id).sort()).toEqual(['r1-tarik', 'x-dapat']);
    await order('pakai', { points: 5, discountInput: { kind: 'fixed', value: 2500, label: 'Tukar poin', promotionId: '' }, initialPayment: 0, tendered: 0 });
    expect(await refund('r2', 75000)).toEqual({ revoked: 2, short: 5 });
    expect(await office().getPoints('alya')).toMatchObject({ balance: 0, earned: 5 });
    await order('y'); await close('y'); await refund('r3', 25000, 'y');
    expect(await office().earnPoints('y')).toBe(0);
    await assertFails(setDoc(doc(database(env), 'stores/main/posPointMoves/y-dapat'), { customerId: 'alya', orderId: 'y', kind: 'earn', points: 10, createdAt: serverTimestamp(), createdBy: 'owner' }));
    expect(await office().getPoints('alya')).toMatchObject({ balance: 0 });
  });
  it('angka tarik poin yang salah ditolak aturan', async () => {
    await office().savePointSettings({ active: true, spend: 10000, value: 500 });
    await order('x'); await close('x'); await office().earnPoints('x');
    const o = await shop().getPosOrder('x'), db = database(env);
    const send = (points: number) => { const b = writeBatch(db), pay = { orderId: 'x', kind: 'refund', amount: 25000, method: 'qris', tendered: 25000, change: 0, reason: 'r', refId: '', outletId: 'outlet', shiftId: '', orderVersion: o.version + 1, createdAt: serverTimestamp(), createdBy: 'owner' };
      b.update(doc(db, 'stores/main/posOrders/x'), { paid: 75000, balance: 25000, version: o.version + 1, lastEventId: 'r', updatedAt: serverTimestamp() });
      b.set(doc(db, 'stores/main/posPayments/r'), pay); b.set(doc(db, 'stores/main/posOrders/x/payments/r'), pay);
      b.set(doc(db, 'stores/main/posOrders/x/events/r'), { kind: 'refund', reason: 'r', paymentId: 'r', actor: 'owner', createdAt: serverTimestamp(), beforeVersion: o.version, afterVersion: o.version + 1 });
      b.set(doc(db, 'stores/main/posPointMoves/r-tarik'), { customerId: 'alya', orderId: 'x', kind: 'revoke', points, paymentId: 'r', createdAt: serverTimestamp(), createdBy: 'owner' });
      b.set(doc(db, 'stores/main/posPoints/alya'), { customerName: 'Alya', balance: 10 - points, earned: 10 - points, redeemed: 0, lastMoveId: 'r-tarik', updatedAt: serverTimestamp() }); return b.commit(); };
    await assertFails(send(2)); await assertFails(send(4)); await send(3);
  });
  it('poin didapat sekali, ditukar atomik, dan kembali saat batal', async () => {
    await office().savePointSettings({ active: true, spend: 10000, value: 500 });
    await order('awal'); expect(await office().earnPoints('awal')).toBe(0);
    await close('awal'); expect(await office('kasir').earnPoints('awal')).toBe(10); await office('kasir').earnPoints('awal');
    expect(await office().getPoints('alya')).toMatchObject({ balance: 10, earned: 10 });
    const redeem = (points: number, value = points * 500) => ({ points, discountInput: { kind: 'fixed' as const, value, label: 'Tukar poin', promotionId: '' }, initialPayment: 0, tendered: 0 });
    await expect(order('lebih', redeem(11))).rejects.toThrow('Poin');
    await expect(order('palsu', redeem(1, 5000))).rejects.toThrow('Poin');
    await order('tukar', redeem(8), 'kasir');
    expect((await shop().getPosOrder('tukar')).total).toBe(96000);
    expect(await office().getPoints('alya')).toMatchObject({ balance: 2, redeemed: 8 });
    await shop().cancelPosOrder('tukar', 'Batal'); await office().restoreOrder('tukar');
    expect(await office().getPoints('alya')).toMatchObject({ balance: 10, redeemed: 0 });
    await assertFails(updateDoc(doc(database(env, 'kasir'), 'stores/main/posPoints/alya'), { balance: 999, updatedAt: serverTimestamp() }));
  });
  it('order terbesar dengan tunai, drop point, dan tukar poin tetap tersimpan', async () => {
    await office().savePointSettings({ active: true, spend: 10000, value: 500 });
    await order('awal'); await close('awal'); await office().earnPoints('awal');
    await shop().saveLocation({ kind: 'drop_point', name: 'Titik', address: '', phone: '', active: true }, 'drop');
    await shop().openPosShift({ outletId: 'outlet', openingCash: 0, notes: '' }, 'shift');
    await order('besar', { lines: Array.from({ length: 20 }, (_, index) => ({ ...base.lines[0]!, id: 'l' + index })), channel: 'drop_point', dropPointId: 'drop', workers: Array(20).fill(''), points: 10, discountInput: { kind: 'fixed', value: 5000, label: 'Tukar 10 poin', promotionId: '' }, initialPayment: 5000, method: 'tunai', tendered: 5000 }, 'kasir');
    expect((await shop().getPosOrder('besar')).total).toBe(1995000);
    expect(emptySalary().base).toBe(0);
  });
  describe('susulan order: stok dan petugas', () => {
    const admin = (path: string, data: Record<string, unknown>) => env.withSecurityRulesDisabled(async (c) => updateDoc(doc(c.firestore() as unknown as Firestore, 'stores/main/' + path), data));
    const count = async () => Object.fromEntries((await office().listStock()).map((item) => [item.id, item.quantity]));
    const produk = (id: string, index: number) => ({ id: productLineId(id, index), kind: 'product' as const, name: id, quantity: 1, serviceIds: [], serviceNames: [], unitPrice: 0, unitCost: 0, notes: '' });
    const person = (active: boolean) => office().saveEmployee({ name: 'Dimas', phone: '', roles: ['teknisi'], outletId: '', active }, emptySalary(), 'dimas');
    beforeEach(async () => {
      for (const id of ['semir', 'tali']) { await office().saveStockItem({ kind: 'product', name: id, unit: 'pcs', minimum: 0, active: true }, id); await office().moveStock(id, 5, 'restock', '', 'isi-' + id); }
      await person(true);
    });
    it('tanda dibuat bersama order dan hilang setelah semuanya tercatat, walau dijalankan bersamaan', async () => {
      await order('a', { lines: [base.lines[0]!, produk('semir', 1)], workers: ['dimas', ''] }, 'kasir');
      expect(await office('kasir').getFollowUp('a')).toMatchObject({ stock: true, workers: ['dimas', ''] });
      expect((await office('kasir').listUnfinishedOrders(0)).map((entry) => entry.order.id)).toEqual(['a']);
      await Promise.all([office('kasir').followUp('a'), office().followUp('a')]);
      expect(await office('kasir').followUp('a')).toBe(null);
      expect(await office().getFollowUp('a')).toBe(null);
      expect(await count()).toMatchObject({ semir: 4 });
      expect((await office().listOrderWork('a')).map((entry) => entry.employeeId)).toEqual(['dimas']);
      expect(await office().listUnfinishedOrders(0)).toEqual([]);
    });
    it('stok yang gagal tetap bertanda, dan pengulangan tidak memotong barang lain dua kali', async () => {
      await order('b', { lines: [produk('semir', 0), produk('tali', 1)], workers: ['', ''], initialPayment: 0, tendered: 0 }, 'kasir');
      await admin('posStock/semir', { minimum: 'rusak' });
      expect(await office('kasir').followUp('b')).toMatchObject({ stock: true });
      expect(await office().getFollowUp('b')).toMatchObject({ stock: true });
      expect(await count()).toMatchObject({ semir: 5, tali: 4 });
      await admin('posStock/semir', { minimum: 0 });
      expect(await office('kasir').followUp('b')).toBe(null);
      expect(await count()).toMatchObject({ semir: 4, tali: 4 });
    });
    it('petugas yang gagal tetap bertanda tanpa menimpa pilihan baru', async () => {
      await order('c', { lines: [base.lines[0]!, { ...base.lines[0]!, id: 'l2' }], workers: ['dimas', 'dimas'] }, 'kasir');
      await person(false);
      expect(await office('kasir').followUp('c')).toMatchObject({ stock: false, workers: ['dimas', 'dimas'], missing: [0, 1] });
      await office().saveEmployee({ name: 'Rani', phone: '', roles: ['teknisi'], outletId: '', active: true }, emptySalary(), 'rani');
      await office('kasir').assignWork('c', 0, 'rani');
      expect(await office('kasir').followUp('c')).toMatchObject({ missing: [1] });
      await person(true);
      expect(await office('kasir').followUp('c')).toBe(null);
      expect(Object.fromEntries((await office().listOrderWork('c')).map((entry) => [entry.lineIndex, entry.employeeId]))).toEqual({ 0: 'rani', 1: 'dimas' });
    });
    it('order batal tidak dipotong lagi dan tandanya ikut hilang', async () => {
      await order('d', { lines: [produk('semir', 0)], workers: [''], initialPayment: 0, tendered: 0 }, 'kasir');
      await shop().cancelPosOrder('d', 'Batal');
      expect(await office('kasir').listUnfinishedOrders(0)).toEqual([]);
      await office().restoreOrder('d');
      expect(await office().getFollowUp('d')).toBe(null);
      expect(await count()).toMatchObject({ semir: 5 });
    });
    it('order tanpa tanda, misalnya dari versi lama, tidak pernah dipotong susulan', async () => {
      await order('lama', { lines: [produk('semir', 0)], initialPayment: 0, tendered: 0 }, 'kasir');
      expect(await office('kasir').getFollowUp('lama')).toBe(null);
      expect(await office('kasir').followUp('lama')).toBe(null);
      expect(await count()).toMatchObject({ semir: 5 });
    });
    it('rules tanda susulan: hanya bersama order baru, isi tidak bisa dipalsukan', async () => {
      await order('e', { workers: ['dimas'] }, 'kasir'); await order('f');
      const at = (uid: string, id: string) => doc(database(env, uid), 'stores/main/posFollowUps/' + id), fresh = { stock: true, workers: ['dimas'], createdAt: serverTimestamp(), createdBy: 'kasir' };
      await assertFails(setDoc(at('kasir', 'f'), fresh)); await assertFails(setDoc(at('kasir', 'tidak-ada'), fresh));
      await assertFails(updateDoc(at('kasir', 'e'), { workers: ['rani'] })); await assertFails(updateDoc(at('kasir', 'e'), { stock: 'ya' }));
      for (const uid of ['outsider', 'inactive']) { await assertFails(getDoc(at(uid, 'e'))); await assertFails(deleteDoc(at(uid, 'e'))); }
      await updateDoc(at('kasir', 'e'), { stock: false }); await assertFails(updateDoc(at('kasir', 'e'), { stock: true }));
      await expect(order('g', { workers: ['dimas', 'dimas'] }, 'kasir')).rejects.toThrow();
    });
  });
  it('batalkan dan buat ulang: uang, stok, poin, dan nilai order tidak hilang atau terhitung dua kali', async () => {
    const old = '9b7d0a11-1111-4222-8333-444455556666', id = await replacementId(old), today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    await office().saveStockItem({ kind: 'material', name: 'Cairan', unit: 'ml', minimum: 0, active: true }, 'cairan'); await office().moveStock('cairan', 100, 'restock', 'Beli', 'isi'); await office().saveRecipe('clean', [{ stockId: 'cairan', quantity: 20 }]);
    await office().savePointSettings({ active: true, spend: 10000, value: 500 }); await order('awal'); await close('awal'); await office().earnPoints('awal');
    await order(old, { points: 4, discountInput: { kind: 'fixed', value: 2000, label: 'Tukar 4 poin', promotionId: '' }, initialPayment: 50000, tendered: 50000, workers: [''] }, 'kasir'); await office('kasir').followUp(old);
    const stock = async () => (await office().listStock()).find((entry) => entry.id === 'cairan')!.quantity; expect(await stock()).toBe(60);
    // Masih ada uang di order: tidak bisa dibatalkan lewat jalur ini. Kasir tidak pernah bisa.
    await expect(shop().cancelPosOrder(old, 'Salah barang', true)).rejects.toThrow('Kembalikan'); await expect(shop('kasir').cancelPosOrder(old, 'Salah barang', true)).rejects.toThrow('pemilik');
    await shop().recordPosPayment(old, { kind: 'refund', amount: 50000, method: 'qris', tendered: 50000, reason: 'Salah barang', refId: '' }, 'kembali');
    await shop().cancelPosOrder(old, recreateReason('Salah barang', id), true);
    // Berhenti di tengah lalu dilanjutkan dari perangkat lain: pengembalian diulang tanpa efek ganda.
    expect(await shop().findPosOrder(id)).toBeNull(); await office().restoreOrder(old); await office().restoreOrder(old);
    expect(await stock()).toBe(100); expect(await office().getPoints('alya')).toMatchObject({ balance: 10, redeemed: 0 });
    const saved = await shop().getPosOrder(old), next = { notes: recreateNotes(saved), lines: [{ ...base.lines[0]!, id: 'baru', quantity: 1 }], initialPayment: 50000, tendered: 50000, workers: [''] };
    const both = await Promise.allSettled([order(id, next), order(id, next)]); expect(both.some((entry) => entry.status === 'fulfilled')).toBe(true); await order(id, next); await office().followUp(id); await office().followUp(id);
    const made = (await shop().findPosOrder(id))!; expect(made).toMatchObject({ total: 50000, paid: 50000, balance: 0, version: 1, notes: 'Pengganti order ' + saved.number }); expect(await stock()).toBe(80);
    const report = await shop().getPosReport(today, today); expect(report).toMatchObject({ orderCount: 2, orderValue: 150000, receipts: 200000, refunds: 50000, net: 150000 });
    expect((await shop().listPosEvents(old)).find((entry) => entry.kind === 'cancel')!.reason).toContain(id.slice(0, 8).toUpperCase());
  });
  describe('simpan ulang dan perangkat bersamaan', () => {
    const raced = async (jobs: Promise<unknown>[]) => (await Promise.allSettled(jobs)).map((entry) => entry.status === 'fulfilled' ? '' : String(entry.reason?.message));
    it('ID yang sama dengan isi berbeda ditolak, isi yang sama tetap aman diulang', async () => {
      await shop().openPosShift({ outletId: 'outlet', openingCash: 1000, notes: '' }, 'laci'); await shop().openPosShift({ outletId: 'outlet', openingCash: 1000, notes: '' }, 'laci');
      await expect(shop().openPosShift({ outletId: 'outlet', openingCash: 2000, notes: '' }, 'laci')).rejects.toThrow('sudah tersimpan');
      const part = { initialPayment: 40000, tendered: 40000 };
      await order('ulang', part); await order('ulang', part);
      for (const change of [{ ...part, lines: [{ ...base.lines[0]!, quantity: 5 }] }, { initialPayment: 50000, tendered: 50000 }, { ...part, method: 'transfer' as const }, { ...part, notes: 'lain' }])
        await expect(order('ulang', change)).rejects.toThrow('sudah tersimpan');
      const pay = { kind: 'payment' as const, amount: 10000, method: 'qris' as const, tendered: 10000, reason: '', refId: '' };
      await shop().recordPosPayment('ulang', pay, 'bayar'); await shop().recordPosPayment('ulang', pay, 'bayar');
      await expect(shop().recordPosPayment('ulang', { ...pay, amount: 30000, tendered: 30000 }, 'bayar')).rejects.toThrow('sudah tercatat');
      // Order yang sudah bergerak maju tetap dikenali sebagai order yang sama.
      await order('ulang', part);
      const now = (await shop().getPosOrder('ulang')), edit = { dueAt: now.dueAt, notes: 'satu', deliveryAddress: '' };
      await shop().editPosOrder('ulang', edit, now.version, 'ubah'); await shop().editPosOrder('ulang', edit, now.version, 'ubah');
      await expect(shop().editPosOrder('ulang', { ...edit, notes: 'dua' }, now.version, 'ubah')).rejects.toThrow('sudah tersimpan');
      const cost = { description: 'Sabun', amount: 5000, method: 'qris' as const, outletId: 'outlet' };
      await shop().recordPosExpense(cost, 'biaya'); await shop().recordPosExpense(cost, 'biaya');
      await expect(shop().recordPosExpense({ ...cost, amount: 9000 }, 'biaya')).rejects.toThrow('sudah tercatat');
      expect(await shop().getPosOrder('ulang')).toMatchObject({ total: 100000, paid: 50000, notes: 'satu' });
    });
    it('dua kasir menerima tunai di laci yang sama: keduanya tersimpan', async () => {
      await shop().openPosShift({ outletId: 'outlet', openingCash: 0, notes: '' }, 'laci');
      expect(await raced([order('a', { method: 'tunai' }), order('b', { method: 'tunai' }, 'kasir')])).toEqual(['', '']);
      expect((await shop().getOpenShift('outlet'))!.expectedCash).toBe(200000);
    });
    it('yang kalah cepat mendapat alasan sebenarnya, dan status tidak tercatat dua kali', async () => {
      await order('balap', { initialPayment: 0, tendered: 0 });
      const pay = { kind: 'payment' as const, amount: 100000, method: 'qris' as const, tendered: 100000, reason: '', refId: '' };
      expect((await raced([shop().recordPosPayment('balap', pay, 'p1'), shop().recordPosPayment('balap', pay, 'p2')])).sort()).toEqual(['', 'Pembayaran atau pengembalian melebihi saldo order.']);
      expect((await raced([shop().setPosStatus('balap', 'done'), shop().setPosStatus('balap', 'done')])).filter(Boolean)).toEqual(['Status order ini sudah diubah dari perangkat lain.']);
      expect((await raced([shop().collectPosOrder('balap'), shop().collectPosOrder('balap')])).filter(Boolean)).toEqual(['Order sudah ditutup.']);
      expect((await shop().listPosEvents('balap')).filter((entry) => entry.kind === 'status')).toHaveLength(1);
    });
    it('batal atau ambil yang terputus dikenali lagi saat order dibuka', async () => {
      const back = office(); await back.saveStockItem({ kind: 'material', name: 'Cairan', unit: 'ml', minimum: 0, active: true }, 'cairan'); await back.saveRecipe('clean', [{ stockId: 'cairan', quantity: 10 }]);
      const unsettled = async (id: string, uid = 'owner') => office(uid).unsettled(await shop().getPosOrder(id));
      await order('batal', { initialPayment: 0, tendered: 0, workers: [''] }); await back.followUp('batal'); expect(await unsettled('batal')).toBe('');
      await shop().cancelPosOrder('batal', 'salah'); expect(await unsettled('batal')).toBe('cancel'); expect(await unsettled('batal', 'kasir')).toBe('');
      await back.restoreOrder('batal'); expect(await unsettled('batal')).toBe('');
      await order('lama'); await close('lama');
      await back.savePointSettings({ active: true, spend: 10000, value: 500 }); expect(await unsettled('lama')).toBe('');
      await order('satu'); await close('satu'); await back.earnPoints('satu');
      // Diambil sebelum program poin berjalan: tidak ditagih. Sesudahnya: ditagih sampai masuk.
      expect(await unsettled('lama')).toBe('');
      await order('dua'); await close('dua'); expect(await unsettled('dua', 'kasir')).toBe('collect');
      await office('kasir').earnPoints('dua'); expect(await unsettled('dua')).toBe('');
    });
    it('daftar belum lunas tidak memuat order yang sudah diambil lalu direfund', async () => {
      await order('utang', { initialPayment: 0, tendered: 0 }); await order('refund'); await close('refund');
      await shop().recordPosPayment('refund', { kind: 'refund', amount: 40000, method: 'qris', tendered: 40000, reason: 'x', refId: '' }, 'r');
      expect((await shop().listPosOrders({ unpaid: true })).rows.map((entry) => entry.id)).toEqual(['utang']);
    });
  });
});
