import { describe,it,expect } from 'vitest'
import { totals,cash,normalizePhone,canCollect,dayRange,dateKey,csv,paymentDelta } from '../src/domain/business'
import { defaultSettings, settingsLimits, settingsTooLong } from '../src/domain/business'
import { posMessage } from '../src/domain/commerce'
import type { PosOrder } from '../src/domain/commerce'
import { invoiceFingerprint } from '../src/domain/invoices'
import type { InvoiceSnapshot } from '../src/domain/invoices'
import { Timestamp } from 'firebase/firestore'
describe('Tagihan dan pembayaran rupiah',()=>{
 it('memisahkan nilai order, DP, pelunasan dan kembalian',()=>{const dp=totals([{price:60000},{price:35000}],5000,30000);expect(dp).toEqual({subtotal:95000,discount:5000,total:90000,paid:30000,balance:60000});expect(totals([{price:90000}],0,90000).balance).toBe(0);expect(cash(60000,'tunai',100000)).toEqual({tendered:100000,change:40000})})
 it('menolak rupiah pecahan, diskon berlebih, pembayaran berlebih dan uang tunai kurang',()=>{expect(()=>totals([{price:1.5}],0)).toThrow();expect(()=>totals([{price:100}],101)).toThrow();expect(()=>totals([{price:100}],0,101)).toThrow();expect(()=>cash(100,'tunai',99)).toThrow();expect(()=>totals([{price:100}],-1)).toThrow()})
 it('refund dan pembatalan pembayaran mengurangi pembayaran bersih',()=>{expect(paymentDelta({kind:'refund',amount:20000})).toBe(-20000);expect(paymentDelta({kind:'void',amount:10000})).toBe(-10000)})
 it('pengambilan sekaligus mensyaratkan lunas dan siap',()=>{expect(canCollect({allReady:true,balance:0,cancelled:false,collected:false})).toBe(true);expect(canCollect({allReady:true,balance:100,cancelled:false,collected:false})).toBe(false);expect(canCollect({allReady:false,balance:0,cancelled:false,collected:false})).toBe(false)})
 it('tanggal dan CSV aman, nomor Indonesia dinormalisasi',()=>{expect(normalizePhone('+62 812-3456-7890')).toBe('6281234567890');expect(normalizePhone('081234567890')).toBe('6281234567890');expect(()=>normalizePhone('123')).toThrow();expect(dayRange('2026-10-11').start.toDate().toISOString()).toBe('2026-10-10T17:00:00.000Z');expect(dateKey(Date.parse('2026-10-10T17:00:00Z'))).toBe('2026-10-11');expect(csv([['=cmd','"a"']])).toContain("'=cmd")})
})
it('perubahan invoice tidak bergantung urutan key Firestore, tetapi mendeteksi tagihan baru',()=>{
 const s:InvoiceSnapshot={store:{name:'Toko',address:'',phone:'',hours:'',terms:''},number:'SK-TEST',date:Timestamp.fromMillis(1000),customerName:'Alya',items:[{description:'Nike',color:'Putih',serviceName:'Clean',price:60000,dueAt:Timestamp.fromMillis(2000)}],subtotal:60000,discount:0,total:60000,paid:30000,balance:30000,cancelled:false,collected:false}
 const reordered={...s,store:{terms:'',hours:'',phone:'',address:'',name:'Toko'},items:[{dueAt:Timestamp.fromMillis(2000),price:60000,serviceName:'Clean',color:'Putih',description:'Nike'}]}
 expect(invoiceFingerprint(reordered)).toBe(invoiceFingerprint(s))
 expect(invoiceFingerprint({...s,paid:60000,balance:0})).not.toBe(invoiceFingerprint(s))
})
describe('pesan WhatsApp',()=>{
 const order={customerName:'Alya',number:'POS-1',dueAt:Timestamp.fromMillis(Date.parse('2026-12-24T10:00:00Z')),total:90000,balance:60000} as PosOrder
 const isi=(text:string,change:Partial<PosOrder>={},link='')=>posMessage({...order,...change},{...defaultSettings,name:'Toko',receivedTemplate:text,readyTemplate:'Siap {order}'},'received',link).replace(/\u00a0/g,' ')
 it('mengisi setiap isian dan membiarkan isian tak dikenal',()=>{const text=isi('{nama}|{order}|{estimasi}|{total}|{sisa}|{toko}|{lain}');expect(text).toContain('Alya|POS-1|24 Des 2026');expect(text).toContain('17.00');expect(text).toContain('Rp 90.000|Rp 60.000|Toko|{lain}')})
 it('template bawaan memuat tautan status, dan barisnya hilang bila belum ada tautan',()=>{for(const kind of ['received','ready'] as const){expect(posMessage(order,defaultSettings,kind,'https://toko.test/lacak/abc')).toContain('\nCek status: https://toko.test/lacak/abc');expect(posMessage(order,defaultSettings,kind)).not.toContain('Cek status')}})
 it('memakai template siap, dan tanda $ pada nama tetap utuh',()=>{expect(posMessage(order,{...defaultSettings,readyTemplate:'Siap {order}'},'ready')).toBe('Siap POS-1');expect(isi('Halo {nama}',{customerName:"$& $1 $'"})).toBe("Halo $& $1 $'")})
 it('order lunas menulis sisa Rp0, template kosong menghasilkan teks kosong',()=>{expect(isi('{sisa}',{balance:0})).toBe('Rp 0');expect(isi('')).toBe('')})
 it('baris berisi {link} hilang bila tautan belum ada',()=>{expect(isi('Halo\nCek {link}\nTerima kasih')).toBe('Halo\nTerima kasih');expect(isi('Cek {link}',{},'https://x.id')).toBe('Cek https://x.id')})
})
it('batas isian Pengaturan sama dengan firestore.rules',async()=>{
 const rules=(await import('node:fs')).readFileSync('firestore.rules','utf8')
 for(const [key,[limit]] of Object.entries(settingsLimits)){expect(rules).toContain(`text(request.resource.data.${key},${limit})`);expect(settingsTooLong({...defaultSettings,[key]:'a'.repeat(limit)})).toBe('');expect(settingsTooLong({...defaultSettings,[key]:'a'.repeat(limit+1)})).toContain('Maksimal '+limit)}
})
