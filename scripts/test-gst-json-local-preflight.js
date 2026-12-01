const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
// The existing browser intake module registers its API on window.
global.window=globalThis;
require('../assets/ils-gst-fixture-manifest.js');
require('../assets/ils-gst-fixture-integrity.js');
require('../assets/ils-gstr2b-json-intake.js');
const {preflightJSON,MAX_JSON_BYTES}=require('../assets/ils-gst-json-local-preflight.js');
(async()=>{
 const source=JSON.stringify({gstin:'27PRIVATEGSTIN',period:'042026',b2b:[{ctin:'29PRIVATEGSTIN',inv:[{inum:'PRIVATE-INVOICE-77',val:118}]}]});
 const bytes=new TextEncoder().encode(source);
 const hash=Buffer.from(await webcrypto.subtle.digest('SHA-256',bytes)).toString('hex');
 const manifest={
  fixture_id:'synthetic-json-preflight-01',source_kind:'gstr2b_json',source_authority:'GST Portal',
  downloaded_at_utc:'2026-12-01T10:30:00Z',return_period:'2026-04',tool_version:'unknown',
  original_filename:'redacted-fixture.json',
  redaction:{performed:true,reviewed_by:'reviewer-01',structure_preserved:true,sensitive_values_replaced:true},
  sha256:hash,notes:'Synthetic fixture only.'
 };
 function file(name,data=bytes,textValue=source){
  return {name,size:data.byteLength,arrayBuffer:async()=>data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),text:async()=>textValue};
 }
 let result=await preflightJSON(file(manifest.original_filename),manifest,webcrypto);
 assert.equal(result.ok,true);
 assert.equal(result.status,'local_json_preflight_complete');
 assert.equal(result.inspection.status,'schema_unmapped');
 assert.equal(result.inspection.schema_mapped,false);
 assert.equal(result.inspection.import_ready,false);
 assert.equal(result.inspection.root_key_count,3);
 const output=JSON.stringify(result);
 for(const sensitive of ['27PRIVATEGSTIN','PRIVATE-INVOICE-77','root_keys','object_shapes','gstin','b2b'])assert.equal(output.includes(sensitive),false,'preflight output must not expose structural labels or taxpayer values');
 let reads=0;
 const changingFile={name:manifest.original_filename,size:bytes.byteLength,arrayBuffer:async()=>{reads++;return bytes.buffer.slice(0);},text:async()=>'{"tampered":true}'};
 result=await preflightJSON(changingFile,manifest,webcrypto);
 assert.equal(result.ok,true,'inspection must use the same byte snapshot that was hash-verified');
 assert.equal(reads,1,'source file must be read only once');
 result=await preflightJSON(file(manifest.original_filename,new TextEncoder().encode('tampered'),'tampered'),manifest,webcrypto);
 assert.equal(result.status,'integrity_rejected');
 assert.equal(result.error,'sha256_mismatch');
 result=await preflightJSON(file('wrong.txt'),manifest,webcrypto);
 assert.equal(result.error,'json_file_required');
 result=await preflightJSON(file(manifest.original_filename,new Uint8Array(MAX_JSON_BYTES+1),''),manifest,webcrypto);
 assert.equal(result.error,'json_exceeds_10mb_limit');
 const badBytes=new TextEncoder().encode('{bad json');
 const badHash=Buffer.from(await webcrypto.subtle.digest('SHA-256',badBytes)).toString('hex');
 result=await preflightJSON(file(manifest.original_filename,badBytes,'{bad json'),{...manifest,sha256:badHash},webcrypto);
 assert.equal(result.status,'json_rejected');
 result=await preflightJSON(file(manifest.original_filename),{...manifest,source_kind:'gstn_purchase_register_template'},webcrypto);
 assert.equal(result.error,'source_kind_not_gstr2b_json');
 result=await preflightJSON(file(manifest.original_filename),manifest,{});
 assert.equal(result.status,'integrity_rejected');
 result=await preflightJSON(file(manifest.original_filename,new Uint8Array([0xff,0xfe]),''),manifest,webcrypto);
 assert.equal(result.error,'invalid_utf8');
 console.log('GST local JSON preflight tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
