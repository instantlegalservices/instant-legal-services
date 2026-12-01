const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
require('../assets/ils-gst-fixture-manifest.js');
const {verifyFixtureFile,MAX_FILE_BYTES}=require('../assets/ils-gst-fixture-integrity.js');
(async()=>{
 const bytes=new TextEncoder().encode('synthetic-redacted-fixture-content');
 const digest=Buffer.from(await webcrypto.subtle.digest('SHA-256',bytes)).toString('hex');
 const manifest={
  fixture_id:'fixture-integrity-test-01',source_kind:'gstr2b_json',source_authority:'GST Portal',
  downloaded_at_utc:'2026-12-01T10:30:00Z',return_period:'2026-04',tool_version:'unknown',
  original_filename:'redacted-fixture.json',
  redaction:{performed:true,reviewed_by:'reviewer-01',structure_preserved:true,sensitive_values_replaced:true},
  sha256:digest,notes:'Synthetic test bytes only.'
 };
 function file(name,data=bytes){return {name,size:data.byteLength,arrayBuffer:async()=>data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)};}
 let result=await verifyFixtureFile(file(manifest.original_filename),manifest,webcrypto);
 assert.equal(result.ok,true);
 assert.equal(result.status,'fixture_integrity_verified');
 assert.equal(result.verification.sha256,digest);
 assert.equal(result.verification.algorithm,'SHA-256');
 result=await verifyFixtureFile(file(manifest.original_filename,new TextEncoder().encode('tampered-content')),manifest,webcrypto);
 assert.equal(result.error,'sha256_mismatch');
 result=await verifyFixtureFile(file('other.json'),manifest,webcrypto);
 assert.equal(result.error,'filename_mismatch');
 result=await verifyFixtureFile({name:manifest.original_filename,size:0,arrayBuffer:async()=>new ArrayBuffer(0)},manifest,webcrypto);
 assert.equal(result.error,'file_size_invalid');
 result=await verifyFixtureFile({name:manifest.original_filename,size:MAX_FILE_BYTES+1,arrayBuffer:async()=>new ArrayBuffer(0)},manifest,webcrypto);
 assert.equal(result.error,'file_exceeds_25mb_limit');
 result=await verifyFixtureFile({name:manifest.original_filename,size:bytes.byteLength,arrayBuffer:async()=>{throw new Error('private file detail');}},manifest,webcrypto);
 assert.equal(result.error,'file_read_failed');
 result=await verifyFixtureFile(file(manifest.original_filename),{...manifest,sha256:'0'.repeat(64)},webcrypto);
 assert.equal(result.error,'sha256_mismatch');
 result=await verifyFixtureFile(file(manifest.original_filename),{...manifest,redaction:{...manifest.redaction,performed:false}},webcrypto);
 assert.equal(result.status,'invalid_manifest');
 result=await verifyFixtureFile(file(manifest.original_filename),manifest,{});
 assert.equal(result.error,'webcrypto_unavailable');
 result=await verifyFixtureFile(null,manifest,webcrypto);
 assert.equal(result.error,'file_unreadable');
 console.log('GST local fixture integrity tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
