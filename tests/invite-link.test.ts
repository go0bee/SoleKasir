import { beforeEach, expect, it, vi } from 'vitest'
import { accessState } from '../src/domain/staff-access'
import type { StaffInvite, StaffMember } from '../src/domain/staff-access'
import { isToken, randomToken } from '../src/lib/token'
const T = 'a'.repeat(64)
const load = async () => { vi.resetModules(); return import('../src/lib/invite-link') }
beforeEach(() => { const box = new Map<string, string>(); vi.stubGlobal('sessionStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) }) })
it('token acak 64 heksadesimal dan tidak berulang', () => { const list = Array.from({ length: 50 }, randomToken); expect(list.every(isToken)).toBe(true); expect(new Set(list).size).toBe(50) })
it('hanya menerima toko dan token berbentuk sah', async () => {
  const { parseInvite } = await load(); expect(parseInvite('business-x', T)).toEqual({ store: 'business-x', token: T })
  for (const [store, token] of [['//evil.test', T], ['https://evil.test', T], ['../accounts', T], ['a/b', T], ['', T], ['main', 'x'], ['main', T + 'a'], ['main', T.toUpperCase()], [undefined, undefined], [['main'], T]]) expect(parseInvite(store, token)).toBeNull()
})
it('tujuan setelah masuk selalu alamat tetap, walau penyimpanan dirusak', async () => {
  const guest = { member: null, accessState: 'unassigned', platformAdmin: false }
  let m = await load(); expect(m.homePath(guest)).toBe('/pending'); m.saveInvite({ store: 'main', token: T }); expect(m.homePath(guest)).toBe('/join')
  expect(m.homePath({ member: {}, accessState: 'active', platformAdmin: true })).toBe('/app'); expect(m.homePath({ ...guest, platformAdmin: true })).toBe('/admin/subscriptions')
  m = await load(); expect(m.readInvite()).toEqual({ store: 'main', token: T }); m.clearInvite(); expect(m.homePath(guest)).toBe('/pending')
  for (const value of ['{"store":"//evil.test","token":"' + T + '"}', '"https://evil.test"', '{', '[]']) { sessionStorage.setItem('solekasir:undangan', value); m = await load(); expect(m.homePath(guest)).toBe('/pending') }
})
it('membedakan menunggu, ditolak, nonaktif, dan anggota lama tanpa undangan', () => {
  const member = (extra: object) => ({ id: 'u', role: 'kasir', name: 'R', active: false, inviteId: T, ...extra }) as StaffMember, invite = (status: string) => [{ id: T, status }] as StaffInvite[]
  expect(accessState(member({}), invite('claimed'))).toBe('waiting'); expect(accessState(member({}), invite('rejected'))).toBe('rejected'); expect(accessState(member({}), invite('approved'))).toBe('inactive'); expect(accessState(member({ active: true }), invite('claimed'))).toBe('active'); expect(accessState(member({ inviteId: undefined }), [])).toBe('inactive')
})
