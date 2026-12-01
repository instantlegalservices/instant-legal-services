'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../assets/ils-gst-fixture-coverage.js');
const hash='a'.repeat(64);
const provenance=(source_kind='gstr2b_json')=>({fixture_id:'fixture-redacted-001',source_kind,sha256:hash,redaction:{performed:true,reviewed_by:'reviewer-1',structure_preserved:true,sensitive_values_replaced:true}});
const review=(source_kind='gstr2b_json',overrides={})=>{
 const keys=source_kind==='gstr2b_json'?api.JSON_SCENARIOS:api.WORKBOOK_SCENARIOS;
 return {fixture_id:'fixture-redacted-001',source_kind,fixture_sha256:hash,reviewer_alias:'reviewer-1',reviewed_at_utc:'2026-12-01T07:00:00Z',scenarios:keys.map(key=>({key,status:'observed',evidence_ref:key+'.evidence.txt'})),...overrides};
};
test('accepts a fully reviewed GSTR-2B scenario inventory without claiming schema compatibility',()=>{
 const result=api.validateFixtureCoverage(provenance(),review());
 assert.equal(result.ok,true);assert.equal(result.mapping_ready,true);assert.equal(result.observed_count,api.JSON_SCENARIOS.length);
 assert.equal(result.next_step,'independent_source_mapping_review_required');assert.equal(result.privacy,'metadata_only_no_fixture_values_returned');
});
test('accepts a fully reviewed official Purchase Register observation inventory',()=>{
 const result=api.validateFixtureCoverage(provenance('gstn_purchase_register_template'),review('gstn_purchase_register_template'));
 assert.equal(result.ok,true);assert.equal(result.mapping_ready,true);assert.equal(result.scenario_count,api.WORKBOOK_SCENARIOS.length);
});
test('keeps explicit unobserved scenarios as a hard mapping gate',()=>{
 const input=review();input.scenarios[0]={key:api.JSON_SCENARIOS[0],status:'not_observed',rationale:'Not present in this reviewed period'};
 const result=api.validateFixtureCoverage(provenance(),input);
 assert.equal(result.ok,true);assert.equal(result.mapping_ready,false);assert.equal(result.not_observed_count,1);
 assert.equal(result.next_step,'collect_missing_fixture_evidence');
});
test('requires rationale for not-applicable scenarios',()=>{
 const input=review();input.scenarios[0]={key:api.JSON_SCENARIOS[0],status:'not_applicable'};
 assert.equal(api.validateFixtureCoverage(provenance(),input).error,'scenario_rationale_required');
});
test('rejects provenance hash mismatch and fixture substitution',()=>{
 const input=review();input.fixture_sha256='b'.repeat(64);
 assert.equal(api.validateFixtureCoverage(provenance(),input).error,'fixture_sha256_mismatch');
 input.fixture_sha256=hash;input.fixture_id='another-fixture';
 assert.equal(api.validateFixtureCoverage(provenance(),input).error,'fixture_id_mismatch');
});
test('rejects duplicate, unknown, and incomplete scenario inventories',()=>{
 const input=review();input.scenarios[1]={...input.scenarios[0]};
 assert.equal(api.validateFixtureCoverage(provenance(),input).error,'scenario_duplicate');
 const unknown=review();unknown.scenarios[0]={key:'guessed_portal_section',status:'observed',evidence_ref:'proof.txt'};
 assert.equal(api.validateFixtureCoverage(provenance(),unknown).error,'scenario_key_unsupported');
 const missing=review();missing.scenarios.pop();
 assert.equal(api.validateFixtureCoverage(provenance(),missing).error,'scenario_inventory_incomplete');
});
test('rejects unsafe evidence paths and unverified redaction',()=>{
 const input=review();input.scenarios[0].evidence_ref='../taxpayer-data.json';
 assert.equal(api.validateFixtureCoverage(provenance(),input).error,'scenario_evidence_reference_invalid');
 const unredacted=provenance();unredacted.redaction.sensitive_values_replaced=false;
 assert.equal(api.validateFixtureCoverage(unredacted,review()).error,'provenance_redaction_not_verified');
});
test('rejects invalid timestamps and mismatched source kinds',()=>{
 const input=review();input.reviewed_at_utc='2026-12-01T07:00:00+00:00';
 assert.equal(api.validateFixtureCoverage(provenance(),input).error,'review_timestamp_invalid');
 const mismatch=review('gstn_purchase_register_template');
 assert.equal(api.validateFixtureCoverage(provenance(),mismatch).error,'source_kind_mismatch');
});
console.log('GST fixture coverage evidence gate tests passed.');
