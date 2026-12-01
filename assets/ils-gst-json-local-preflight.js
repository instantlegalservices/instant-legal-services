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
 const verified=await integrity.verifyFixtureFile(file,manifest,cryptoProvider);
 if(!verified.ok)return {ok:false,status:'integrity_rejected',error:verified.error||'invalid_manifest',errors:verified.errors||[]};
 let inspected;
 try{inspected=await intake.inspectFile(file);}catch(e){return {ok:false,status:'json_rejected',error:'json_safety_inspection_failed'};}
 return {
  ok:true,status:'local_json_preflight_complete',
  integrity:{algorithm:verified.verification.algorithm,file_bytes:verified.verification.file_bytes,sha256:verified.verification.sha256},
  inspection:{
   status:inspected.status,schema_mapped:inspected.schema_mapped,import_ready:inspected.import_ready,
   file_bytes:inspected.file_bytes,root_keys:inspected.root_keys,arrays:inspected.arrays,
   object_shapes:inspected.object_shapes,inspected_nodes:inspected.inspected_nodes
  },
  next_step:'authoritative_schema_fixture_review_required',
  message:'Local file integrity and JSON safety checks passed. This is not a GSTN schema mapping or an import.'
 };
}
const api={MAX_JSON_BYTES,preflightJSON};
if(root)root.ILS_GST_JSON_LOCAL_PREFLIGHT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
