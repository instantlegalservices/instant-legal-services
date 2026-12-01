'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const sandbox={window:{}};
for(const file of ['assets/ils-gstin-validator.js','assets/ils-gst-normalized-document.js','assets/ils-gst-amendment-parent-resolver.js','assets/ils-gst-data-quality.js'])vm.runInNewContext(fs.readFileSync(file,'utf8'),sandbox,{timeout:5000});
const api=sandbox.window.ILS_GST_DATA_QUALITY;
const base=(overrides={})=>({
 recordId:'row-1',sourceSection:'B2B',returnPeriod:'2026-10',documentType:'invoice',itcBucket:'available',
 documentNumber:'INV-001',documentDate:'2026-10-05',supplierGstin:'27AAACR5055K1Z7',sourceRow:2,
 taxes:{taxable:1000,igst:180,cgst:0,sgst:0,cess:0,totalTax:180},...overrides
});
const codes=result=>result.issues.map(issue=>issue.code);
test('accepts a clean normalized invoice with no quality findings',()=>{
 const result=api.auditDocuments([base()],'books');
 assert.equal(result.ok,true);
 assert.equal(result.status,'quality_audit_complete');
 assert.equal(result.blocking_issue_count,0);
 assert.equal(result.warning_count,0);
});
test('blocks invalid checksum GSTIN and missing GSTIN without echoing taxpayer data',()=>{
 const invalid=api.auditDocuments([base({supplierGstin:'27AAACR5055K1Z8'})]);
 assert.equal(invalid.status,'quality_review_required');
 assert.ok(codes(invalid).includes('supplier_gstin_invalid'));
 assert.equal(JSON.stringify(invalid).includes('27AAACR5055K1Z8'),false);
 const missing=api.auditDocuments([base({supplierGstin:''})]);
 assert.ok(codes(missing).includes('supplier_gstin_missing'));
});
test('blocks duplicate document identity instead of silently collapsing records',()=>{
 const result=api.auditDocuments([base(),base({recordId:'row-2',sourceRow:3})]);
 assert.equal(result.blocking_issue_count,1);
 assert.ok(codes(result).includes('duplicate_document_identity'));
});
test('return-period/date differences warn only because late reporting is possible',()=>{
 const result=api.auditDocuments([base({documentDate:'2026-09-29'})]);
 assert.equal(result.blocking_issue_count,0);
 assert.ok(codes(result).includes('document_date_outside_return_period'));
 assert.equal(result.policy.return_period_mismatch_warns_only,true);
});
test('missing document date blocks comparison evidence',()=>{
 const result=api.auditDocuments([base({documentDate:''})]);
 assert.ok(codes(result).includes('document_date_missing'));
});
test('preserves negative credit-note values and flags only positive-sign review',()=>{
 const negative=api.auditDocuments([base({documentType:'credit_note',taxes:{taxable:-100,igst:-18,cgst:0,sgst:0,cess:0,totalTax:-18}})]);
 assert.equal(negative.warning_count,0);
 const positive=api.auditDocuments([base({documentType:'credit_note',taxes:{taxable:100,igst:18,cgst:0,sgst:0,cess:0,totalTax:18}})]);
 assert.ok(codes(positive).includes('positive_amount_on_credit_note'));
 assert.equal(positive.policy.credit_note_sign_is_never_auto_changed,true);
});
test('negative invoice amounts are advisory only and never auto-corrected',()=>{
 const result=api.auditDocuments([base({taxes:{taxable:-100,igst:-18,cgst:0,sgst:0,cess:0,totalTax:-18}})]);
 assert.equal(result.blocking_issue_count,0);
 assert.ok(codes(result).includes('negative_amount_on_invoice'));
});
test('reports source total versus tax-head rounding variance using explicit tolerance',()=>{
 const doc=base({taxes:{taxable:1000,igst:18,cgst:0,sgst:0,cess:0,totalTax:18.02}});
 const result=api.auditDocuments([doc]);
 assert.ok(codes(result).includes('reported_total_tax_variance'));
 const within=api.auditDocuments([base({taxes:{taxable:1000,igst:18,cgst:0,sgst:0,cess:0,totalTax:18.01}})]);
 assert.equal(within.warning_count,0);
});
test('resolves unique amendment parent while keeping delta calculation separate',()=>{
 const original=base({recordId:'orig',documentNumber:'INV-100'});
 const amendment=base({recordId:'amend',documentNumber:'INV-100-A',isAmendment:true,originalReference:'INV-100'});
 const result=api.auditDocuments([original,amendment]);
 assert.equal(result.amendment_summary.resolved,1);
 assert.equal(result.blocking_issue_count,0);
});
test('blocks missing, ambiguous, chained and self-referencing amendment parents',()=>{
 const missing=api.auditDocuments([base({isAmendment:true,originalReference:'NOT-FOUND'})]);
 assert.ok(codes(missing).includes('amendment_parent_parent_not_found'));
 const ambiguous=api.auditDocuments([base({recordId:'o1',documentNumber:'ORIG'}),base({recordId:'o2',documentNumber:'ORIG'}),base({recordId:'a1',documentNumber:'AMEND',isAmendment:true,originalReference:'ORIG'})]);
 assert.ok(codes(ambiguous).includes('amendment_parent_ambiguous_parent'));
 const chained=api.auditDocuments([base({recordId:'o',documentNumber:'ORIG'}),base({recordId:'a1',documentNumber:'A1',isAmendment:true,originalReference:'ORIG'}),base({recordId:'a2',documentNumber:'A2',isAmendment:true,originalReference:'A1'})]);
 assert.ok(codes(chained).includes('amendment_parent_parent_is_amendment'));
 const self=api.auditDocuments([base({recordId:'self',documentNumber:'SELF',isAmendment:true,originalReference:'SELF'})]);
 assert.ok(codes(self).includes('amendment_parent_cycle_detected'));
});
test('rejects invalid tolerance and malformed normalized inputs safely',()=>{
 assert.equal(api.auditDocuments([base()],'books',{reportedTotalTolerance:10.1}).error,'reported_total_tolerance_out_of_range');
 const malformed=api.auditDocuments([{...base(),returnPeriod:'2026-13'}]);
 assert.equal(malformed.status,'quality_audit_rejected');
 assert.equal(malformed.issues[0].code,'normalized_document_invalid');
});
console.log('GST data quality gate tests passed.');
