(function(root){
'use strict';
const HASH=/^[a-f0-9]{64}$/;
function fail(error,extra){return Object.assign({ok:false,status:'evidence_reconciliation_rejected',error},extra||{});}
function validText(v){return typeof v==='string'&&!!v.trim();}
function reconcile(input){
 if(!input||typeof input!=='object')return fail('reconciliation_input_required');
 const manifest=input.manifest,preflight=input.preflightResult,parsed=input.parserResult,registry=input.mappingRegistry;
 if(!manifest||manifest.source_kind!=='gstn_matching_output_csv'||!validText(manifest.fixture_id)||
    !HASH.test(manifest.sha256||'')||!validText(manifest.tool_version)||!validText(manifest.return_period))
  return fail('verified_manifest_context_required');
 if(!preflight||preflight.ok!==true||preflight.status!=='matching_output_file_preflight_complete'||
    !preflight.integrity||preflight.integrity.algorithm!=='SHA-256')
  return fail('successful_file_preflight_required');
 if(preflight.integrity.sha256!==manifest.sha256||preflight.integrity.source_kind!==manifest.source_kind||
    preflight.integrity.return_period!==manifest.return_period)
  return fail('preflight_manifest_provenance_mismatch');
 if(!preflight.evidence_review||preflight.evidence_review.ok!==true)
  return fail('successful_output_evidence_review_required');
 if(!parsed||parsed.ok!==true||parsed.status!=='csv_parsed'||!Array.isArray(parsed.rows)||
    !parsed.provenance||parsed.semantic_mapping!=='not_performed')
  return fail('successful_unmapped_csv_parse_required');
 const provenance=parsed.provenance;
 if(provenance.source_kind!==manifest.source_kind||provenance.fixture_id!==manifest.fixture_id||
    provenance.sha256!==manifest.sha256||provenance.tool_version!==manifest.tool_version)
  return fail('parser_manifest_provenance_mismatch');
 if(parsed.row_count!==parsed.rows.length)return fail('parser_row_count_inconsistent');
 if(!registry||registry.ok!==true||!registry.registry||typeof registry.registry!=='object')
  return fail('validated_mapping_registry_required');
 const mappingEntries=Object.keys(registry.registry).map(k=>registry.registry[k]);
 for(const entry of mappingEntries){
  const e=entry&&entry.evidence;
  if(!e||e.fixture_id!==manifest.fixture_id||e.sha256!==manifest.sha256||e.tool_version!==manifest.tool_version)
   return fail('mapping_registry_fixture_provenance_mismatch');
 }
 const counts={exact_match:0,partial_match:0,probable_match:0,unmatched:0,unknown_official_label:0,mismatch_terminology:0,manual_review:0};
 const rows=[],reviewQueue=[];
 for(let i=0;i<parsed.rows.length;i++){
  const row=parsed.rows[i];
  if(!row||!Number.isSafeInteger(row.row_number)||row.row_number<2)
   return fail('parser_row_metadata_invalid');
  const resultLabel=typeof row.result_label==='string'?row.result_label:'';
  const mismatch=row.mismatch_terminology===null||row.mismatch_terminology===undefined?undefined:row.mismatch_terminology;
  const mapped=root&&root.ILS_GSTN_MATCHING_OUTPUT_MAPPING;
  if(!mapped||typeof mapped.mapResultRow!=='function')return fail('mapping_adapter_unavailable');
  const outcome=mapped.mapResultRow({resultLabel,mismatchTerminology:mismatch},registry);
  if(!outcome||!outcome.mapping)return fail('mapping_adapter_result_invalid');
  const category=outcome.mapping.ils_category||'unknown_official_label';
  if(!Object.prototype.hasOwnProperty.call(counts,category))return fail('mapping_adapter_category_invalid');
  counts[category]++;
  const mismatchObserved=!!(outcome.terminology&&outcome.terminology.ok&&outcome.terminology.observed===true);
  if(mismatchObserved)counts.mismatch_terminology++;
  const needsReview=outcome.manual_review_required===true||category==='unknown_official_label';
  if(needsReview){counts.manual_review++;reviewQueue.push({row_number:row.row_number,reason:category==='unknown_official_label'?'unknown_official_label':'terminology_review_required'});}
  rows.push({row_number:row.row_number,category,manual_review_required:needsReview,mismatch_terminology_observed:mismatchObserved});
 }
 return {ok:true,status:'evidence_reconciliation_complete',scope:'fixture_scoped_evidence_reconciliation_only',
  fixture:{fixture_id:manifest.fixture_id,sha256:manifest.sha256,tool_version:manifest.tool_version,return_period:manifest.return_period},
  parser:{row_count:parsed.row_count,delimiter:parsed.delimiter,unknown_column_count:Array.isArray(parsed.unknown_columns)?parsed.unknown_columns.length:0},
  counts,rows,manual_review_queue:reviewQueue,
  limitations:['No invoice candidate discovery or tax computation','No official GSTN semantic parity assertion','No source cell values or taxpayer identifiers returned','No persistence or production integration']};
}
const api={reconcile};
if(root)root.ILS_GSTN_MATCHING_OUTPUT_EVIDENCE_RECONCILIATION=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
