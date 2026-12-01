(function(root){
'use strict';
const SEVERITY={critical:4,high:3,medium:2,low:1,info:0};
function fail(error){return {ok:false,status:'exception_analysis_blocked',error};}
function validText(v,max){return typeof v==='string'&&!!v.trim()&&v.trim().length<=max;}
function analyze(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return fail('analysis_input_required');
 const p=input.provenance;
 if(!p||p.source_kind!=='gstn_matching_output_csv'||!validText(p.fixture_id,100)||! /^[a-f0-9]{64}$/.test(p.sha256||'')||!validText(p.tool_version,80)||!validText(p.return_period,7))return fail('verified_fixture_provenance_required');
 if(input.semantic_review_status!=='semantic_review_consensus_recorded')return fail('semantic_review_consensus_required');
 if(input.parity_certified===true)return fail('parity_claim_not_supported');
 if(!Array.isArray(input.exceptions)||input.exceptions.length>10000)return fail('exception_list_required');
 const playbook=input.review_playbook&&typeof input.review_playbook==='object'?input.review_playbook:{};
 const seen=new Set(),groups=new Map(),rows=[],manual=[];
 for(const e of input.exceptions){
  if(!e||!Number.isSafeInteger(e.row_number)||e.row_number<2||!validText(e.exception_code,100)||!Object.hasOwn(SEVERITY,e.severity)||!Number.isFinite(e.confidence)||e.confidence<0||e.confidence>1||!validText(e.evidence_reference,300)||! /^[a-f0-9]{64}$/.test(e.evidence_sha256||'')||e.fixture_id!==p.fixture_id||e.fixture_sha256!==p.sha256||e.tool_version!==p.tool_version)return fail('exception_evidence_invalid');
  const code=e.exception_code.trim();
  const key=e.row_number+'|'+code;
  if(seen.has(key))return fail('duplicate_row_exception');
  seen.add(key);
  const rule=playbook[code];
  const hasRule=rule&&validText(rule.action,500)&&validText(rule.evidence_reference,300);
  const confidenceBand=e.confidence>=0.85?'high':e.confidence>=0.60?'medium':'low';
  const priority=SEVERITY[e.severity]>=3&&e.confidence>=0.60?'urgent':SEVERITY[e.severity]>=2?'review':'routine';
  const mismatch=e.mismatch_terminology_observed===true;
  const record={row_number:e.row_number,exception_code:code,severity:e.severity,confidence_band:confidenceBand,priority,mismatch_terminology_observed:mismatch,action_status:hasRule?'reviewer_guidance_available':'manual_review_required'};
  rows.push(record);
  if(!hasRule)manual.push({row_number:e.row_number,exception_code:code});
  if(!groups.has(code))groups.set(code,{exception_code:code,count:0,urgent:0,review:0,routine:0,mismatch_terminology_count:0,confidence_sum:0,playbook_available:!!hasRule});
  const g=groups.get(code);g.count++;g[priority]++;if(mismatch)g.mismatch_terminology_count++;g.confidence_sum+=e.confidence;
 }
 const summary=[...groups.values()].map(g=>({exception_code:g.exception_code,count:g.count,urgent:g.urgent,review:g.review,routine:g.routine,
 mismatch_terminology_count:g.mismatch_terminology_count,average_confidence:Number((g.confidence_sum/g.count).toFixed(3)),action_status:g.playbook_available?'reviewer_guidance_available':'manual_review_required'})).sort((a,b)=>b.urgent-a.urgent||b.review-a.review||b.count-a.count||a.exception_code.localeCompare(b.exception_code));
 rows.sort((a,b)=>a.row_number-b.row_number||a.exception_code.localeCompare(b.exception_code));
 return {ok:true,status:'exception_analysis_complete',provenance:{fixture_id:p.fixture_id,sha256:p.sha256,tool_version:p.tool_version,return_period:p.return_period},
 totals:{exceptions:rows.length,exception_types:summary.length,urgent:rows.filter(x=>x.priority==='urgent').length,review:rows.filter(x=>x.priority==='review').length,routine:rows.filter(x=>x.priority==='routine').length,manual_review:manual.length,mismatch_terminology:rows.filter(x=>x.mismatch_terminology_observed).length},
 by_exception:summary,rows,manual_review_queue:manual,
 guidance:{source:'caller_supplied_review_playbook_only',tax_calculation_performed:false,legal_or_tax_advice:false,official_gstn_semantics_inferred:false,parity:'not_assessed'},
 privacy:'No source cell values, taxpayer identifiers or raw evidence references are returned'};
}
const api={analyze};if(root)root.ILS_GSTN_EXCEPTION_INTELLIGENCE=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
