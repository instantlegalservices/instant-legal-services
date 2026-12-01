'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync('assets/ils-gst-normalized-reconciliation-contract.js','utf8'),sandbox,{timeout:2000});
const api=sandbox.window.ILS_GST_NORMALIZED_RECONCILIATION_CONTRACT;
const doc=(overrides={})=>({
 recordId:'doc-1',sourceSection:'B2B',returnPeriod:'2026-10',documentType:'invoice',itcBucket:'available',
 documentNumber:'INV-001',documentDate:'2026-10-05',supplierGstin:'27AAAAA0000A1Z5',sourceRow:2,
 taxes:{taxable:1000,igst:180,cgst:0,sgst:0,cess:0,totalTax:180},...overrides
});
test('prepares complete normalized evidence and derives total tax from all four heads',()=>{
 const r=api.prepareDocument(doc());
 assert.equal(r.ok,true);
 assert.equal(r.comparison.totalTax,180);
 assert.equal(r.comparison.totalTaxBasis,'derived_from_igst_cgst_sgst_cess');
 assert.equal(r.comparison.sourceSection,'B2B');
 assert.equal(r.comparison.itcBucket,'available');
 assert.equal(r.comparison.sourceRow,2);
});
test('reports equal seven-parameter evidence without claiming GSTN category parity',()=>{
 const r=api.compareDocuments(doc(),doc({recordId:'doc-2',sourceSection:'B2B',sourceRow:4}));
 assert.equal(r.ok,true);
 assert.equal(r.status,'all_parameters_equal');
 assert.equal(r.parameter_count,7);
 assert.equal(r.classificationScope,'ils_parameter_comparison_only_not_gstn_match_category');
 assert.equal('gstn_category' in r,false);
});
test('does not mistake equal consolidated tax for equal tax-head allocation',()=>{
 const left=doc();
 const right=doc({taxes:{taxable:1000,igst:0,cgst:90,sgst:90,cess:0,totalTax:180}});
 const r=api.compareDocuments(left,right);
 assert.equal(r.status,'comparison_variance');
 assert.deepEqual({...r.mismatched_tax_heads},['igst','cgst','sgst']);
 assert.equal(r.differences.totalTax,0);
});
test('applies independent per-head tolerances and defaults to strict comparison',()=>{
 const left=doc();
 const right=doc({taxes:{taxable:1000,igst:179.5,cgst:0.5,sgst:0,cess:0,totalTax:180}});
 assert.deepEqual({...api.compareDocuments(left,right).mismatched_tax_heads},['igst','cgst']);
 const tolerated=api.compareDocuments(left,right,{taxHeadTolerance:{igst:0.5,cgst:0.5,sgst:0,cess:0}});
 assert.deepEqual({...tolerated.mismatched_tax_heads},[]);
 assert.equal(tolerated.status,'all_parameters_equal');
});
test('does not infer missing tax heads as zero',()=>{
 const missing=doc({taxes:{taxable:1000,igst:180,cgst:null,sgst:0,cess:0,totalTax:180}});
 const r=api.compareDocuments(doc(),missing);
 assert.equal(r.ok,false);
 assert.equal(r.status,'comparison_not_ready');
 assert.ok(r.right_missing.includes('cgst'));
});
test('requires all seven parameter inputs and does not invent missing document date',()=>{
 const missing=doc({documentDate:null});
 const r=api.prepareDocument(missing);
 assert.equal(r.ok,false);
 assert.ok(r.missing_fields.includes('documentDate'));
});
test('validates each tolerance within the documented 0 to 10 range',()=>{
 assert.equal(api.compareDocuments(doc(),doc(),{taxHeadTolerance:{igst:10}}).ok,true);
 assert.equal(api.compareDocuments(doc(),doc(),{taxHeadTolerance:{igst:10.01}}).error,'tax_head_tolerance_out_of_range');
 assert.equal(api.compareDocuments(doc(),doc(),{taxHeadTolerance:{cess:-0.01}}).error,'tax_head_tolerance_out_of_range');
});
test('preserves credit-note negative tax amounts and amendment provenance',()=>{
 const note=doc({documentType:'credit_note',itcBucket:'reversal',isAmendment:true,originalReference:'ORIG-001',taxes:{taxable:-100,igst:-18,cgst:0,sgst:0,cess:0,totalTax:-18}});
 const r=api.prepareDocument(note);
 assert.equal(r.ok,true);
 assert.equal(r.comparison.totalTax,-18);
 assert.equal(r.comparison.originalReference,'ORIG-001');
 assert.equal(r.comparison.itcBucket,'reversal');
});
test('exposes source reported-total discrepancy without silently substituting it',()=>{
 const r=api.prepareDocument(doc({taxes:{taxable:1000,igst:180,cgst:0,sgst:0,cess:0,totalTax:181}}));
 assert.equal(r.comparison.totalTax,180);
 assert.equal(r.comparison.reportedTotalTax,181);
 assert.equal(r.comparison.reportedTotalTaxDifference,1);
});
console.log('GST normalized reconciliation contract tests passed.');
