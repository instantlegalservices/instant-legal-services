'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync('assets/ils-gst-section-itc-evidence.js','utf8'),sandbox,{timeout:2000});
const api=sandbox.window.ILS_GST_SECTION_ITC_EVIDENCE;
const doc=(overrides={})=>({recordId:'r-1',sourceSection:'B2B',returnPeriod:'2026-10',documentType:'invoice',itcBucket:'available',...overrides});
const proof=(overrides={})=>({source:'portal_document_detail',bucket:'available',sourceSection:'B2B',returnPeriod:'2026-10',sourceRecordRef:'r-1',...overrides});
test('accepts complete document-detail provenance but never decides legal ITC eligibility',()=>{
 const result=api.validateDocumentContext(doc(),proof());
 assert.equal(result.sectionDocumentTypeStatus,'consistent');
 assert.equal(result.itcEvidenceStatus,'provenance_complete');
 assert.equal(result.itcBucketEvidence,'available');
 assert.equal(result.itcEligibility,'not_assessed');
});
test('aggregate summary evidence cannot be assigned to an individual document',()=>{
 const result=api.validateDocumentContext(doc(),proof({source:'portal_summary'}));
 assert.equal(result.itcEvidenceStatus,'aggregate_only');
 assert.equal(result.itcBucketEvidence,'unknown');
 assert.ok(result.issues.includes('summary_evidence_is_aggregate_only'));
});
test('manual review is explicitly not portal evidence',()=>{
 const result=api.validateDocumentContext(doc(),proof({source:'manual_review'}));
 assert.equal(result.itcEvidenceStatus,'manual_review_only');
 assert.equal(result.itcBucketEvidence,'unknown');
});
test('rejects evidence whose section, period or source row reference differs',()=>{
 const result=api.validateDocumentContext(doc(),proof({sourceSection:'CDNR',returnPeriod:'2026-09',sourceRecordRef:'r-2'}));
 assert.equal(result.itcEvidenceStatus,'insufficient');
 assert.deepEqual(Array.from(result.issues).sort(),['evidence_period_mismatch','evidence_record_reference_mismatch','evidence_section_mismatch'].sort());
});
test('does not silently trust the bucket on the normalized document itself',()=>{
 const result=api.validateDocumentContext(doc({itcBucket:'available'}),null);
 assert.equal(result.itcBucketEvidence,'unknown');
 assert.equal(result.itcEvidenceStatus,'insufficient');
});
test('flags section and document-type inconsistency for review, not automatic rejection',()=>{
 const result=api.validateDocumentContext(doc({sourceSection:'ISD',documentType:'invoice'}),proof({sourceSection:'ISD'}));
 assert.equal(result.sectionDocumentTypeStatus,'review_required');
 assert.equal(result.itcEligibility,'not_assessed');
 assert.equal(result.itcEvidenceStatus,'insufficient');
 assert.ok(result.issues.includes('section_document_type_review_required'));
});
test('keeps unknown section unmapped and does not guess a family',()=>{
 const result=api.validateDocumentContext(doc({sourceSection:'FUTURE_TABLE'}),proof({sourceSection:'FUTURE_TABLE'}));
 assert.equal(result.sectionFamily,'unknown');
 assert.equal(result.sectionDocumentTypeStatus,'unmapped');
});
test('batch validation is deterministic and keyed by internal record id',()=>{
 const docs=[doc(),doc({recordId:'r-2',sourceSection:'CDNR',documentType:'credit_note'})];
 const result=api.validateDocumentBatch(docs,{'r-1':proof(),'r-2':proof({sourceSection:'CDNR',sourceRecordRef:'r-2',bucket:'reversal'})});
 assert.equal(result.length,2);
 assert.equal(result[1].itcBucketEvidence,'reversal');
});
test('rejects invalid evidence source and bucket rather than normalizing guesses',()=>{
 const result=api.validateDocumentContext(doc(),proof({source:'guessed',bucket:'eligible'}));
 assert.ok(result.issues.includes('unsupported_evidence_source'));
 assert.ok(result.issues.includes('unsupported_itc_bucket'));
 assert.equal(result.itcEvidenceStatus,'insufficient');
});
console.log('GST section and ITC evidence tests passed.');