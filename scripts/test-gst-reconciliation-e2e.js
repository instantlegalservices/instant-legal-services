'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const sandbox={window:{}};
for(const file of [
 'assets/ils-gstin-validator.js',
 'assets/ils-gst-normalized-document.js',
 'assets/ils-gst-data-quality.js',
 'assets/ils-gst-reconciliation.js',
 'assets/ils-gst-normalized-reconciliation-adapter.js',
 'assets/ils-gst-amendment-parent-resolver.js',
 'assets/ils-gst-amendment-delta.js'
])vm.runInNewContext(fs.readFileSync(file,'utf8'),sandbox,{timeout:3000});
const normalized=sandbox.window.ILS_GST_NORMALIZED_DOCUMENT;
const adapter=sandbox.window.ILS_GST_NORMALIZED_RECONCILIATION_ADAPTER;
const parentResolver=sandbox.window.ILS_GST_AMENDMENT_PARENT_RESOLVER;
const delta=sandbox.window.ILS_GST_AMENDMENT_DELTA;
const doc=(overrides={})=>({
 recordId:'book-1',sourceSection:'B2B',returnPeriod:'2026-10',documentType:'invoice',itcBucket:'available',
 documentNumber:'INV-001',documentDate:'2026-10-05',supplierGstin:'27AAACR5055K1Z7',sourceRow:7,
 taxes:{taxable:1000,igst:180,cgst:0,sgst:0,cess:0,totalTax:180},...overrides
});
test('end-to-end exact match preserves source rows across normalization and legacy reconciliation',()=>{
 const books=doc();
 const portal=doc({recordId:'portal-1',sourceSection:'GSTR2B',sourceRow:29});
 const result=adapter.reconcileNormalized([books],[portal],'gstr2b');
 assert.equal(result.ok,true);
 assert.equal(result.summary.exact_matches,1);
 assert.equal(result.summary.matched,1);
 assert.equal(result.details.length,0);
 assert.equal(result.gstn_parity_claimed,false);
 assert.equal(normalized.normalizeDocument(books).sourceRow,7);
 assert.equal(normalized.normalizeDocument(portal).sourceRow,29);
});
test('end-to-end duplicate invoice collision is reported and never auto-paired',()=>{
 const first=doc({recordId:'book-dup-1',sourceRow:7});
 const second=doc({recordId:'book-dup-2',sourceRow:8});
 const portal=doc({recordId:'portal-dup-1',sourceSection:'GSTR2B',sourceRow:29});
 const result=adapter.reconcileNormalized([first,second],[portal],'gstr2b');
 assert.equal(result.ok,true);
 assert.equal(result.summary.matched,0);
 assert.equal(result.summary.duplicates_in_books,2);
 assert.equal(result.details.some(row=>row.status==='Duplicate key in books'),true);
 assert.equal(result.details.some(row=>row.status==='Ambiguous: duplicate key in books'),true);
});
test('approximation-key collisions remain duplicate exceptions, not arbitrary matches',()=>{
 const first=doc({recordId:'book-collision-1',documentNumber:'INV/001'});
 const second=doc({recordId:'book-collision-2',documentNumber:'INV-001'});
 const portal=doc({recordId:'portal-collision-1',documentNumber:'INV001',sourceSection:'GSTR2B'});
 const result=adapter.reconcileNormalized([first,second],[portal],'gstr2b',{documentNumberApproximation:true});
 assert.equal(result.ok,true);
 assert.equal(result.summary.matched,0);
 assert.equal(result.summary.duplicates_in_books,2);
});
test('amendment parent resolution and amendment delta remain separate from invoice pairing',()=>{
 const original=doc({recordId:'original-1',documentNumber:'INV-001',taxes:{taxable:1000,igst:180,cgst:0,sgst:0,cess:0,totalTax:180}});
 const amended=doc({recordId:'amendment-1',documentNumber:'INV-001-A',isAmendment:true,originalReference:'INV-001',taxes:{taxable:900,igst:162,cgst:0,sgst:0,cess:0,totalTax:162}});
 const normalizedBatch=normalized.normalizeDocuments([original,amended]);
 assert.equal(normalizedBatch[1].originalReference,'INV-001');
 const parents=parentResolver.resolveAmendmentParents([
  {id:'original-1',referenceKey:'INV-001',isAmendment:false},
  {id:'amendment-1',referenceKey:'INV-001-A',originalRef:'INV-001',isAmendment:true}
 ]);
 assert.equal(parents.resolved,1);
 assert.equal(parents.records[1].parentId,'original-1');
 const amendmentDelta=delta.calculateAmendmentDelta(original.taxes,amended.taxes);
 assert.equal(amendmentDelta.status,'complete');
 assert.equal(amendmentDelta.delta.taxable,-100);
 assert.equal(amendmentDelta.delta.igst,-18);
 const portalAmendment={...amended,recordId:'portal-amendment-1',sourceSection:'GSTR2B',sourceRow:40};
 const originalPortal={...original,recordId:'portal-original-1',sourceSection:'GSTR2B',sourceRow:39};
 const reconciled=adapter.reconcileNormalized([original,amended],[originalPortal,portalAmendment],'gstr2b');
 assert.equal(reconciled.ok,true);
 assert.equal(reconciled.summary.exact_matches,2);
 assert.equal(reconciled.gstn_parity_claimed,false);
});
test('ambiguous and chained amendment references remain unresolved during integrated evidence checks',()=>{
 const resolution=parentResolver.resolveAmendmentParents([
  {id:'original-a',referenceKey:'INV-77',isAmendment:false},
  {id:'original-b',referenceKey:'INV-77',isAmendment:false},
  {id:'amendment-a',referenceKey:'INV-77-A',originalRef:'INV-77',isAmendment:true},
  {id:'amendment-b',referenceKey:'INV-77-B',originalRef:'INV-77-A',isAmendment:true}
 ]);
 assert.equal(resolution.ambiguous_parent,1);
 assert.equal(resolution.parent_is_amendment,1);
 assert.equal(resolution.records[2].parentId,null);
 assert.equal(resolution.records[3].parentId,null);
});
test('partial amendment delta stays unknown and does not become zero in reconciliation evidence',()=>{
 const incompleteOriginal={taxable:1000,igst:null,cgst:0,sgst:0,cess:0,totalTax:180};
 const amended={taxable:900,igst:162,cgst:0,sgst:0,cess:0,totalTax:162};
 const result=delta.calculateAmendmentDelta(incompleteOriginal,amended);
 assert.equal(result.status,'incomplete');
 assert.equal(result.delta.igst,null);
 const comparison=delta.comparePortalDelta(result,{taxable:-100,igst:-18,cgst:0,sgst:0,cess:0,totalTax:-18});
 assert.equal(comparison.fields.igst.status,'unknown');
});
test('same consolidated tax with different tax-head allocation remains a component mismatch',()=>{
 const books=doc();
 const portal=doc({recordId:'portal-split',sourceSection:'GSTR2B',taxes:{taxable:1000,igst:0,cgst:90,sgst:90,cess:0,totalTax:180}});
 const result=adapter.reconcileNormalized([books],[portal],'gstr2b');
 assert.equal(result.summary.total_tax_difference,0);
 assert.equal(result.summary.tax_component_mismatches,1);
 assert.equal(result.summary.mismatches,1);
});
console.log('GST reconciliation end-to-end integration regression tests passed.');
