'use strict';
const crypto=require('node:crypto');
const closeout=require('./ils-gst-reconciliation-closeout-report.js');
const risk=require('./ils-gst-exception-quality-risk-score.js');
function canonical(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';}
const hash=v=>crypto.createHash('sha256').update(canonical(v),'utf8').digest('hex');
const fail=error=>({ok:false,status:'qa_rejected',error});
const nonneg=n=>Number.isSafeInteger(n)&&n>=0;
function run(input){
 if(!input||typeof input!=='object'||!input.dataset||!Array.isArray(input.exceptions)||!input.provenance||typeof input.as_of_utc!=='string'||Number.isNaN(Date.parse(input.as_of_utc)))return fail('invalid_qa_input');
 const p=input.provenance,d=input.dataset;
 if(typeof p.fixture_id!=='string'||!p.fixture_id.trim()||typeof p.fixture_sha256!=='string'||!/^[a-f0-9]{64}$/.test(p.fixture_sha256)||typeof p.tool_version!=='string'||!p.tool_version.trim()||typeof p.return_period!=='string'||!p.return_period.trim())return fail('provenance_required');
 const countKeys=['source_rows','parsed_rows','malformed_rows','duplicate_rows','mapped_rows','unknown_label_rows'];
 if(countKeys.some(k=>!nonneg(d[k]))||input.exceptions.length>10000)return fail('dataset_counts_invalid');
 const checks=[];
 const add=(id,status,detail)=>checks.push({check_id:id,status,detail});
 if(d.parsed_rows>d.source_rows||d.malformed_rows>d.source_rows||d.duplicate_rows>d.source_rows||d.mapped_rows>d.parsed_rows||d.unknown_label_rows>d.parsed_rows||d.mapped_rows+d.unknown_label_rows>d.parsed_rows)return fail('dataset_count_relationship_invalid');
 add('row_parse_completeness',d.parsed_rows+d.malformed_rows===d.source_rows?'pass':'warning',{source_rows:d.source_rows,parsed_rows:d.parsed_rows,malformed_rows:d.malformed_rows});
 add('duplicate_rows',d.duplicate_rows===0?'pass':'warning',{duplicate_rows:d.duplicate_rows});
 add('mapping_coverage',d.unknown_label_rows===0?'pass':'warning',{mapped_rows:d.mapped_rows,unknown_label_rows:d.unknown_label_rows});
 const ids=new Set();let evidenceMissing=0,lowConfidence=0;
 for(const e of input.exceptions){
  if(!e||typeof e.exception_id!=='string'||!e.exception_id.trim()||ids.has(e.exception_id)||!Array.isArray(e.evidence_refs)||!Number.isInteger(e.confidence)||e.confidence<0||e.confidence>100)return fail('exception_record_invalid');
  ids.add(e.exception_id);if(!e.evidence_refs.length)evidenceMissing++;if(e.confidence<50)lowConfidence++;
 }
 add('exception_evidence_completeness',evidenceMissing===0?'pass':'warning',{total:input.exceptions.length,missing_evidence:evidenceMissing});
 add('exception_confidence',lowConfidence===0?'pass':'warning',{low_confidence:lowConfidence});
 const c=input.closeout_report,r=input.risk_report;
 if(!c||!closeout.verifyReport(c).ok||!r||!risk.verify(r).ok)return fail('source_report_integrity_failed');
 for(const report of [c,r]){
  const rp=report.provenance;
  if(!rp||rp.fixture_id!==p.fixture_id||rp.fixture_sha256!==p.fixture_sha256||rp.tool_version!==p.tool_version)return fail('source_report_provenance_mismatch');
 }
 if(c.provenance.return_period!==p.return_period||r.as_of_utc!==input.as_of_utc)return fail('source_report_context_mismatch');
 if(!Array.isArray(c.tasks)||!Array.isArray(c.manual_review)||!c.summary||c.summary.task_count!==c.tasks.length||c.summary.manual_review_count!==c.manual_review.length||!Array.isArray(r.results)||!r.summary||r.summary.total!==r.results.length)return fail('source_report_summary_inconsistent');
 const statusCounts={open:0,in_progress:0,blocked:0,resolved:0};
 for(const t of c.tasks){if(!t||!Object.hasOwn(statusCounts,t.status))return fail('closeout_task_status_invalid');statusCounts[t.status]++;}
 for(const k of Object.keys(statusCounts)){const key=k+'_count';if(c.summary[key]!==statusCounts[k])return fail('closeout_status_count_mismatch');}
 const riskIds=new Set(r.results.map(x=>x&&x.exception_id));
 if(riskIds.size!==r.results.length||riskIds.size!==ids.size||[...ids].some(id=>!riskIds.has(id)))return fail('risk_exception_coverage_mismatch');
 const expected={urgent:0,high:0,medium:0,low:0,manual_review:0};
 for(const item of r.results){if(!['urgent','high','medium','low'].includes(item.band)||!Number.isInteger(item.score)||item.score<0||item.score>100)return fail('risk_result_invalid');expected[item.band]++;if(item.requires_manual_review)expected.manual_review++;}
 for(const k of Object.keys(expected))if(r.summary[k]!==expected[k])return fail('risk_summary_mismatch');
 add('closeout_report_integrity','pass',{report_sha256:c.report_sha256});
 add('risk_report_integrity','pass',{report_sha256:r.report_sha256});
 add('task_status_reconciliation',statusCounts.open+statusCounts.in_progress+statusCounts.blocked+statusCounts.resolved===c.tasks.length?'pass':'fail',statusCounts);
 add('exception_risk_coverage','pass',{exceptions:ids.size,risk_results:r.results.length});
 const unresolved=statusCounts.open+statusCounts.in_progress+statusCounts.blocked;
 add('unresolved_task_queue',unresolved===0?'pass':'warning',{unresolved_tasks:unresolved});
 add('manual_review_queue',c.manual_review.length===0?'pass':'warning',{manual_review_items:c.manual_review.length});
 const failCount=checks.filter(x=>x.status==='fail').length,warningCount=checks.filter(x=>x.status==='warning').length;
 const status=failCount?'blocked':warningCount?'requires_human_review':'quality_checks_passed';
 const payload={report_type:'gst_reconciliation_quality_assurance',version:'1.0',as_of_utc:input.as_of_utc,provenance:{fixture_id:p.fixture_id,fixture_sha256:p.fixture_sha256,tool_version:p.tool_version,return_period:p.return_period},status,summary:{checks:checks.length,passed:checks.filter(x=>x.status==='pass').length,warnings:warningCount,failures:failCount,exception_count:ids.size,task_count:c.tasks.length},checks,limitations:['This gate validates supplied data structure, provenance and workflow evidence only.','A passed result is not GST return validation, tax advice, legal advice, GSTN acceptance or filing certification.','Warnings require human review; the engine does not clear exceptions or authorize submission.']};
 return {ok:true,status:'qa_report_generated',report:{...payload,report_sha256:hash(payload)},persisted:false};
}
function verify(report){if(!report||typeof report!=='object'||typeof report.report_sha256!=='string'||!/^[a-f0-9]{64}$/.test(report.report_sha256))return {ok:false,status:'report_invalid'};const p={};for(const k of Object.keys(report))if(k!=='report_sha256')p[k]=report[k];return hash(p)===report.report_sha256?{ok:true,status:'report_hash_verified'}:{ok:false,status:'report_hash_mismatch'};}
module.exports={run,verify};
