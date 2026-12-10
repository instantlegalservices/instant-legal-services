'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../assets/ils-gst-matching-output-evidence.js');
const sha='a'.repeat(64);
const fixture={fixture_id:'matching-output-fixture-01',sha256:sha,tool_version:'reviewed-version-string',downloaded_at_utc:'2026-12-01T07:00:00Z',redaction:{performed:true,reviewed_by:'reviewer',structure_preserved:true,sensitive_values_replaced:true}};
const review=(overrides={})=>({fixture_id:fixture.fixture_id,fixture_sha256:sha,tool_version:fixture.tool_version,reviewer_alias:'reviewer',reviewed_at_utc:'2026-12-01T07:30:00Z',categories:api.CATEGORIES.map(key=>({key,status:'observed',observed_label:key,evidence_ref:key+'.txt'})),parameters:api.PARAMETERS.map(key=>({key,status:'observed',observed_label:key,evidence_ref:key+'.txt'})),terminology:{mismatch_label_status:'not_reviewed'},...overrides});
test('accepts complete output category and parameter evidence without claiming semantics',()=>{
 const result=api.validateMatchingOutputEvidence(fixture,review());
 assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.mapping_ready,true);
 assert.equal(result.next_step,'independent_matching_output_semantics_review_required');
 assert.equal(result.privacy,'metadata_only_no_output_rows_or_taxpayer_values_returned');
});
test('keeps missing categories and parameters as explicit gaps',()=>{
 const input=review();
 input.categories[0]={key:api.CATEGORIES[0],status:'not_observed',rationale:'Not present in this result export'};
 input.parameters[0]={key:api.PARAMETERS[0],status:'not_observed',rationale:'Not represented in reviewed output'};
 const result=api.validateMatchingOutputEvidence(fixture,input);
 assert.equal(result.ok,true);assert.equal(result.mapping_ready,false);
 assert.equal(result.category_gaps,1);assert.equal(result.parameter_gaps,1);
});
test('requires rationale for not-applicable and not-observed entries',()=>{
 const input=review();input.categories[0]={key:api.CATEGORIES[0],status:'not_applicable'};
 assert.equal(api.validateMatchingOutputEvidence(fixture,input).error,'category_rationale_required');
});
test('rejects duplicate, unknown and missing categories',()=>{
 const duplicate=review();duplicate.categories[1]={...duplicate.categories[0]};
 assert.equal(api.validateMatchingOutputEvidence(fixture,duplicate).error,'category_duplicate');
 const unknown=review();unknown.categories[0]={key:'automatic_itc_eligibility',status:'observed',observed_label:'x',evidence_ref:'x.txt'};
 assert.equal(api.validateMatchingOutputEvidence(fixture,unknown).error,'category_key_unsupported');
 const missing=review();missing.categories.pop();
 assert.equal(api.validateMatchingOutputEvidence(fixture,missing).error,'category_inventory_incomplete');
});
test('binds review to exact fixture hash, ID and tool version',()=>{
 const input=review({fixture_sha256:'b'.repeat(64)});
 assert.equal(api.validateMatchingOutputEvidence(fixture,input).error,'fixture_sha256_mismatch');
 assert.equal(api.validateMatchingOutputEvidence(fixture,review({fixture_id:'other'})).error,'fixture_id_mismatch');
 assert.equal(api.validateMatchingOutputEvidence(fixture,review({tool_version:'other'})).error,'tool_version_mismatch');
});
test('requires evidence labels and safe references for observed entries',()=>{
 const input=review();input.parameters[0].evidence_ref='../private.csv';
 assert.equal(api.validateMatchingOutputEvidence(fixture,input).error,'parameter_evidence_reference_invalid');
 const noLabel=review();delete noLabel.categories[0].observed_label;
 assert.equal(api.validateMatchingOutputEvidence(fixture,noLabel).error,'category_observed_label_required');
});
test('captures mismatch terminology separately without treating it as a seventh result category',()=>{
 const input=review({terminology:{mismatch_label_status:'observed',observed_label:'Mismatch',evidence_ref:'ui-label.txt'}});
 const result=api.validateMatchingOutputEvidence(fixture,input);
 assert.equal(result.ok,true);assert.equal(result.categories.length,6);
 assert.equal(result.terminology.observed_label,'Mismatch');
});
test('rejects unverified redaction, bad timestamp and invalid terminology evidence',()=>{
 const bad={...fixture,redaction:{...fixture.redaction,sensitive_values_replaced:false}};
 assert.equal(api.validateMatchingOutputEvidence(bad,review()).error,'fixture_redaction_not_verified');
 assert.equal(api.validateMatchingOutputEvidence(fixture,review({reviewed_at_utc:'2026-12-01T07:30:00+00:00'})).error,'review_timestamp_invalid');
 assert.equal(api.validateMatchingOutputEvidence(fixture,review({terminology:{mismatch_label_status:'observed',observed_label:'Mismatch',evidence_ref:'../raw.csv'}})).error,'terminology_evidence_invalid');
});
console.log('GST matching output evidence validator tests passed.');
