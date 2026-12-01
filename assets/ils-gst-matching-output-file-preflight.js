(function(root){
'use strict';
const MAX_FILE_BYTES=25*1024*1024;
const HASH=/^[a-f0-9]{64}$/;
const PERIOD=/^\\d{4}-(0[1-9]|1[0-2])$/;
const UTC=/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$/;
function fail(error){return {ok:false,status:'matching_output_file_rejected',error};}
function validUtc(value){
 if(typeof value!=='string'||!UTC.test(value))return false;
 const date=new Date(value);
 return Number.isFinite(date.getTime())&&date.toISOString().replace('.000Z','Z')===value;
}
function validateManifest(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,error:'manifest_invalid'};
 if(input.source_kind!=='gstn_matching_output_csv')return {ok:false,error:'source_kind_invalid'};
 if(typeof input.fixture_id!=='string'||!input.fixture_id.trim()||input.fixture_id.length>100)return {ok:false,error:'fixture_id_invalid'};
 if(typeof input.source_authority!=='string'||!input.source_authority.trim()||input.source_authority.length>120)return {ok:false,error:'source_authority_invalid'};
 if(!validUtc(input.downloaded_at_utc))return {ok:false,error:'download_timestamp_invalid'};
 if(typeof input.return_period!=='string'||!PERIOD.test(input.return_period))return {ok:false,error:'return_period_invalid'};
 if(typeof input.tool_version!=='string'||!input.tool_version.trim()||input.tool_version.length>80)return {ok:false,error:'tool_version_invalid'};
 if(typeof input.original_filename!=='string'||input.original_filename.length>160||
    !/^[A-Za-z0-9][A-Za-z0-9._ -]*\\.csv$/i.test(input.original_filename)||
    input.original_filename.includes('..'))return {ok:false,error:'filename_must_be_safe_csv_basename'};
 if(typeof input.sha256!=='string'||!HASH.test(input.sha256))return {ok:false,error:'sha256_invalid'};
 const redaction=input.redaction;
 if(!redaction||typeof redaction!=='object'||Array.isArray(redaction)||
    redaction.performed!==true||typeof redaction.reviewed_by!=='string'||!redaction.reviewed_by.trim()||
    redaction.structure_preserved!==true||redaction.sensitive_values_replaced!==true)
    return {ok:false,error:'redaction_attestation_incomplete'};
 return {ok:true,manifest:{
  fixture_id:input.fixture_id.trim(),source_kind:input.source_kind,source_authority:input.source_authority.trim(),
  downloaded_at_utc:input.downloaded_at_utc,return_period:input.return_period,tool_version:input.tool_version.trim(),
  original_filename:input.original_filename.trim(),sha256:input.sha256,
  redaction:{performed:true,reviewed_by:redaction.reviewed_by.trim(),structure_preserved:true,sensitive_values_replaced:true}
 }};
}
function hex(buffer){return Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');}
async function preflightMatchingOutputFile(file,manifest,review,cryptoProvider){
 const checked=validateManifest(manifest);
 if(!checked.ok)return fail(checked.error);
 const m=checked.manifest;
 if(!file||typeof file.arrayBuffer!=='function')return fail('file_unreadable');
 if(file.name!==m.original_filename)return fail('filename_mismatch');
 if(!Number.isSafeInteger(file.size)||file.size<=0)return fail('file_size_invalid');
 if(file.size>MAX_FILE_BYTES)return fail('file_exceeds_25mb_limit');
 const provider=cryptoProvider||(root&&root.crypto);
 if(!provider||!provider.subtle||typeof provider.subtle.digest!=='function')return fail('webcrypto_unavailable');
 let bytes;
 try{bytes=await file.arrayBuffer();}catch(e){return fail('file_read_failed');}
 if(!bytes||bytes.byteLength!==file.size)return fail('file_size_mismatch');
 let digest;
 try{digest=await provider.subtle.digest('SHA-256',bytes);}catch(e){return fail('sha256_calculation_failed');}
 const actual=hex(digest);
 if(actual!==m.sha256)return fail('sha256_mismatch');
 const evidence=root&&root.ILS_GST_MATCHING_OUTPUT_EVIDENCE;
 if(!evidence||typeof evidence.validateMatchingOutputEvidence!=='function')return fail('output_evidence_validator_unavailable');
 const fixture={fixture_id:m.fixture_id,sha256:actual,tool_version:m.tool_version,downloaded_at_utc:m.downloaded_at_utc,redaction:m.redaction};
 const reviewed=evidence.validateMatchingOutputEvidence(fixture,review);
 if(!reviewed.ok)return {ok:false,status:'matching_output_review_rejected',error:reviewed.error};
 return {ok:true,status:'matching_output_file_preflight_complete',
  integrity:{algorithm:'SHA-256',file_name:m.original_filename,file_bytes:file.size,sha256:actual,source_kind:m.source_kind,return_period:m.return_period},
  evidence_review:reviewed,next_step:reviewed.mapping_ready?'independent_matching_output_semantics_review_required':'collect_missing_matching_output_evidence',
  privacy:'file_bytes_and_csv_rows_not_returned_or_persisted'};
}
const api={MAX_FILE_BYTES,validateManifest,preflightMatchingOutputFile};
if(root)root.ILS_GST_MATCHING_OUTPUT_FILE_PREFLIGHT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
