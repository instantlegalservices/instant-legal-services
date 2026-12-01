'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const evidence=require('../assets/ils-gst-matching-output-evidence.js');
global.ILS_GST_MATCHING_OUTPUT_EVIDENCE=evidence;
const api=require('../assets/ils-gst-matching-output-file-preflight.js');
const bytes=new TextEncoder().encode('synthetic redacted matching output fixture');
const digest=async b=>Array.from(new Uint8Array(await webcrypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const manifest=async(overrides={})=>({fixture_id:'output-fixture-01',source_kind:'gstn_matching_output_csv',source_authority:'Synthetic test fixture',downloaded_at_utc:'2026-12-01T07:00:00Z',return_period:'2026-11',tool_version:'test-version',original_filename:'matching-output.csv',sha256:await digest(bytes),redaction:{performed:true,reviewed_by:'test-reviewer',structure_preserved:true,sensitive_values_replaced:true},...overrides});
const review=(m)=>({fixture_id:m.fixture_id,fixture_sha256:m.sha256,tool_version:m.tool_version,reviewer_alias:'reviewer',reviewed_at_utc:'2026-12-01T07:30:00Z',categories:evidence.CATEGORIES.map(key=>({key,status:'observed',observed_label:key,evidence_ref:key+'.txt'})),parameters:evidence.PARAMETERS.map(key=>({key,status:'observed',observed_label:key,evidence_ref:key+'.txt'})),terminology:{mismatch_label_status:'not_reviewed'}});
const file=(data=bytes,name='matching-output.csv',counter={reads:0})=>({name,size:data.byteLength,arrayBuffer:async()=>{counter.reads++;return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);}});
test('verifies one byte snapshot and composes output evidence review',async()=>{
 const m=await manifest(),counter={reads:0};
 const result=await api.preflightMatchingOutputFile(file(bytes,m.original_filename,counter),m,review(m),webcrypto);
 assert.equal(result.ok,true,JSON.stringify(result));assert.equal(counter.reads,1);
 assert.equal(result.status,'matching_output_file_preflight_complete');
 assert.equal(result.evidence_review.mapping_ready,true);
 assert.equal(result.privacy,'file_bytes_and_csv_rows_not_returned_or_persisted');
 assert.equal(JSON.stringify(result).includes('synthetic redacted matching output fixture'),false);
});
test('rejects tampered bytes before reviewer evidence is accepted',async()=>{
 const m=await manifest(),tampered=bytes.slice();tampered[0]^=1;
 const result=await api.preflightMatchingOutputFile(file(tampered),m,review(m),webcrypto);
 assert.equal(result.error,'sha256_mismatch');
});
test('rejects filename, source kind, unsafe path and missing redaction',async()=>{
 let m=await manifest({source_kind:'gstr2b_json'});
 assert.equal((await api.preflightMatchingOutputFile(file(),m,{},webcrypto)).error,'source_kind_invalid');
 m=await manifest({original_filename:'../matching-output.csv'});
 assert.equal((await api.preflightMatchingOutputFile(file(),m,{},webcrypto)).error,'filename_must_be_safe_csv_basename');
 m=await manifest({redaction:{performed:true}});
 assert.equal((await api.preflightMatchingOutputFile(file(),m,{},webcrypto)).error,'redaction_attestation_incomplete');
 m=await manifest();
 assert.equal((await api.preflightMatchingOutputFile(file(bytes,'wrong.csv'),m,review(m),webcrypto)).error,'filename_mismatch');
});
test('enforces the 25 MiB cap before reading',async()=>{
 const m=await manifest(),counter={reads:0};
 const oversized={name:m.original_filename,size:api.MAX_FILE_BYTES+1,arrayBuffer:async()=>{counter.reads++;return new ArrayBuffer(1);}};
 assert.equal((await api.preflightMatchingOutputFile(oversized,m,review(m),webcrypto)).error,'file_exceeds_25mb_limit');
 assert.equal(counter.reads,0);
});
test('binds reviewer checklist to exact fixture hash and tool version',async()=>{
 const m=await manifest(),r=review(m);r.fixture_sha256='f'.repeat(64);
 const result=await api.preflightMatchingOutputFile(file(),m,r,webcrypto);
 assert.equal(result.error,'fixture_sha256_mismatch');
});
test('rejects invalid period and noncanonical timestamps',async()=>{
 let m=await manifest({return_period:'2026-13'});
 assert.equal((await api.preflightMatchingOutputFile(file(),m,{},webcrypto)).error,'return_period_invalid');
 m=await manifest({downloaded_at_utc:'2026-12-01T08:00:00+01:00'});
 assert.equal((await api.preflightMatchingOutputFile(file(),m,{},webcrypto)).error,'download_timestamp_invalid');
});
