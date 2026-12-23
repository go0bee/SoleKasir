import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { seed } from './fixture';
import { createJoinOperations, createStaffAccessOperations } from '../src/data/staff-access';
let env: RulesTestEnvironment;
const M = 'stores/main/', T = 'a'.repeat(64), U = 'b'.repeat(64), X = 'stores/business-x/';
const ts = () => serverTimestamp(), hours = (n: number) => Timestamp.fromMillis(Date.now() + n * 3600000);
const db = (uid: string, claims: Record<string, unknown> = { email: uid + '@x.id', email_verified: false }) => env.authenticatedContext(uid, claims).firestore() as unknown as Firestore;
const admin = (job: (d: Firestore) => Promise<unknown>) => env.withSecurityRulesDisabled(async (c) => { await job(c.firestore() as unknown as Firestore); });
const office = (uid = 'owner') => createStaffAccessOperations({ db: db(uid), storeId: 'main', uid, role: uid === 'owner' ? 'owner' : 'kasir' });
const guest = (uid: string) => createJoinOperations({ db: db(uid), uid, contact: uid + '@x.id', verified: false });
const invite = (extra: object = {}) => ({ name: 'Rani', employeeId: '', storeName: 'SoleKasir', status: 'open', claimedBy: '', claimedContact: '', claimedVerified: false, claimedAt: null, createdAt: ts(), createdBy: 'owner', expiresAt: hours(23), ...extra });
interface Change { invite?: object; member?: object; account?: object; skip?: ('invite' | 'member' | 'account')[]; store?: string; token?: string; claims?: Record<string, unknown>; }
/** Klien yang dimodifikasi: menulis klaim langsung tanpa pemeriksaan aplikasi. */
function claim(uid: string, change: Change = {}) {
  const d = db(uid, change.claims), root = change.store || M, token = change.token || T, b = writeBatch(d), skip = change.skip || [];
  if (!skip.includes('invite')) b.update(doc(d, root + 'posStaffInvites/' + token), { status: 'claimed', claimedBy: uid, claimedContact: uid + '@x.id', claimedVerified: false, claimedAt: ts(), ...change.invite });
  if (!skip.includes('member')) b.set(doc(d, root + 'members/' + uid), { role: 'kasir', name: 'Rani', active: false, inviteId: token, ...change.member });
  if (!skip.includes('account')) b.set(doc(d, 'accounts/' + uid), { storeId: root.split('/')[1], ...change.account });
  return b.commit();
}
const open = (d = db('owner'), token = T, extra: object = {}) => setDoc(doc(d, M + 'posStaffInvites/' + token), invite(extra));
beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-solekasir-staff', firestore: { host: '127.0.0.1', port: 8181, rules: readFileSync('firestore.rules', 'utf8') } }); }, 60000);
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await seed(env);
  await admin(async (d) => {
    await setDoc(doc(d, X + 'settings/general'), { name: 'Toko X' });
    await setDoc(doc(d, X + 'subscription/access'), { status: 'active', expiresAt: hours(100) });
    await setDoc(doc(d, X + 'members/xowner'), { role: 'owner', name: 'X', active: true });
    await setDoc(doc(d, 'accounts/xowner'), { storeId: 'business-x' });
    await setDoc(doc(d, X + 'posStaffInvites/' + U), invite({ storeName: 'Toko X', createdBy: 'xowner', createdAt: Timestamp.now() }));
  });
});
describe('undangan', () => {
  it('hanya pemilik toko itu yang membuat, melihat daftar, dan mencabut', async () => {
    for (const uid of ['kasir', 'inactive', 'outsider', 'xowner']) { await assertFails(open(db(uid), T, { createdBy: uid })); await assertFails(getDocs(collection(db(uid), M + 'posStaffInvites'))); }
    await assertFails(setDoc(doc(db('owner'), X + 'posStaffInvites/' + T), invite({ storeName: 'Toko X' })));
    await assertSucceeds(open()); await assertSucceeds(getDocs(collection(db('owner'), M + 'posStaffInvites')));
    for (const uid of ['kasir', 'outsider', 'xowner']) await assertFails(updateDoc(doc(db(uid), M + 'posStaffInvites/' + T), { status: 'revoked' }));
    await assertFails(deleteDoc(doc(db('owner'), M + 'posStaffInvites/' + T)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore() as unknown as Firestore, M + 'posStaffInvites/' + T)));
    await assertSucceeds(getDoc(doc(db('rani'), M + 'posStaffInvites/' + T)));
  });
  it('bentuk palsu ditolak', async () => {
    for (const extra of [{ role: 'owner' }, { status: 'claimed' }, { claimedBy: 'rani' }, { claimedVerified: true }, { storeName: 'Bank' }, { createdBy: 'lain' }, { name: '' }, { name: 'a'.repeat(161) }, { employeeId: 'tidak-ada' }, { expiresAt: hours(25) }, { expiresAt: hours(-1) }, { createdAt: hours(-5) }]) await assertFails(open(db('owner'), T, extra));
    await assertFails(open(db('owner'), 'pendek')); await assertFails(open(db('owner'), 'A'.repeat(64)));
    await assertSucceeds(open()); await assertFails(open()); await assertFails(updateDoc(doc(db('owner'), M + 'posStaffInvites/' + T), { expiresAt: hours(23.5) })); await assertFails(updateDoc(doc(db('owner'), M + 'posStaffInvites/' + T), { status: 'approved' }));
  });
  it('kedaluwarsa dan dicabut tidak bisa dibaca maupun diklaim', async () => {
    await admin((d) => setDoc(doc(d, M + 'posStaffInvites/' + T), invite({ expiresAt: hours(-0.01) })));
    await assertFails(getDoc(doc(db('rani'), M + 'posStaffInvites/' + T))); await assertFails(claim('rani')); expect(await guest('rani').readInvite('main', T)).toBeNull();
    const token = await office().createInvite('Rani'); await office().revokeInvite(token);
    await assertFails(getDoc(doc(db('rani'), M + 'posStaffInvites/' + token))); await assertFails(claim('rani', { token })); await expect(guest('rani').join('main', token)).rejects.toThrow('tidak berlaku');
    await assertFails(updateDoc(doc(db('owner'), M + 'posStaffInvites/' + token), { status: 'open' }));
    expect((await getDoc(doc(db('rani'), 'accounts/rani'))).exists()).toBe(false);
  });
  it('dua orang mengklaim bersamaan: tepat satu berhasil', async () => {
    const token = await office().createInvite('Rani'), people = ['r1', 'r2', 'r3'];
    const result = await Promise.allSettled(people.map((uid) => guest(uid).join('main', token)));
    expect(result.filter((entry) => entry.status === 'fulfilled')).toHaveLength(1);
    const [used] = await office().listInvites(), joined = (await office().listMembers()).filter((entry) => entry.inviteId === token);
    expect(joined).toHaveLength(1); expect(joined[0]).toMatchObject({ id: used!.claimedBy, role: 'kasir', active: false });
    for (const uid of people.filter((entry) => entry !== used!.claimedBy)) expect((await getDoc(doc(db(uid), 'accounts/' + uid))).exists()).toBe(false);
  });
});
describe('klaim', () => {
  it('klien yang dimodifikasi tidak bisa naik peran, melewati persetujuan, atau memalsukan kontak', async () => {
    await open();
    for (const member of [{ role: 'owner' }, { active: true }, { name: 'Lain' }, { inviteId: U }, { extra: 1 }]) await assertFails(claim('rani', { member }));
    for (const change of [{ claimedContact: 'bos@x.id' }, { claimedVerified: true }, { claimedBy: 'owner' }, { claimedAt: hours(-1) }, { name: 'Lain' }, { status: 'approved' }, { expiresAt: hours(90) }, { extra: 1 }]) await assertFails(claim('rani', { invite: change }));
    for (const account of [{ storeId: 'business-x' }, { role: 'owner' }]) await assertFails(claim('rani', { account }));
    for (const skip of ['invite', 'member', 'account'] as const) await assertFails(claim('rani', { skip: [skip] }));
    for (const skip of [['invite', 'member'], ['invite', 'account'], ['member', 'account']] as const) await assertFails(claim('rani', { skip: [...skip] }));
    await assertFails(claim('rani', { claims: {}, invite: { claimedContact: '', claimedVerified: true } }));
    await assertFails(claim('rani', { store: X })); await assertFails(claim('rani', { token: U }));
    await assertSucceeds(claim('rani')); await assertFails(claim('budi')); await assertFails(claim('rani'));
  });
  it('kontak terverifikasi dan nomor telepon diambil dari token masuk', async () => {
    await open(); await assertFails(claim('rani', { claims: { email: 'rani@x.id', email_verified: true } }));
    await assertSucceeds(claim('rani', { claims: { email: 'rani@x.id', email_verified: true }, invite: { claimedVerified: true } }));
    const phone = await office().createInvite('Tono'), claims = { phone_number: '+6281234567890' };
    await assertFails(claim('tono', { token: phone, claims, member: { name: 'Tono' } }));
    await assertSucceeds(claim('tono', { token: phone, claims, member: { name: 'Tono' }, invite: { claimedContact: '+6281234567890', claimedVerified: true } }));
  });
  it('akun orang lain tidak bisa dipindahkan', async () => {
    await open(); const d = db('rani'), b = writeBatch(d);
    b.update(doc(d, M + 'posStaffInvites/' + T), { status: 'claimed', claimedBy: 'xowner', claimedContact: 'rani@x.id', claimedVerified: false, claimedAt: ts() }); b.set(doc(d, M + 'members/xowner'), { role: 'kasir', name: 'Rani', active: false, inviteId: T }); b.set(doc(d, 'accounts/xowner'), { storeId: 'main' });
    await assertFails(b.commit());
    for (const uid of ['rani', 'owner', 'kasir']) for (const target of ['xowner', 'budi']) { await assertFails(setDoc(doc(db(uid), 'accounts/' + target), { storeId: 'main' })); await assertFails(getDoc(doc(db(uid), 'accounts/' + target))); }
    await assertFails(deleteDoc(doc(db('xowner'), 'accounts/xowner'))); await assertFails(setDoc(doc(db('rani'), 'accounts/rani'), { storeId: 'main' }));
  });
  it('pengelola, pemilik, pemohon usaha, dan anggota lama ditolak; pemohon yang ditolak boleh', async () => {
    await admin(async (d) => { for (const uid of ['boss', 'exboss']) await setDoc(doc(d, 'platformAdmins/' + uid), { active: uid === 'boss' }); for (const [uid, status] of [['wait', 'pending'], ['ok', 'approved'], ['no', 'rejected']] as const) await setDoc(doc(d, 'applications/' + uid), { status }); });
    await admin(async (d) => { await setDoc(doc(d, 'stores/business-y/members/yowner'), { role: 'owner', name: 'Y', active: false }); await setDoc(doc(d, 'accounts/yowner'), { storeId: 'business-y' }); });
    await open(); for (const uid of ['yowner', 'boss', 'exboss', 'wait', 'ok', 'xowner', 'owner', 'kasir', 'inactive']) await assertFails(claim(uid));
    for (const uid of ['owner', 'kasir', 'inactive']) await assertFails(claim(uid, { store: X, token: U }));
    await expect(guest('boss').join('main', T)).rejects.toThrow('pengelola'); await expect(guest('wait').join('main', T)).rejects.toThrow('mendaftarkan usaha'); await expect(guest('xowner').join('main', T)).rejects.toThrow('pemilik toko');
    await assertSucceeds(claim('no'));
  });
  it('toko yang ditangguhkan atau habis masa: undangan tidak bisa dibuat, dibaca, atau diklaim', async () => {
    for (const change of [{ status: 'suspended' }, { status: 'active', expiresAt: hours(-1) }]) {
      await admin((d) => updateDoc(doc(d, X + 'subscription/access'), change));
      await assertFails(claim('rani', { store: X, token: U })); await assertFails(getDoc(doc(db('rani'), X + 'posStaffInvites/' + U)));
      await assertFails(setDoc(doc(db('xowner'), X + 'posStaffInvites/' + T), invite({ storeName: 'Toko X', createdBy: 'xowner' })));
    }
  });
});
describe('persetujuan', () => {
  it('alur penuh: gabung, disetujui, dinonaktifkan, diaktifkan lagi', async () => {
    const token = await office().createInvite('Rani'), rani = db('rani'), data = () => getDoc(doc(rani, M + 'settings/general'));
    expect(await guest('rani').readInvite('main', token)).toMatchObject({ name: 'Rani', storeName: 'SoleKasir' });
    await guest('rani').join('main', token); await guest('rani').join('main', token); await assertFails(data()); await assertFails(getDocs(collection(rani, M + 'members')));
    await assertFails(updateDoc(doc(rani, M + 'members/rani'), { active: true })); await assertFails(updateDoc(doc(db('kasir'), M + 'members/rani'), { active: true })); await assertFails(updateDoc(doc(db('xowner'), M + 'members/rani'), { active: true }));
    await office().setActive('rani', true); await assertSucceeds(data()); expect((await office().listInvites())[0]!.status).toBe('approved');
    await assertFails(getDocs(collection(rani, M + 'members'))); await assertFails(getDocs(collection(rani, M + 'posStaffInvites'))); await assertFails(updateDoc(doc(rani, M + 'members/rani'), { role: 'owner' })); await assertFails(updateDoc(doc(rani, M + 'members/kasir'), { active: false })); await assertFails(getDoc(doc(rani, M + 'members/kasir')));
    await office().setActive('rani', false); await assertFails(data()); await office().setActive('rani', true); await assertSucceeds(data());
  });
  it('pemilik hanya mengubah aktif pada kasir, termasuk anggota lama tanpa inviteId', async () => {
    const d = db('owner');
    for (const change of [{ role: 'owner' }, { name: 'Lain' }, { active: 'ya' }, { active: false, extra: 1 }, { inviteId: T }]) await assertFails(updateDoc(doc(d, M + 'members/kasir'), change));
    await assertFails(updateDoc(doc(d, M + 'members/owner'), { active: false })); await assertFails(updateDoc(doc(d, M + 'members/inactive'), { active: true })); await assertFails(deleteDoc(doc(d, M + 'members/kasir'))); await assertFails(setDoc(doc(d, M + 'members/baru'), { role: 'kasir', name: 'Baru', active: true })); await assertFails(updateDoc(doc(d, X + 'members/xowner'), { active: false }));
    await office().setActive('kasir', false); await assertFails(getDoc(doc(db('kasir'), M + 'settings/general'))); await office().setActive('kasir', true); await assertSucceeds(getDoc(doc(db('kasir'), M + 'settings/general')));
    await assertFails(setDoc(doc(d, 'platformAdmins/owner'), { active: true })); await expect(office('kasir').createInvite('X')).rejects.toThrow('pemilik');
  });
  it('menolak orang yang salah menutup undangan tanpa memberi akses; setuju palsu ditolak', async () => {
    const token = await office().createInvite('Rani'); await guest('asing').join('main', token);
    await assertFails(updateDoc(doc(db('owner'), M + 'posStaffInvites/' + token), { status: 'approved' })); await assertFails(updateDoc(doc(db('asing'), M + 'posStaffInvites/' + token), { status: 'approved' })); await assertFails(updateDoc(doc(db('owner'), M + 'posStaffInvites/' + token), { claimedContact: 'x' }));
    await office().rejectInvite(token); await assertFails(getDoc(doc(db('asing'), M + 'settings/general'))); await assertFails(claim('rani', { token }));
  });
  it('pindah toko hanya setelah dinonaktifkan', async () => {
    const token = await office().createInvite('Rani'); await guest('rani').join('main', token); await office().setActive('rani', true);
    const move = () => claim('rani', { store: X, token: U });
    await assertFails(move()); await expect(guest('rani').join('business-x', U)).rejects.toThrow('masih aktif'); await office().setActive('rani', false); await assertFails(updateDoc(doc(db('rani'), 'accounts/rani'), { storeId: 'business-x' })); await assertSucceeds(move());
    expect((await getDoc(doc(db('rani'), 'accounts/rani'))).data()).toEqual({ storeId: 'business-x' }); await assertFails(getDoc(doc(db('rani'), X + 'settings/general')));
  });
});
