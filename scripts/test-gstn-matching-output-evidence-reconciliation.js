'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const adapter=require('../assets/ils-gstn-matching-output-mapping.js');
const engine=require('../assets/ils-gstn-matching-output-evidence-reconciliation.js');
const manifest={source_kind:'gstn_matching_output_csv',fixture_id:'fixture-synthetic-01',sha256:'c'.repeat(64),tool_version:'synthetic-version-1',return_period:'2026-10'};
const preflight={ok:true,status:'matching_output_file_preflight_complete',integrity:{algorithm:'SHA-256',sha256:manifest.sha256,source_kind:manifest.source_kind,return_period:manifest.return_period},evidence_review:{ok:true,mapping_ready:true}};
const parsed={ok:true,status:'csv_parsed',semantic_mapping:'not_performed',row_count:3,delimiter:',',unknown_columns:['Extra'],provenance:{source_kind:manifest.source_kind,fixture_id:manifest.fixture_id,sha256:manifest.sha256,tool_version:manifest.tool_version},rows:[
 {row_number:2,result_label:'Approved exact',mismatch_terminology:null},
 {row_number:3,result_label:'Unknown label',mismatch_terminology:'Mismatch'},
 {row_number:4,result_label:'Approved partial',mismatch_terminology:null}
]};
function registry(){return adapter.createRegistry([
 {official_label:'Approved exact',ils_category:'exact_match',evidence:{fixture_id:manifest.fixture_id,evidence_reference:'synthetic-review#1',sha256:manifest.sha256,tool_version:manifest.tool_version,reviewed_by:'reviewer-a',approved:true}},
 {official_label:'Approved partial',ils_category:'partial_match',evidence:{fixture_id:manifest.fixture_id,evidence_reference:'synthetic-review#2',sha256:manifest.sha256,tool_version:manifest.tool_version,reviewed_by:'reviewer-a',approved:true}}
]);}
function run(overrides={}){return engine.reconcile({manifest,preflightResult:preflight,parserResult:parsed,mappingRegistry:registry(),...overrides});}
globalThis.ILS_GSTN_MATCHING_OUTPUT_MAPPING=adapter;
test('reconciles matching manifest, preflight, parser and approved mapping evidence',()=>{
 const r=run();assert.equal(r.ok,true);assert.equal(r.counts.exact_match,1);assert.equal(r.counts.partial_match,1);
 assert.equal(r.counts.unknown_official_label,1);assert.equal(r.counts.mismatch_terminology,1);assert.equal(r.counts.manual_review,1);
 assert.deepEqual(r.manual_review_queue,[{row_number:3,reason:'unknown_official_label'}]);
 assert.equal(JSON.stringify(r).includes('Unknown label'),false);
});
test('requires a successful file preflight and evidence review',()=>{
 assert.equal(run({preflightResult:{...preflight,ok:false}}).error,'successful_file_preflight_required');
 assert.equal(run({preflightResult:{...preflight,evidence_review:{ok:false}}}).error,'successful_output_evidence_review_required');
});
test('rejects a manifest hash or source mismatch against preflight',()=>{
 assert.equal(run({manifest:{...manifest,sha256:'d'.repeat(64)}}).error,'preflight_manifest_provenance_mismatch');
 assert.equal(run({manifest:{...manifest,source_kind:'other'}}).error,'verified_manifest_context_required');
});
test('rejects parser provenance mismatch and row-count inconsistency',()=>{
 assert.equal(run({parserResult:{...parsed,provenance:{...parsed.provenance,fixture_id:'other'}}}).error,'parser_manifest_provenance_mismatch');
 assert.equal(run({parserResult:{...parsed,row_count:99}}).error,'parser_row_count_inconsistent');
});
test('rejects mapping entries tied to another fixture or hash',()=>{
 const bad=adapter.createRegistry([{official_label:'Approved exact',ils_category:'exact_match',evidence:{fixture_id:'other',evidence_reference:'review#1',sha256:manifest.sha256,tool_version:manifest.tool_version,reviewed_by:'reviewer-a',approved:true}}]);
 assert.equal(run({mappingRegistry:bad}).error,'mapping_registry_fixture_provenance_mismatch');
});
test('does not claim a category for unknown labels and never returns source cell values',()=>{
 const r=run();assert.equal(r.rows[1].category,'unknown_official_label');
 assert.equal(JSON.stringify(r).includes('SECRET-GSTIN'),false);
});
test('requires a validated mapping registry and parser output',()=>{
 assert.equal(run({mappingRegistry:{ok:false}}).error,'validated_mapping_registry_required');
 assert.equal(run({parserResult:{ok:false}}).error,'successful_unmapped_csv_parse_required');
});
console.log('GSTN matching output evidence reconciliation tests passed.');
