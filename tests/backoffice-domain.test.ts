import { describe, expect, it } from 'vitest';
import { isLow, memberDiscount, pointDiscount, pointsUsable, payrollLockable, payrollOpensAt, slipTotal } from '../src/domain/backoffice';
import type { CustomerMembership, StockItem } from '../src/domain/backoffice';
describe('gaji', () => {
  it('menjumlah pokok, komisi, dan penyesuaian', () => {
    expect(slipTotal({ employeeId: 'a', name: 'A', base: 1000000, items: 3, work: 170001, commission: 32000, bonus: 10000, absence: 1000, damage: 2000, advance: 50000 })).toBe(989000);
  });
  it('gaji baru bisa dikunci pukul 00.00 WIB tanggal 1 bulan berikutnya, termasuk pergantian tahun', () => {
    expect(new Date(payrollOpensAt('2026-12')).toISOString()).toBe('2026-12-31T17:00:00.000Z');
    expect(payrollLockable('2026-12', Date.parse('2026-12-31T16:59:59Z'))).toBe(false);
    expect(payrollLockable('2026-12', Date.parse('2026-12-31T17:00:00Z'))).toBe(true);
    expect(payrollLockable('2026-11', Date.parse('2026-12-23T00:00:00Z'))).toBe(true);
  });
});
describe('member dan poin', () => {
  const rules = { active: true, spend: 10000, value: 300 };
  it('poin yang ditukar tidak melebihi saldo maupun belanja', () => {
    expect(pointsUsable(50, 10000, rules)).toBe(33);
    expect(pointsUsable(5, 10000, rules)).toBe(5);
    expect(pointsUsable(5, 10000, { ...rules, active: false })).toBe(0);
    expect(pointDiscount(4, rules)).toMatchObject({ kind: 'fixed', value: 1200, points: 4 });
  });
  it('potongan member nominal berhenti di nilai belanja', () => {
    const member = { planName: 'Bulanan', kind: 'fixed', value: 20000 } as CustomerMembership;
    expect(memberDiscount(member, 15000)).toMatchObject({ value: 15000, member: true });
    expect(memberDiscount({ ...member, kind: 'percent', value: 10 }, 5)).toMatchObject({ kind: 'percent', value: 10 });
  });
});
it('stok menipis saat menyentuh batas, kecuali yang nonaktif', () => {
  const item = { quantity: 5, minimum: 5, active: true } as StockItem;
  expect([isLow(item), isLow({ ...item, quantity: 6 }), isLow({ ...item, active: false })]).toEqual([true, false, false]);
});
