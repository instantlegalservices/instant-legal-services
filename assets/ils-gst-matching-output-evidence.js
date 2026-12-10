(function(root){
'use strict';
const HEX=/^[a-f0-9]{64}$/;
const UTC=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const CATEGORIES=['exact_match','partial_match','probable_match','unmatched','in_gstr2b_not_in_purchase_register','in_purchase_register_not_in_gstr2b'];
const PARAMETERS=['supplier_gstin','document_type','document_number','document_date','total_taxable_value','total_tax_amount','tax_head_igst_cgst_sgst_utgst_cess'];
function fail(error){return {ok:false,status:'matching_output_evidence_rejected',error};}
function safeRef(value){return typeof value==='string'&&value.length>0&&value.length<=160&&!value.includes('/')&&!value.includes('\\')&&!value.includes('..')&&!/[\u0000-\u001f]/.test(value);}
function validUtc(value){if(typeof value!=='string'||!UTC.test(value))return false;const d=new Date(value);return Number.isFinite(d.getTime())&&d.toISOString().replace('.000Z','Z')===value;}
function validateMatchingOutputEvidence(fixture,review){
 if(!fixture||typeof fixture!=='object'||!review||typeof review!=='object')return fail('evidence_inputs_invalid');
 if(typeof fixture.fixture_id!=='string'||!fixture.fixture_id.trim()||fixture.fixture_id.length>100)return fail('fixture_id_invalid');
 if(!HEX.test(fixture.sha256||''))return fail('fixture_sha256_invalid');
 if(typeof fixture.tool_version!=='string'||!fixture.tool_version.trim()||fixture.tool_version.length>80)return fail('tool_version_missing');
 if(!validUtc(fixture.downloaded_at_utc))return fail('fixture_timestamp_invalid');
 if(fixture.redaction?.performed!==true||typeof fixture.redaction.reviewed_by!=='string'||!fixture.redaction.reviewed_by.trim()||fixture.redaction.structure_preserved!==true||fixture.redaction.sensitive_values_replaced!==true)return fail('fixture_redaction_not_verified');
 if(review.fixture_id!==fixture.fixture_id)return fail('fixture_id_mismatch');
 if(review.fixture_sha256!==fixture.sha256)return fail('fixture_sha256_mismatch');
 if(review.tool_version!==fixture.tool_version)return fail('tool_version_mismatch');
 if(typeof review.reviewer_alias!=='string'||!review.reviewer_alias.trim()||review.reviewer_alias.length>80)return fail('reviewer_alias_invalid');
 if(!validUtc(review.reviewed_at_utc))return fail('review_timestamp_invalid');
 if(!Array.isArray(review.categories)||review.categories.length!==CATEGORIES.length)return fail('category_inventory_incomplete');
 if(!Array.isArray(review.parameters)||review.parameters.length!==PARAMETERS.length)return fail('parameter_inventory_incomplete');
 function inspect(items,required,kind){
  const seen=new Set(),out=[];
  for(const item of items){
   if(!item||typeof item!=='object'||!required.includes(item.key))return {error:kind+'_key_unsupported'};
   if(seen.has(item.key))return {error:kind+'_duplicate'};
   seen.add(item.key);
   if(!['observed','not_observed','not_applicable'].includes(item.status))return {error:kind+'_status_invalid'};
   if(item.status==='observed'){
    if(!safeRef(item.evidence_ref))return {error:kind+'_evidence_reference_invalid'};
    if(typeof item.observed_label!=='string'||!item.observed_label.trim()||item.observed_label.length>120)return {error:kind+'_observed_label_required'};
   }else if(typeof item.rationale!=='string'||!item.rationale.trim()||item.rationale.length>300)return {error:kind+'_rationale_required'};
   out.push({key:item.key,status:item.status,observed_label:item.status==='observed'?item.observed_label.trim():null});
  }
  if(required.some(key=>!seen.has(key)))return {error:kind+'_inventory_incomplete'};
  return {items:out};
 }
 const categories=inspect(review.categories,CATEGORIES,'category');if(categories.error)return fail(categories.error);
 const parameters=inspect(review.parameters,PARAMETERS,'parameter');if(parameters.error)return fail(parameters.error);
 const observedCategories=categories.items.filter(x=>x.status==='observed').length;
 const observedParameters=parameters.items.filter(x=>x.status==='observed').length;
 const categoryGaps=categories.items.filter(x=>x.status==='not_observed').length;
 const parameterGaps=parameters.items.filter(x=>x.status==='not_observed').length;
 const terminology=review.terminology&&typeof review.terminology==='object'?review.terminology:{};
 if(terminology.mismatch_label_status!==undefined&&!['observed','not_observed','not_applicable','not_reviewed'].includes(terminology.mismatch_label_status))return fail('terminology_status_invalid');
 if(terminology.mismatch_label_status==='observed'&&(!safeRef(terminology.evidence_ref)||typeof terminology.observed_label!=='string'||!terminology.observed_label.trim()))return fail('terminology_evidence_invalid');
 if(terminology.mismatch_label_status&&['not_observed','not_applicable'].includes(terminology.mismatch_label_status)&&(typeof terminology.rationale!=='string'||!terminology.rationale.trim()))return fail('terminology_rationale_required');
 const complete=categoryGaps===0&&parameterGaps===0;
 return {ok:true,status:complete?'matching_output_evidence_review_complete':'matching_output_evidence_gaps_remain',fixture_id:fixture.fixture_id,tool_version:fixture.tool_version,category_count:CATEGORIES.length,observed_category_count:observedCategories,parameter_count:PARAMETERS.length,observed_parameter_count:observedParameters,category_gaps:categoryGaps,parameter_gaps:parameterGaps,categories:categories.items,parameters:parameters.items,terminology:{mismatch_label_status:terminology.mismatch_label_status||'not_reviewed',observed_label:terminology.mismatch_label_status==='observed'?terminology.observed_label.trim():null},mapping_ready:complete,next_step:complete?'independent_matching_output_semantics_review_required':'collect_missing_matching_output_evidence',privacy:'metadata_only_no_output_rows_or_taxpayer_values_returned'};
}
const api={CATEGORIES:[...CATEGORIES],PARAMETERS:[...PARAMETERS],validateMatchingOutputEvidence};
if(root)root.ILS_GST_MATCHING_OUTPUT_EVIDENCE=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
