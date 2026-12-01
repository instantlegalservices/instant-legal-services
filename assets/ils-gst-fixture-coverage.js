(function(root){
'use strict';
const HEX=/^[a-f0-9]{64}$/;
const UTC=/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$/;
const JSON_SCENARIOS=['b2b_invoice','b2ba_amendment','cdnr_credit_note','cdnr_debit_note','isd_distribution','impg_import','impgsez_import','itc_available','itc_not_available','itc_reversal','itc_rejected','empty_or_absent_section','null_or_omitted_fields','multi_document','amendment_reference'];
const WORKBOOK_SCENARIOS=['sheet_inventory','header_rows','column_order','cell_data_types','date_and_number_formats','tax_head_columns','formula_cells','data_validations','hidden_rows_columns','named_ranges','blank_cell_behavior','protected_sheet_behavior','import_acceptance','exported_match_output'];
function fail(error){return {ok:false,status:'fixture_coverage_rejected',error};}
function isBasename(value){return typeof value==='string'&&value.length>0&&value.length<=160&&value!=='.'&&value!=='..'&&!value.includes('/')&&!value.includes('\\\\')&&!/[\\u0000-\\u001f]/.test(value)&&!value.includes('..');}
function validUtc(value){if(typeof value!=='string'||!UTC.test(value))return false;const date=new Date(value);return Number.isFinite(date.getTime())&&date.toISOString().replace('.000Z','Z')===value;}
function validateFixtureCoverage(provenance,review){
 if(!provenance||typeof provenance!=='object'||!review||typeof review!=='object')return fail('coverage_inputs_invalid');
 const sourceKind=provenance.source_kind;
 if(!['gstr2b_json','gstn_purchase_register_template','gstn_purchase_register_filled'].includes(sourceKind))return fail('source_kind_unsupported');
 if(typeof provenance.fixture_id!=='string'||!provenance.fixture_id.trim()||provenance.fixture_id.length>100)return fail('provenance_fixture_id_invalid');
 if(!HEX.test(provenance.sha256||''))return fail('provenance_sha256_invalid');
 if(!provenance.redaction||provenance.redaction.performed!==true||typeof provenance.redaction.reviewed_by!=='string'||!provenance.redaction.reviewed_by.trim()||provenance.redaction.structure_preserved!==true||provenance.redaction.sensitive_values_replaced!==true)return fail('provenance_redaction_not_verified');
 if(review.fixture_id!==provenance.fixture_id)return fail('fixture_id_mismatch');
 if(review.source_kind!==sourceKind)return fail('source_kind_mismatch');
 if(review.fixture_sha256!==provenance.sha256)return fail('fixture_sha256_mismatch');
 if(typeof review.reviewer_alias!=='string'||!review.reviewer_alias.trim()||review.reviewer_alias.length>80)return fail('reviewer_alias_invalid');
 if(!validUtc(review.reviewed_at_utc))return fail('review_timestamp_invalid');
 const required=sourceKind==='gstr2b_json'?JSON_SCENARIOS:WORKBOOK_SCENARIOS;
 if(!Array.isArray(review.scenarios)||review.scenarios.length!==required.length)return fail('scenario_inventory_incomplete');
 const seen=new Set(),sanitized=[];
 for(const item of review.scenarios){
  if(!item||typeof item!=='object'||!required.includes(item.key))return fail('scenario_key_unsupported');
  if(seen.has(item.key))return fail('scenario_duplicate');
  seen.add(item.key);
  if(!['observed','not_observed','not_applicable'].includes(item.status))return fail('scenario_status_invalid');
  if(item.status==='observed'&&!isBasename(item.evidence_ref))return fail('scenario_evidence_reference_invalid');
  if(item.status!=='observed'&&(typeof item.rationale!=='string'||!item.rationale.trim()||item.rationale.length>300))return fail('scenario_rationale_required');
  sanitized.push({key:item.key,status:item.status});
 }
 for(const key of required)if(!seen.has(key))return fail('scenario_inventory_incomplete');
 const observed=sanitized.filter(x=>x.status==='observed').length;
 const unobserved=sanitized.filter(x=>x.status==='not_observed').length;
 const notApplicable=sanitized.filter(x=>x.status==='not_applicable').length;
 const mappingReady=unobserved===0;
 return {ok:true,status:mappingReady?'fixture_coverage_review_complete':'fixture_coverage_gaps_remain',fixture_id:provenance.fixture_id,source_kind:sourceKind,scenario_count:required.length,observed_count:observed,not_observed_count:unobserved,not_applicable_count:notApplicable,mapping_ready:mappingReady,scenarios:sanitized,next_step:mappingReady?'independent_source_mapping_review_required':'collect_missing_fixture_evidence',privacy:'metadata_only_no_fixture_values_returned'};
}
const api={JSON_SCENARIOS:[...JSON_SCENARIOS],WORKBOOK_SCENARIOS:[...WORKBOOK_SCENARIOS],validateFixtureCoverage};
if(root)root.ILS_GST_FIXTURE_COVERAGE=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
