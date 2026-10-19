import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,updateDoc} from 'firebase/firestore';
import type {Firestore} from 'firebase/firestore';
import {createOperations} from '../src/data/transactions';
describe('customer address and label schema',()=>{it('validates each optional label and preserves valid legacy fields',async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-solekasir-pos-validation',firestore:{host:'127.0.0.1',port:8181,rules:readFileSync('firestore.rules','utf8')}});
 try {await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'stores/main/members/owner'),{role:'owner',active:true,name:'Owner'})});const db=env.authenticatedContext('owner').firestore() as unknown as Firestore;const op=createOperations({db,storeId:'main',uid:'owner',role:'owner'});await op.saveCustomer({name:'Pelanggan',phone:'081234567891',notes:'',address:'Jalan Melati',labels:Array(10).fill('A'.repeat(80))},'schema-customer');await setDoc(doc(db,'stores/main/posCatalog/valid'),{kind:'bundle',name:'Bundle',description:'',category:'',price:100,cost:1,active:true,serviceIds:['a','b']});await assertFails(setDoc(doc(db,'stores/main/posCatalog/invalid'),{kind:'bundle',name:'Bundle',description:'',category:'',price:100,cost:1,active:true,serviceIds:[123]}));const ref=doc(db,'stores/main/customers/schema-customer');await assertFails(updateDoc(ref,{labels:[123]}));await assertFails(updateDoc(ref,{labels:['A'.repeat(81)]}));await assertFails(updateDoc(ref,{labels:Array(11).fill('VIP')}));await assertFails(updateDoc(ref,{address:'A'.repeat(1001)}));await expect(op.saveCustomer({name:'Pelanggan',phone:'081234567891',notes:'',labels:['A'.repeat(81)]},'schema-customer')).rejects.toThrow('label');}finally{await env.cleanup()}
},30000)});
