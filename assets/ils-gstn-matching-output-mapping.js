(function(root){
'use strict';
const CATEGORIES=['exact_match','partial_match','probable_match','unmatched'];
const HASH=/^[a-f0-9]{64}$/;
function fail(error,extra){return Object.assign({ok:false,status:'mapping_not_ready',error},extra||{});}
function normalizeLabel(value){
 if(typeof value!=='string'||!value.trim())return null;
 return value.trim().replace(/\\s+/g,' ').toLocaleLowerCase('en-US');
}
function validateEvidence(evidence){
 if(!evidence||typeof evidence!=='object'||Array.isArray(evidence))return false;
 return typeof evidence.fixture_id==='string'&&!!evidence.fixture_id.trim()&&
  typeof evidence.evidence_reference==='string'&&!!evidence.evidence_reference.trim()&&
  typeof evidence.sha256==='string'&&HASH.test(evidence.sha256)&&
  typeof evidence.tool_version==='string'&&!!evidence.tool_version.trim()&&
  typeof evidence.reviewed_by==='string'&&!!evidence.reviewed_by.trim()&&
  evidence.approved===true;
}
function createRegistry(entries){
 if(!Array.isArray(entries))return fail('mapping_entries_must_be_array');
 const registry=Object.create(null),errors=[];
 entries.forEach((entry,index)=>{
  if(!entry||typeof entry!=='object'||Array.isArray(entry)){errors.push({index,error:'mapping_entry_invalid'});return;}
  const key=normalizeLabel(entry.official_label);
  if(!key){errors.push({index,error:'official_label_required'});return;}
  if(!CATEGORIES.includes(entry.ils_category)){errors.push({index,error:'ils_category_invalid'});return;}
  if(!validateEvidence(entry.evidence)){errors.push({index,error:'approved_fixture_evidence_required'});return;}
  if(Object.prototype.hasOwnProperty.call(registry,key)){errors.push({index,error:'duplicate_normalized_official_label'});return;}
  registry[key]=Object.freeze({
   official_label:entry.official_label,
   ils_category:entry.ils_category,
   evidence:Object.freeze({
    fixture_id:entry.evidence.fixture_id,
    evidence_reference:entry.evidence.evidence_reference,
    sha256:entry.evidence.sha256,
    tool_version:entry.evidence.tool_version,
    reviewed_by:entry.evidence.reviewed_by
   })
  });
 });
 if(errors.length)return fail('mapping_registry_rejected',{errors});
 return {ok:true,status:'mapping_registry_validated',registry};
}
function mapOfficialLabel(label,registryResult){
 if(typeof label!=='string'||!label.trim())return fail('official_result_label_missing',{classification:'unknown_official_label',manual_review_required:true});
 if(!registryResult||registryResult.ok!==true||!registryResult.registry)return fail('approved_mapping_registry_required',{classification:'unknown_official_label',manual_review_required:true});
 const key=normalizeLabel(label);
 const entry=registryResult.registry[key];
 if(!entry)return {ok:true,status:'unknown_official_label',classification:'unknown_official_label',observed_label:label,ils_category:null,manual_review_required:true,next_action:'collect_official_fixture_and_independent_mapping_evidence',evidence:null};
 return {ok:true,status:'official_label_mapping_applied',classification:'mapped',observed_label:label,ils_category:entry.ils_category,manual_review_required:false,evidence:entry.evidence,mapping_scope:'explicitly_approved_fixture_backed_label_mapping'};
}
function inspectTerminology(observedText){
 if(typeof observedText!=='string'||!observedText.trim())return fail('terminology_evidence_missing');
 const normalized=normalizeLabel(observedText);
 const isMismatch=normalized==='mismatch';
 return {ok:true,status:'terminology_observed',observed_text:observedText,terminology:'mismatch',observed:isMismatch,category:null,counts_as_result_category:false,manual_review_required:!isMismatch,next_action:isMismatch?'retain_as_separate_terminology_evidence':'verify_terminology_against_official_fixture'};
}
function mapResultRow(row,registryResult){
 if(!row||typeof row!=='object'||Array.isArray(row))return fail('result_row_invalid');
 const mapped=mapOfficialLabel(row.resultLabel,registryResult);
 const terminology= row.mismatchTerminology===undefined?null:inspectTerminology(row.mismatchTerminology);
 if(terminology&&!terminology.ok)return fail('terminology_evidence_invalid',{mapping:mapped});
 return {ok:mapped.ok,status:mapped.status,mapping:mapped,terminology,manual_review_required:mapped.manual_review_required||!!(terminology&&terminology.manual_review_required),privacy:'source_row_and_taxpayer_identifiers_not_echoed'};
}
const api={CATEGORIES:[...CATEGORIES],createRegistry,mapOfficialLabel,inspectTerminology,mapResultRow};
if(root)root.ILS_GSTN_MATCHING_OUTPUT_MAPPING=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
