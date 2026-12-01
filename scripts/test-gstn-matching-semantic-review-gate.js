'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const api=require('../assets/ils-gstn-matching-semantic-review-gate.js');
const fixture={source_kind:'gstn_matching_output_csv',fixture_id:'synthetic-fixture-02',sha256:'d'.repeat(64),tool_version:'observed-synthetic-v1',return_period:'2026-10'};
const packet={fixture,sample_rows:[
 {row_number:2,row_reference:'redacted-fixture#row-2',row_sha256:'a'.repeat(64),observed_label:'Observed label A'},
 {row_number:3,row_reference:'redacted-fixture#row-3',row_sha256:'b'.repeat(64),observed_label:'Observed label B'}
]};
function review(id,categoryA='exact_match',categoryB='partial_match',extra={}){
 return {reviewer_id:id,reviewed_at_utc:'2026-12-01T16:00:00Z',independent:true,conflict_of_interest:false,decisions:[
 {observed_label:'Observed label A',ils_category:categoryA,rationale:'Evidence reviewed against source documentation',evidence_reference:'review#A',evidence_sha256:'e'.repeat(64),fixture_id:fixture.fixture_id,fixture_sha256:fixture.sha256,tool_version:fixture.tool_version,sample_row_numbers:[2]},
 {observed_label:'Observed label B',ils_category:categoryB,rationale:'Evidence reviewed against source documentation',evidence_reference:'review#B',evidence_sha256:'f'.repeat(64),fixture_id:fixture.fixture_id,fixture_sha256:fixture.sha256,tool_version:fixture.tool_version,sample_row_numbers:[3]}
 ],...extra};
}
test('records consensus only after two independent reviewers agree on each sample label',()=>{
 const r=api.evaluate(packet,[review('reviewer-1'),review('reviewer-2')]);
 assert.equal(r.ok,true);assert.equal(r.status,'semantic_review_consensus_recorded');assert.equal(r.approved_mapping_candidates.length,2);
 assert.equal(r.parity,'not_assessed');assert.equal(r.activation,'manual_independent_signoff_required');
 assert.equal(JSON.stringify(r).includes('Observed label A'),true);
});
test('blocks category disagreement and exposes no candidate mappings',()=>{
 const r=api.evaluate(packet,[review('reviewer-1'),review('reviewer-2','partial_match')]);
 assert.equal(r.ok,false);assert.equal(r.error,'review_consensus_not_reached');assert.equal(r.approved_mapping_candidates.length,0);
 assert.equal(r.disagreements.length,1);
});
test('requires two distinct reviewers and explicit independence attestations',()=>{
 assert.equal(api.evaluate(packet,[review('same'),review('same')]).ok,false);
 assert.equal(api.evaluate(packet,[review('one')]).error,'two_independent_reviews_required');
 assert.equal(api.evaluate(packet,[review('one'),review('two','exact_match','partial_match',{independent:false})]).ok,false);
});
test('rejects provenance drift between reviewer decisions and fixture',()=>{
 const bad=review('reviewer-1');bad.decisions[0].fixture_sha256='0'.repeat(64);
 assert.equal(api.evaluate(packet,[bad,review('reviewer-2')]).error,'review_evidence_invalid');
});
test('requires complete sample row coverage for each decision',()=>{
 const bad=review('reviewer-1');bad.decisions[0].sample_row_numbers=[];
 assert.equal(api.evaluate(packet,[bad,review('reviewer-2')]).error,'review_evidence_invalid');
});
test('rejects unobserved labels, unsupported categories and duplicate row samples',()=>{
 const bad=review('reviewer-1');bad.decisions[0].ils_category='mismatch';
 assert.equal(api.evaluate(packet,[bad,review('reviewer-2')]).error,'review_evidence_invalid');
 assert.equal(api.validatePacket({...packet,sample_rows:[...packet.sample_rows,packet.sample_rows[0]]}).error,'duplicate_sample_row_number');
});
test('requires valid fixture provenance and row evidence hashes',()=>{
 assert.equal(api.validatePacket({...packet,fixture:{...fixture,sha256:'bad'}}).error,'fixture_provenance_invalid');
 assert.equal(api.validatePacket({...packet,sample_rows:[{...packet.sample_rows[0],row_sha256:'bad'}]}).error,'sample_row_evidence_invalid');
});
test('does not emit taxpayer data or raw row references in consensus output',()=>{
 const sensitive={...packet,sample_rows:[{...packet.sample_rows[0],row_reference:'GSTIN-SECRET-27'},{...packet.sample_rows[1]}]};
 const r=api.evaluate(sensitive,[review('reviewer-1'),review('reviewer-2')]);
 assert.equal(JSON.stringify(r).includes('GSTIN-SECRET-27'),false);
});
console.log('GSTN matching semantic review gate tests passed.');
