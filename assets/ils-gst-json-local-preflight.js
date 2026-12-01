(function(root){
'use strict';
const MAX_JSON_BYTES=10*1024*1024;
async function preflightJSON(file,manifest,cryptoProvider){
 const integrity=root&&root.ILS_GST_FIXTURE_INTEGRITY;
 const intake=root&&root.ILS_GSTR2B_JSON_INTAKE;
 if(!integrity||typeof integrity.verifyFixtureFile!=='function')return {ok:false,status:'blocked',error:'integrity_verifier_unavailable'};
 if(!intake||typeof intake.inspectFile!=='function')return {ok:false,status:'blocked',error:'json_safety_inspector_unavailable'};
 if(!manifest||manifest.source_kind!=='gstr2b_json')return {ok:false,status:'blocked',error:'source_kind_not_gstr2b_json'};
 if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith('.json'))return {ok:false,status:'blocked',error:'json_file_required'};
 if(!Number.isSafeInteger(file.size)||file.size<=0)return {ok:false,status:'blocked',error:'file_size_invalid'};
 if(file.size>MAX_JSON_BYTES)return {ok:false,status:'blocked',error:'json_exceeds_10mb_limit'};
 let bytes;
 try{
  if(typeof file.arrayBuffer!=='function')return {ok:false,status:'blocked',error:'file_unreadable'};
  bytes=await file.arrayBuffer();
 }catch(e){return {ok:false,status:'blocked',error:'file_read_failed'};}
 if(!bytes||!Number.isSafeInteger(bytes.byteLength)||bytes.byteLength!==file.size)return {ok:false,status:'blocked',error:'file_size_mismatch'};
 let decoded;
 try{decoded=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
 catch(e){return {ok:false,status:'json_rejected',error:'invalid_utf8'};}
 // Both checks consume the exact same immutable byte snapshot; never re-read a caller-supplied File-like object.
 const snapshot={
  name:file.name,size:bytes.byteLength,
  arrayBuffer:async()=>bytes.slice(0),
  text:async()=>decoded
 };
 const verified=await integrity.verifyFixtureFile(snapshot,manifest,cryptoProvider);
 if(!verified.ok)return {ok:false,status:'integrity_rejected',error:verified.error||'invalid_manifest',errors:verified.errors||[]};
 let inspected;
 try{inspected=await intake.inspectFile(snapshot);}catch(e){return {ok:false,status:'json_rejected',error:'json_safety_inspection_failed'};}
 const arrays=Array.isArray(inspected.arrays)?inspected.arrays:[];
 const shapes=Array.isArray(inspected.object_shapes)?inspected.object_shapes:[];
 return {
  ok:true,status:'local_json_preflight_complete',
  integrity:{algorithm:verified.verification.algorithm,file_bytes:verified.verification.file_bytes,sha256:verified.verification.sha256},
  inspection:{
   status:inspected.status,schema_mapped:inspected.schema_mapped,import_ready:inspected.import_ready,
   file_bytes:inspected.file_bytes,root_key_count:Array.isArray(inspected.root_keys)?inspected.root_keys.length:0,
   array_count:arrays.length,array_item_count:arrays.reduce((sum,item)=>sum+(Number.isSafeInteger(item.count)?item.count:0),0),
   object_shape_count:shapes.length,inspected_nodes:inspected.inspected_nodes
  },
  next_step:'authoritative_schema_fixture_review_required',
  message:'Local file integrity and JSON safety checks passed. Structural labels and taxpayer values are not returned. This is not a GSTN schema mapping or an import.'
 };
}
const api={MAX_JSON_BYTES,preflightJSON};
if(root)root.ILS_GST_JSON_LOCAL_PREFLIGHT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
