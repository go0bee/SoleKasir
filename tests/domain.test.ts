import { describe,it,expect } from 'vitest'
import { normalizePhone,dayRange,dateKey,csv,defaultSettings,settingsLimits,settingsTooLong } from '../src/domain/business'
import { calculatePosTotals,isOverdue,posMessage,refundable } from '../src/domain/commerce'
import type { OrderLine,PosOrder,PosPayment } from '../src/domain/commerce'
import { Timestamp } from '../src/lib/time'
const line=(value:Partial<OrderLine>):OrderLine=>({id:'a',kind:'product',name:'Sikat',quantity:1,serviceIds:[],serviceNames:[],unitPrice:0,notes:'',...value})
describe('Tagihan dan pembayaran rupiah',()=>{
 it('menghitung diskon persen ke bawah dan menolak diskon berlebih',()=>{const lines=[line({quantity:3,unitPrice:33333})];expect(calculatePosTotals(lines,{kind:'percent',value:10,label:'',promotionId:''})).toEqual({subtotal:99999,discount:9999,total:90000});expect(calculatePosTotals(lines,{kind:'percent',value:10,label:'',promotionId:''},15000).total).toBe(105000);expect(()=>calculatePosTotals(lines,{kind:'fixed',value:100000,label:'',promotionId:''})).toThrow('melebihi subtotal')})
 it('sisa yang bisa direfund berkurang per pembayaran asal dan habis setelah koreksi',()=>{const row=(value:Partial<PosPayment>)=>({id:'x',kind:'payment',amount:0,refId:'',...value}) as PosPayment,paid=row({id:'p',amount:50000}),refund=row({id:'r',kind:'refund',amount:20000,refId:'p'}),other=row({id:'q',kind:'refund',amount:5000,refId:'lain'});expect(refundable(paid,[paid,refund,other])).toBe(30000);expect(refundable(paid,[paid,row({kind:'void',amount:50000,refId:'p'})])).toBe(0);expect(refundable(refund,[paid,refund])).toBe(0)})
 it('lewat estimasi hanya untuk order yang masih dikerjakan',()=>{const order={status:'processing',cancelled:false,dueAt:Timestamp.fromMillis(10)} as PosOrder;expect([isOverdue(order,11),isOverdue(order,9),isOverdue({...order,dueAt:null},11),isOverdue({...order,status:'done'},11)]).toEqual([true,false,false,false])})
 it('tanggal dan CSV aman, nomor Indonesia dinormalisasi',()=>{expect(normalizePhone('+62 812-3456-7890')).toBe('6281234567890');expect(normalizePhone('081234567890')).toBe('6281234567890');expect(()=>normalizePhone('123')).toThrow();expect(dayRange('2026-10-11').start.toDate().toISOString()).toBe('2026-10-10T17:00:00.000Z');expect(dateKey(Date.parse('2026-10-10T17:00:00Z'))).toBe('2026-10-11');expect(csv([['=cmd','"a"']])).toContain("'=cmd")})
})
describe('pesan WhatsApp',()=>{
 const order={customerName:'Alya',number:'POS-1',dueAt:Timestamp.fromMillis(Date.parse('2026-12-24T10:00:00Z')),total:90000,balance:60000} as PosOrder
 const isi=(text:string,change:Partial<PosOrder>={})=>posMessage({...order,...change},{...defaultSettings,name:'Toko',receivedTemplate:text,readyTemplate:'Siap {order}'},'received').replace(/\u00a0/g,' ')
 it('mengisi setiap isian dan membiarkan isian tak dikenal',()=>{const text=isi('{nama}|{order}|{estimasi}|{total}|{sisa}|{toko}|{lain}');expect(text).toContain('Alya|POS-1|24 Des 2026');expect(text).toContain('17.00');expect(text).toContain('Rp 90.000|Rp 60.000|Toko|{lain}')})
 it('order tanpa janji selesai tetap punya kalimat utuh',()=>{expect(isi('{estimasi}',{dueAt:null})).toBe('menyusul')})
 it('memakai template siap, dan tanda $ pada nama tetap utuh',()=>{expect(posMessage(order,{...defaultSettings,readyTemplate:'Siap {order}'},'ready')).toBe('Siap POS-1');expect(isi('Halo {nama}',{customerName:"$& $1 $'"})).toBe("Halo $& $1 $'")})
 it('order lunas menulis sisa Rp0, template kosong menghasilkan teks kosong',()=>{expect(isi('{sisa}',{balance:0})).toBe('Rp 0');expect(isi('')).toBe('')})
 it('baris {link} hanya terkirim bila linknya ada',()=>{expect(posMessage(order,{...defaultSettings,readyTemplate:'Halo\nCek {link}'},'ready','https://x.test/lacak/1')).toBe('Halo\nCek https://x.test/lacak/1');expect(isi('Halo\nCek {link}\nTerima kasih')).toBe('Halo\nTerima kasih')})
})
it('batas isian Pengaturan diperiksa',()=>{
 for(const [key,[limit]] of Object.entries(settingsLimits)){expect(settingsTooLong({...defaultSettings,[key]:'a'.repeat(limit)})).toBe('');expect(settingsTooLong({...defaultSettings,[key]:'a'.repeat(limit+1)})).toContain('Maksimal '+limit)}
})
