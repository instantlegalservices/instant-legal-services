'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../assets/ils-gstn-matching-output-mapping.js');
const evidence={fixture_id:'fixture-redacted-001',evidence_reference:'review-sheet#row-4',sha256:'a'.repeat(64),tool_version:'observed-version-1',reviewed_by:'independent-reviewer',approved:true};
const entry=(official_label,ils_category='exact_match',overrides={})=>({official_label,ils_category,evidence:{...evidence},...overrides});
test('rejects an unapproved or unsupported mapping registry',()=>{
 assert.equal(api.createRegistry([entry('Exact',{toString(){return 'bad';}})]).ok,false);
 assert.equal(api.createRegistry([entry('Exact','not_a_category')]).error,'mapping_registry_rejected');
 assert.equal(api.createRegistry([entry('Exact','exact_match',{evidence:{...evidence,approved:false}})]).ok,false);
});
test('requires fixture hash, version, reviewer and evidence reference',()=>{
 const weak={...evidence,sha256:'bad'};
 assert.equal(api.createRegistry([entry('Exact','exact_match',{evidence:weak})]).ok,false);
 assert.equal(api.createRegistry([entry('Exact','exact_match',{evidence:{...evidence,evidence_reference:''}})]).ok,false);
});
test('rejects duplicate labels after conservative case and whitespace normalization',()=>{
 const r=api.createRegistry([entry('Exact Match'),entry(' exact   match ')]);
 assert.equal(r.ok,false);assert.ok(r.errors.some(e=>e.error==='duplicate_normalized_official_label'));
});
test('maps only explicitly approved labels and preserves the observed label',()=>{
 const registry=api.createRegistry([entry('Official label A','partial_match')]);
 assert.equal(registry.ok,true);
 const r=api.mapOfficialLabel('Official label A',registry);
 assert.equal(r.ils_category,'partial_match');assert.equal(r.observed_label,'Official label A');
 assert.equal(r.evidence.sha256,'a'.repeat(64));
});
test('does not guess aliases or map unknown labels',()=>{
 const registry=api.createRegistry([entry('Exact Match','exact_match')]);
 const r=api.mapOfficialLabel('Exact',registry);
 assert.equal(r.status,'unknown_official_label');assert.equal(r.ils_category,null);assert.equal(r.manual_review_required,true);
});
test('rejects mapping without an approved registry',()=>{
 const r=api.mapOfficialLabel('Exact',null);
 assert.equal(r.ok,false);assert.equal(r.error,'approved_mapping_registry_required');
});
test('keeps Mismatch as separate terminology evidence, never a category',()=>{
 const r=api.inspectTerminology('Mismatch');
 assert.equal(r.observed,true);assert.equal(r.category,null);assert.equal(r.counts_as_result_category,false);
});
test('does not treat arbitrary wording as the Mismatch terminology marker',()=>{
 const r=api.inspectTerminology('Partial mismatch');
 assert.equal(r.observed,false);assert.equal(r.manual_review_required,true);
});
test('keeps terminology and official result label mapping separate',()=>{
 const registry=api.createRegistry([entry('Official label A','probable_match')]);
 const r=api.mapResultRow({resultLabel:'Official label A',mismatchTerminology:'Mismatch'},registry);
 assert.equal(r.mapping.ils_category,'probable_match');
 assert.equal(r.terminology.category,null);assert.equal(r.terminology.observed,true);
});
test('unknown official label forces manual review even if mismatch terminology is present',()=>{
 const registry=api.createRegistry([entry('Official label A')]);
 const r=api.mapResultRow({resultLabel:'unseen label',mismatchTerminology:'Mismatch'},registry);
 assert.equal(r.mapping.status,'unknown_official_label');assert.equal(r.manual_review_required,true);
});
test('rejects malformed rows and missing labels without echoing source row data',()=>{
 assert.equal(api.mapResultRow(null,null).error,'result_row_invalid');
 const r=api.mapResultRow({resultLabel:'',taxpayerGstin:'27SECRET'},api.createRegistry([]));
 assert.equal(r.mapping.error,'official_result_label_missing');
 assert.equal(JSON.stringify(r).includes('27SECRET'),false);
});
test('rejects registry entries with case-colliding official labels rather than selecting one',()=>{
 const r=api.createRegistry([entry('EXACT'),entry('exact')]);
 assert.equal(r.ok,false);
});
test('keeps the four ILS categories explicit and bounded',()=>{
 assert.deepEqual(api.CATEGORIES,['exact_match','partial_match','probable_match','unmatched']);
 for(const invalid of ['mismatch','manual_review','unknown_official_label'])assert.equal(api.createRegistry([entry('Label',invalid)]).ok,false);
});
console.log('GSTN matching output mapping adapter tests passed.');
