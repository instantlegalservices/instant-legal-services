'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync('assets/ils-gst-normalized-document.js','utf8'),sandbox,{timeout:2000});
const api=sandbox.window.ILS_GST_NORMALIZED_DOCUMENT;
const base=()=>({recordId:'row-1',sourceSection:'B2B',returnPeriod:'2026-10',documentType:'invoice',itcBucket:'available',documentNumber:'INV-001',documentDate:'2026-10-05',supplierGstin:'27aaacr5055k1z7',sourceRow:2,taxes:{taxable:1000,igst:180,cgst:null,sgst:null,cess:0,totalTax:180}});
test('normalizes a valid invoice while preserving source provenance and null tax heads',()=>{
 const d=api.normalizeDocument(base());
 assert.equal(d.supplierGstin,'27AAACR5055K1Z7');
 assert.equal(d.sourceSection,'B2B');
 assert.equal(d.sourceRow,2);
 assert.equal(d.taxes.cgst,null);
 assert.equal(d.taxes.igst,180);
});
test('preserves distinct ITC buckets without inferring eligibility',()=>{
 for(const bucket of ['available','not_available','reversal','rejected','unknown']) assert.equal(api.normalizeDocument({...base(),itcBucket:bucket}).itcBucket,bucket);
});
test('supports credit notes and negative tax values without clamping',()=>{
 const d=api.normalizeDocument({...base(),documentType:'credit_note',itcBucket:'reversal',taxes:{taxable:-100,igst:-18}});
 assert.equal(d.taxes.taxable,-100);
 assert.equal(d.taxes.igst,-18);
});
test('supports imports and SEZ document categories',()=>{
 assert.equal(api.normalizeDocument({...base(),documentType:'import_bill_of_entry'}).documentType,'import_bill_of_entry');
 assert.equal(api.normalizeDocument({...base(),documentType:'sez_import'}).documentType,'sez_import');
});
test('requires explicit amendment reference and preserves it',()=>{
 assert.throws(()=>api.normalizeDocument({...base(),isAmendment:true}),/requires originalReference/);
 const d=api.normalizeDocument({...base(),isAmendment:true,originalReference:'ORIG-9'});
 assert.equal(d.originalReference,'ORIG-9');
});
test('rejects missing identity, source section and invalid period/date',()=>{
 assert.throws(()=>api.normalizeDocument({...base(),recordId:''}),/recordId is required/);
 assert.throws(()=>api.normalizeDocument({...base(),sourceSection:''}),/sourceSection is required/);
 assert.throws(()=>api.normalizeDocument({...base(),returnPeriod:'2026-13'}),/YYYY-MM/);
 assert.throws(()=>api.normalizeDocument({...base(),documentDate:'05/10/2026'}),/YYYY-MM-DD/);\n assert.throws(()=>api.normalizeDocument({...base(),documentDate:'2026-02-30'}),/valid calendar date/);
});
test('rejects unsupported normalized categories and invalid tax values',()=>{
 assert.throws(()=>api.normalizeDocument({...base(),documentType:'guessed_gstn_type'}),/Unsupported normalized documentType/);
 assert.throws(()=>api.normalizeDocument({...base(),itcBucket:'eligible'}),/Unsupported ITC bucket/);
 assert.throws(()=>api.normalizeDocument({...base(),taxes:{igst:'not-money'}}),/finite number/);
});
test('requires positive integer source row when supplied',()=>{
 assert.throws(()=>api.normalizeDocument({...base(),sourceRow:0}),/positive integer/);
 assert.throws(()=>api.normalizeDocument({...base(),sourceRow:1.5}),/positive integer/);
});
test('batch normalization rejects duplicate record ids',()=>{
 assert.throws(()=>api.normalizeDocuments([base(),base()]),/Duplicate normalized GST recordId/);
 assert.equal(api.normalizeDocuments([base(),{...base(),recordId:'row-2'}]).length,2);
});
test('does not mutate caller input and freezes normalized output',()=>{
 const input=base(), original=JSON.stringify(input);
 const d=api.normalizeDocument(input);
 assert.equal(JSON.stringify(input),original);
 assert.equal(Object.isFrozen(d),true);
 assert.equal(Object.isFrozen(d.taxes),true);
});
console.log('GST normalized document tests passed.');