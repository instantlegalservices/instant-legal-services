'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const api=require('../assets/ils-gstn-exception-intelligence.js');
const p={source_kind:'gstn_matching_output_csv',fixture_id:'synthetic-fixture-03',sha256:'a'.repeat(64),tool_version:'synthetic-v3',return_period:'2026-10'};
function ex(row,code='caller_defined_exception',severity='high',confidence=.9,extra={}){return {row_number:row,exception_code:code,severity,confidence,evidence_reference:'redacted-evidence#'+row,evidence_sha256:'b'.repeat(64),fixture_id:p.fixture_id,fixture_sha256:p.sha256,tool_version:p.tool_version,...extra};}
const playbook={caller_defined_exception:{action:'Reviewer to inspect the source record and corroborating evidence',evidence_reference:'internal-reviewed-playbook#1'}};
function run(overrides={}){return api.analyze({provenance:p,semantic_review_status:'semantic_review_consensus_recorded',exceptions:[ex(2),ex(3,'another_reason','medium',.7,{mismatch_terminology_observed:true})],review_playbook:playbook,...overrides});}
test('groups exceptions, prioritises review and keeps mismatch terminology separate',()=>{const r=run();assert.equal(r.ok,true);assert.equal(r.totals.exceptions,2);assert.equal(r.totals.urgent,1);assert.equal(r.totals.review,1);assert.equal(r.totals.mismatch_terminology,1);assert.equal(r.by_exception[0].action_status,'reviewer_guidance_available');assert.equal(r.by_exception[1].action_status,'manual_review_required');});
test('requires verified fixture provenance and semantic review consensus',()=>{assert.equal(run({provenance:{...p,sha256:'bad'}}).error,'verified_fixture_provenance_required');assert.equal(run({semantic_review_status:'synthetic_only'}).error,'semantic_review_consensus_required');});
test('rejects unsupported parity certification claims',()=>{assert.equal(run({parity_certified:true}).error,'parity_claim_not_supported');});
test('rejects missing evidence, provenance drift and invalid confidence',()=>{assert.equal(run({exceptions:[ex(2,'x','high',1,{fixture_sha256:'c'.repeat(64)})]}).error,'exception_evidence_invalid');assert.equal(run({exceptions:[ex(2,'x','high',1.1)]}).error,'exception_evidence_invalid');assert.equal(run({exceptions:[ex(2,'x','high',.9,{evidence_sha256:'bad'})]}).error,'exception_evidence_invalid');});
test('rejects duplicate exception codes on one row',()=>{assert.equal(run({exceptions:[ex(2),ex(2)]}).error,'duplicate_row_exception');});
test('does not echo evidence references or sensitive source values',()=>{const r=run();const s=JSON.stringify(r);assert.equal(s.includes('redacted-evidence'),false);assert.equal(s.includes('GSTIN-SECRET'),false);});
test('unknown exception codes remain manual review without invented guidance',()=>{const r=run({exceptions:[ex(9,'unmapped_reason','low',.4)],review_playbook:{}});assert.equal(r.totals.manual_review,1);assert.equal(r.manual_review_queue[0].exception_code,'unmapped_reason');});
test('accepts an empty exception set as a verified clean analysis',()=>{const r=run({exceptions:[]});assert.equal(r.ok,true);assert.equal(r.totals.exceptions,0);assert.deepEqual(r.by_exception,[]);});
console.log('GSTN exception intelligence tests passed.');
