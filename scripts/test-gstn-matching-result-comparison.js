'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../assets/ils-gstn-matching-result-comparison.js');
const doc=(overrides={})=>({
 supplierGstin:'27AAAAA0000A1Z5',documentType:'invoice',documentNumber:'INV-001',documentDate:'2026-10-05',
 taxable:1000,taxHeads:{igst:180,cgst:0,sgst:0,cess:0},reportedTotalTax:180,...overrides
});
test('classifies identical complete candidate evidence as exact',()=>{
 const r=api.comparePair(doc(),doc());
 assert.equal(r.ok,true);assert.equal(r.category,'exact_match');assert.equal(r.manual_review_required,false);
});
test('classifies financial differences as partial and keeps tax-head deltas separate',()=>{
 const r=api.comparePair(doc(),doc({taxable:990,taxHeads:{igst:90,cgst:45,sgst:45,cess:0}}));
 assert.equal(r.category,'partial_match');assert.equal(r.financial_differences.taxable,10);
 assert.deepEqual(r.financial_differences.mismatched_tax_heads,['igst','cgst','sgst']);
 assert.equal(r.manual_review_required,true);
});
test('does not treat equal consolidated tax as equal tax-head allocation',()=>{
 const r=api.comparePair(doc(),doc({taxHeads:{igst:0,cgst:90,sgst:90,cess:0}}));
 assert.equal(r.financial_differences.derived_total_tax,0);
 assert.equal(r.category,'partial_match');
 assert.deepEqual(r.financial_differences.mismatched_tax_heads,['igst','cgst','sgst']);
});
test('classifies same supplier and document number with date/type conflict as probable',()=>{
 const r=api.comparePair(doc(),doc({documentDate:'2026-10-06'}));
 assert.equal(r.category,'probable_match');assert.equal(r.manual_review_required,true);
 assert.ok(r.manual_review_exceptions.includes('document_type_or_date_conflict'));
});
test('does not auto-classify a weak identity candidate',()=>{
 const r=api.comparePair(doc(),doc({documentNumber:'INV-002'}));
 assert.equal(r.category,null);assert.equal(r.manual_review_required,true);
 assert.ok(r.manual_review_exceptions.includes('candidate_identity_not_sufficient'));
});
test('returns unmatched as a separate one-sided outcome',()=>{
 const r=api.classifyUnmatched('left','no_candidate_found');
 assert.equal(r.category,'unmatched');assert.equal(r.manual_review_required,false);
});
test('requires manual review for ambiguous candidate sets',()=>{
 const r=api.comparePair(doc(),doc(),{candidateCount:2});
 assert.equal(r.ok,false);assert.equal(r.category,null);assert.equal(r.manual_review_required,true);
});
test('blocks comparison when required fields or any tax head are missing',()=>{
 const missing=api.comparePair(doc(),doc({taxHeads:{igst:180,cgst:null,sgst:0,cess:0}}));
 assert.equal(missing.ok,false);assert.ok(missing.right_missing.includes('taxHeads.cgst'));
});
test('uses strict zero tax-head tolerance by default and validates configured bounds',()=>{
 const pair=doc({taxHeads:{igst:179.5,cgst:0.5,sgst:0,cess:0}});
 assert.deepEqual(api.comparePair(doc(),pair).financial_differences.mismatched_tax_heads,['igst','cgst']);
 assert.equal(api.comparePair(doc(),pair,{taxHeadTolerance:{igst:0.5,cgst:0.5}}).category,'exact_match');
 assert.equal(api.comparePair(doc(),doc(),{taxHeadTolerance:{igst:10.01}}).error,'tolerance_out_of_range');
});
test('preserves negative credit-note values without sign coercion',()=>{
 const note=doc({documentType:'credit_note',documentNumber:'CN-1',taxable:-100,taxHeads:{igst:-18,cgst:0,sgst:0,cess:0},reportedTotalTax:-18});
 const r=api.comparePair(note,note);
 assert.equal(r.ok,true);assert.equal(r.financial_differences.derived_total_tax,0);
 assert.equal(r.category,'exact_match');
});
test('reports inconsistent source-reported totals as manual-review exceptions',()=>{
 const r=api.comparePair(doc({reportedTotalTax:181}),doc());
 assert.equal(r.category,'exact_match');assert.equal(r.manual_review_required,true);
 assert.ok(r.manual_review_exceptions.includes('left_reported_total_tax_differs_from_tax_heads'));
});
test('rejects invalid dates, non-finite numbers and invalid unmatched input',()=>{
 assert.equal(api.comparePair(doc({documentDate:'2026-02-30'}),doc()).ok,false);
 assert.equal(api.comparePair(doc({taxable:NaN}),doc()).ok,false);
 assert.equal(api.classifyUnmatched('both','no_candidate_found').error,'unmatched_side_invalid');
});
test('never echoes GSTIN, invoice number or source document values',()=>{
 const r=api.comparePair(doc(),doc());
 const serialized=JSON.stringify(r);
 assert.equal(serialized.includes('27AAAAA0000A1Z5'),false);
 assert.equal(serialized.includes('INV-001'),false);
 assert.equal(r.privacy,'source_identifiers_and_document_values_not_echoed');
});
console.log('GSTN matching result comparison engine tests passed.');
