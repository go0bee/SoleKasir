import { describe, expect, it } from 'vitest';
import type { OrderLine } from '../src/domain/commerce';
import { buildSlips, missedWork, payrollLockable, payrollOpensAt, pointDiscount, pointsEarned, pointsRevoked, pointsUsable, productLineId, slipTotal, stockUsage, validateSlips } from '../src/domain/backoffice';
import type { Employee, Work } from '../src/domain/backoffice';
const employee = (id: string, active = true): Employee => ({ id, name: id, phone: '', roles: ['teknisi'], outletId: '', active });
const work = (employeeId: string, quantity: number, amount: number) => ({ employeeId, quantity, amount }) as Work;
const line = (value: Partial<OrderLine>): OrderLine => ({ id: 'a', kind: 'service', name: 'Sepatu', quantity: 1, serviceIds: [], serviceNames: [], unitPrice: 0, unitCost: 0, notes: '', ...value });
describe('gaji', () => {
  it('menjumlah gaji pokok, komisi per barang, dan persen, lalu mempertahankan penyesuaian', () => {
    const slips = buildSlips([employee('a'), employee('b', false)], { a: { base: 1000000, perItem: 5000, percent: 10 } }, [work('a', 2, 120001), work('a', 1, 50000)], [{ employeeId: 'a', advance: 50000, bonus: 10000, absence: 0, damage: 0 } as never]);
    expect(slips).toHaveLength(1);
    expect(slips[0]).toMatchObject({ items: 3, work: 170001, commission: 15000 + 17000, total: 1000000 + 32000 + 10000 - 50000 });
    expect(validateSlips(slips)).toBe(992000);
  });
  it('menolak potongan melebihi gaji dan total yang tidak cocok', () => {
    const [slip] = buildSlips([employee('a')], {}, []);
    const over = { ...slip!, advance: 1 };
    expect(() => validateSlips([{ ...over, total: slipTotal(over) }])).toThrow('Potongan');
    expect(() => validateSlips([{ ...slip!, total: 5 }])).toThrow('cocok');
  });
  it('karyawan nonaktif tetap dibayar bila punya pekerjaan selesai', () => {
    expect(buildSlips([employee('b', false)], {}, [work('b', 1, 1)])).toHaveLength(1);
  });
  it('gaji baru bisa dikunci pukul 00.00 WIB tanggal 1 bulan berikutnya, termasuk pergantian tahun', () => {
    expect(new Date(payrollOpensAt('2026-12')).toISOString()).toBe('2026-12-31T17:00:00.000Z');
    expect(payrollLockable('2026-12', Date.parse('2026-12-31T16:59:59Z'))).toBe(false);
    expect(payrollLockable('2026-12', Date.parse('2026-12-31T17:00:00Z'))).toBe(true);
    expect(payrollLockable('2026-11', Date.parse('2026-12-23T00:00:00Z'))).toBe(true);
  });
  it('menemukan pekerjaan yang selesai tetapi tidak masuk slip terkunci', () => {
    const slips = buildSlips([employee('a')], {}, [work('a', 2, 100000)]);
    const named = { ...work('b', 1, 30000), employeeName: 'Budi' } as Work;
    expect(missedWork(slips, [work('a', 2, 100000)])).toEqual([]);
    expect(missedWork(slips, [work('a', 2, 100000), work('a', 1, 50000), named])).toEqual([{ employeeId: 'a', name: 'a', items: 1, work: 50000 }, { employeeId: 'b', name: 'Budi', items: 1, work: 30000 }]);
  });
});
describe('stok dan poin', () => {
  it('menghitung bahan dari resep dan produk dari ID baris', () => {
    const usage = stockUsage([line({ serviceIds: ['clean', 'repair'], quantity: 3 }), line({ id: productLineId('sabun', 1), kind: 'product', quantity: 2 }), line({ id: 'lama', kind: 'product' })], { clean: [{ stockId: 'cairan', quantity: 20 }], repair: [{ stockId: 'cairan', quantity: 5 }] });
    expect([...usage]).toEqual([['cairan', 75], ['sabun', 2]]);
  });
  it('membatasi poin pada saldo dan subtotal', () => {
    const rate = { active: true, spend: 10000, value: 100 };
    expect(pointsEarned(59999, rate)).toBe(5);
    expect(pointsUsable(1000, 5050, rate)).toBe(50);
    expect(pointsUsable(10, 5050, rate)).toBe(10);
    expect(pointsUsable(10, 5050, { ...rate, active: false })).toBe(0);
    expect(pointDiscount(50, rate)).toMatchObject({ kind: 'fixed', value: 5000 });
  });
  it('refund menarik poin sebanding, tidak lebih dari yang didapat', () => {
    expect(pointsRevoked(10, 100000, 100000, 75000)).toBe(3);
    expect(pointsRevoked(10, 100000, 75000, 0)).toBe(7);
    expect(pointsRevoked(0, 100000, 100000, 0)).toBe(0);
    expect(pointsRevoked(10, 0, 0, 0)).toBe(0);
  });
});
