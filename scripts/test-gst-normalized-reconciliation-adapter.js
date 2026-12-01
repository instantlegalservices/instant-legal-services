'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const sandbox={window:{}};
for(const file of [
 'assets/ils-gstin-validator.js',
 'assets/ils-gst-normalized-document.js',
 'assets/ils-gst-amendment-parent-resolver.js',
 'assets/ils-gst-data-quality.js',
 'assets/ils-gst-reconciliation.js',
 'assets/ils-gst-normalized-reconciliation-adapter.js'
])vm.runInNewContext(fs.readFileSync(file,'utf8'),sandbox,{timeout:3000});
const api=sandbox.window.ILS_GST_NORMALIZED_RECONCILIATION_ADAPTER;
const doc=(overrides={})=>({
 recordId:'record-1',sourceSection:'B2B',returnPeriod:'2026-10',documentType:'invoice',itcBucket:'available',
 documentNumber:'INV-001',documentDate:'2026-10-05',supplierGstin:'27AAACR5055K1Z7',sourceRow:7,
 taxes:{taxable:1000,igst:180,cgst:0,sgst:0,cess:0,totalTax:180},...overrides
});
test('routes complete normalized documents through the unchanged legacy reconciliation engine',()=>{
 const r=api.reconcileNormalized([doc()],[doc({recordId:'gst-1',sourceSection:'GSTR2B',sourceRow:19})],'gstr2b');
 assert.equal(r.ok,true);
 assert.equal(r.status,'normalized_documents_reconciled');
 assert.equal(r.summary.exact_matches,1);
 assert.equal(r.summary.books_rows,1);
 assert.equal(r.summary.gst_rows,1);
 assert.equal(r.details.length,0);
 assert.equal(r.gstn_parity_claimed,false);
 assert.equal(r.input_metadata.source_rows_preserved,true);
});
test('tax-head allocation differences remain visible even when total tax is equal',()=>{
 const r=api.reconcileNormalized([doc()],[doc({recordId:'gst-2',taxes:{taxable:1000,igst:0,cgst:90,sgst:90,cess:0,totalTax:180}})],'gstr2b');
 assert.equal(r.ok,true);
 assert.equal(r.summary.tax_component_mismatches,1);
 assert.equal(r.summary.mismatches,1);
 assert.equal(r.details.some(item=>item.igst_difference===180),true);
});
test('blocks data-quality findings before reconciliation and returns sanitized issue codes',()=>{
 const invalid=doc({supplierGstin:'27AAACR5055K1Z8'});
 const r=api.reconcileNormalized([invalid],[doc({recordId:'gst-quality'})]);
 assert.equal(r.ok,false);
 assert.equal(r.error,'gst_data_quality_review_required');
 assert.ok(r.quality_issues.some(issue=>issue.code==='supplier_gstin_invalid'));
 assert.equal(JSON.stringify(r).includes('27AAACR5055K1Z8'),false);
});
test('warning-only quality findings allow reconciliation without changing source values',()=>{
 const late=doc({documentDate:'2026-09-29'});
 const r=api.reconcileNormalized([late],[doc({recordId:'gst-late'})]);
 assert.equal(r.ok,true);
 assert.ok(r.quality_warnings.some(issue=>issue.code==='document_date_outside_return_period'));
});
test('blocks unresolved amendment parent for manual review',()=>{
 const amended=doc({isAmendment:true,originalReference:'MISSING-ORIGINAL'});
 const r=api.reconcileNormalized([amended],[doc({recordId:'gst-amended'})]);
 assert.equal(r.ok,false);
 assert.equal(r.error,'gst_data_quality_review_required');
 assert.ok(r.quality_issues.some(issue=>issue.code==='amendment_parent_parent_not_found'));
});
test('blocks unknown tax heads instead of letting legacy CSV normalization coerce blanks to zero',()=>{
 const incomplete=doc({taxes:{taxable:1000,igst:180,cgst:null,sgst:0,cess:0,totalTax:180}});
 const r=api.reconcileNormalized([doc()],[incomplete],'gstr2b');
 assert.equal(r.ok,false);
 assert.equal(r.error,'gst_data_quality_review_required');
 assert.ok(r.quality_issues.some(issue=>issue.code==='supplier_gstin_missing'));
 assert.ok(r.quality_issues.some(issue=>issue.code==='document_date_missing'));
 assert.ok(r.evidence_issues[0].missing_fields.includes('cgst'));
});
test('blocks missing identity and date evidence before legacy classification',()=>{
 const incomplete=doc({documentDate:null,supplierGstin:null});
 const r=api.reconcileNormalized([incomplete],[doc()],'gstr2b');
 assert.equal(r.ok,false);
 assert.equal(r.error,'required_comparison_evidence_missing');
 assert.ok(r.evidence_issues[0].missing_fields.includes('documentDate'));
 assert.ok(r.evidence_issues[0].missing_fields.includes('supplierGstin'));
});
test('derives total tax from four heads and reports source total discrepancy',()=>{
 const source=doc({taxes:{taxable:1000,igst:180,cgst:0,sgst:0,cess:0,totalTax:181}});
 const r=api.reconcileNormalized([source],[doc({recordId:'gst-3'})],'gstr2b');
 assert.equal(r.ok,true);
 assert.equal(r.summary.exact_matches,1);
 assert.equal(r.input_metadata.books_reported_total_tax_discrepancies,1);
 assert.equal(r.warnings.length,1);
});
test('retains negative credit-note values and amendment provenance through normalization',()=>{
 const note=doc({documentType:'credit_note',itcBucket:'reversal',isAmendment:true,originalReference:'INV-ORIGINAL',taxes:{taxable:-100,igst:-18,cgst:0,sgst:0,cess:0,totalTax:-18}});
 const original=doc({recordId:'credit-parent',documentNumber:'INV-ORIGINAL'});
 const gstOriginal={...original,recordId:'gst-credit-parent',sourceSection:'GSTR2B'};
 const r=api.reconcileNormalized([original,note],[gstOriginal,{...note,recordId:'gst-credit',sourceSection:'GSTR2B'}],'gstr2b');
 assert.equal(r.ok,true);
 assert.equal(r.summary.exact_matches,2);
});
test('rejects duplicate record identifiers within each source batch',()=>{
 const duplicate=doc();
 const r=api.reconcileNormalized([duplicate,{...duplicate,sourceRow:8}],[doc({recordId:'gst-4'})]);
 assert.equal(r.ok,false);
 assert.equal(r.error,'normalized_document_validation_failed');
});
test('does not mutate normalized input supplied by the caller',()=>{
 const input=doc(),before=JSON.stringify(input);
 api.reconcileNormalized([input],[doc({recordId:'gst-5'})]);
 assert.equal(JSON.stringify(input),before);
});
test('preserves existing optional document-number approximation behavior only when enabled',()=>{
 const left=doc({documentNumber:'INV/000123'});
 const right=doc({recordId:'gst-6',documentNumber:'INV-000123'});
 const strict=api.reconcileNormalized([left],[right],'gstr2b');
 assert.equal(strict.summary.matched,0);
 const approximate=api.reconcileNormalized([left],[right],'gstr2b',{documentNumberApproximation:true});
 assert.equal(approximate.summary.matched,1);
 assert.equal(approximate.summary.document_number_approximate_matches,1);
});
test('fails closed when required engine dependencies are unavailable',()=>{
 const isolated={window:{}};
 vm.runInNewContext(fs.readFileSync('assets/ils-gst-normalized-reconciliation-adapter.js','utf8'),isolated,{timeout:2000});
 const result=isolated.window.ILS_GST_NORMALIZED_RECONCILIATION_ADAPTER.reconcileNormalized([],[]);
 assert.equal(result.ok,false);
 assert.equal(result.error,'normalized_document_module_not_loaded');
});
console.log('GST normalized reconciliation adapter tests passed.');
