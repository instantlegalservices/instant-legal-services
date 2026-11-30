(function(root){
'use strict';
const KINDS=new Set(['gstr2b_json','gstn_purchase_register_template','gstn_purchase_register_filled']);
const PERIOD=/^\d{4}-(0[1-9]|1[0-2])$/;
const HASH=/^[a-f0-9]{64}$/i;
const UTC=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const EXT={gstr2b_json:['.json'],gstn_purchase_register_template:['.xlsx','.xlsm'],gstn_purchase_register_filled:['.xlsx','.xlsm']};
function object(v){if(!v||typeof v!=='object'||Array.isArray(v))return false;const p=Object.getPrototypeOf(v);return p===Object.prototype||p===null;}
function text(v){return typeof v==='string'&&v.trim().length>0;}
function validUtc(v){
 if(typeof v!=='string'||!UTC.test(v))return false;
 const ms=Date.parse(v);if(!Number.isFinite(ms))return false;
 const canonical=new Date(ms).toISOString();
 return canonical===v||(canonical.endsWith('.000Z')&&canonical.slice(0,-5)+'Z'===v);
}
function validateManifest(input){
 const errors=[];
 if(!object(input))return {ok:false,status:'invalid_manifest',errors:['manifest_must_be_object'],manifest:null};
 const kind=input.source_kind;
 if(!KINDS.has(kind))errors.push('unsupported_source_kind');
 if(!text(input.fixture_id))errors.push('fixture_id_required');
 if(!text(input.source_authority))errors.push('source_authority_required');
 if(!validUtc(input.downloaded_at_utc))errors.push('downloaded_at_utc_invalid');
 if(typeof input.return_period!=='string'||!PERIOD.test(input.return_period))errors.push('return_period_invalid');
 if(!text(input.tool_version))errors.push('tool_version_required');
 if(!text(input.original_filename)||/[\\/]/.test(input.original_filename||''))errors.push('original_filename_must_be_basename');
 else if(KINDS.has(kind)){const n=input.original_filename.toLowerCase();const ext=n.slice(n.lastIndexOf('.'));if(!EXT[kind].includes(ext))errors.push('filename_extension_mismatch');}
 if(typeof input.sha256!=='string'||!HASH.test(input.sha256))errors.push('sha256_invalid');
 if(!object(input.redaction))errors.push('redaction_object_required');
 else{
  if(input.redaction.performed!==true)errors.push('redaction_not_confirmed');
  if(!text(input.redaction.reviewed_by))errors.push('redaction_reviewer_required');
  if(input.redaction.structure_preserved!==true)errors.push('structure_preservation_not_confirmed');
  if(input.redaction.sensitive_values_replaced!==true)errors.push('sensitive_values_replacement_not_confirmed');
 }
 if(input.notes!==undefined&&typeof input.notes!=='string')errors.push('notes_must_be_text');
 return {ok:errors.length===0,status:errors.length===0?'valid_provenance_manifest':'invalid_manifest',errors,
 manifest:errors.length?null:{
 fixture_id:input.fixture_id.trim(),source_kind:kind,source_authority:input.source_authority.trim(),
 downloaded_at_utc:input.downloaded_at_utc,return_period:input.return_period,tool_version:input.tool_version.trim(),
 original_filename:input.original_filename.trim(),redaction:{performed:true,reviewed_by:input.redaction.reviewed_by.trim(),structure_preserved:true,sensitive_values_replaced:true},
 sha256:input.sha256.toLowerCase(),notes:typeof input.notes==='string'?input.notes.trim():''
 }};
}
const api={sourceKinds:Array.from(KINDS),validateManifest};
if(root)root.ILS_GST_FIXTURE_MANIFEST=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
