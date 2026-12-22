import { describe, expect, it } from 'vitest';
import type { OrderLine } from '../src/domain/commerce';
import { buildSlips, pointDiscount, pointsEarned, pointsUsable, productLineId, slipTotal, stockUsage, validateSlips } from '../src/domain/backoffice';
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
});
