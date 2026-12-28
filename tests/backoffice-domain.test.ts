import { describe, expect, it } from 'vitest';
import { isLow, payrollLockable, payrollOpensAt, slipTotal } from '../src/domain/backoffice';
import type { StockItem } from '../src/domain/backoffice';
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
it('stok menipis saat menyentuh batas, kecuali yang nonaktif', () => {
  const item = { quantity: 5, minimum: 5, active: true } as StockItem;
  expect([isLow(item), isLow({ ...item, quantity: 6 }), isLow({ ...item, active: false })]).toEqual([true, false, false]);
});
