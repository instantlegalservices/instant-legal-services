'use strict';
const crypto=require('node:crypto');
const audit=require('./ils-gst-reconciliation-audit-trail.js');
const sha=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
function canonical(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';}
function reject(error){return {ok:false,status:'closeout_rejected',error};}
function text(v,n){return typeof v==='string'&&!!v.trim()&&v.trim().length<=n;}
function build(input){
 if(!input||typeof input!=='object'||!Array.isArray(input.tasks)||!Array.isArray(input.manual_review)||!text(input.generated_at_utc,30)||Number.isNaN(Date.parse(input.generated_at_utc)))return reject('invalid_closeout_input');
 if(input.tasks.length>5000||input.manual_review.length>5000)return reject('closeout_limit_exceeded');
 const provenance=input.provenance;
 if(!provenance||!text(provenance.fixture_id,100)||! /^[a-f0-9]{64}$/.test(provenance.fixture_sha256||'')||!text(provenance.tool_version,80)||!text(provenance.return_period,20))return reject('provenance_required');
 const seen=new Set(),tasks=[];
 let resolved=0,blocked=0,inProgress=0,open=0,withEvidence=0;
 for(const t of input.tasks){
  if(!t||!text(t.task_id,160)||seen.has(t.task_id)||!Array.isArray(t.audit_chain))return reject('task_identity_or_chain_invalid');
  seen.add(t.task_id);
  const verified=audit.verify(t.audit_chain);
  if(!verified.ok||verified.task_id!==t.task_id)return reject('task_audit_chain_invalid');
  const first=t.audit_chain[0],created=first.data||{};
  if(created.fixture_id!==provenance.fixture_id||created.fixture_sha256!==provenance.fixture_sha256||created.tool_version!==provenance.tool_version)return reject('task_provenance_mismatch');
  let status='open',evidence=null,reviewer=null;
  for(const e of t.audit_chain){const d=e.data||{};if(e.event_type==='status_changed')status=d.status;if(e.event_type==='resolved') {status='resolved';reviewer=d.reviewer_id;}if(e.event_type==='reopened'){status='open';reviewer=null;}if(e.event_type==='evidence_attached')evidence={reference:d.evidence_reference,sha256:d.evidence_sha256,kind:d.evidence_kind};}
  if(!['open','in_progress','blocked','resolved'].includes(status))return reject('unsupported_task_status');
  if(status==='resolved'&&!reviewer)return reject('resolved_task_missing_reviewer');
  if(evidence)withEvidence++;
  if(status==='resolved')resolved++;else if(status==='blocked')blocked++;else if(status==='in_progress')inProgress++;else open++;
  tasks.push({task_id:t.task_id,status,reviewer_id:reviewer,evidence});
 }
 const manual=[];
 for(const item of input.manual_review){
  if(!item||!Number.isSafeInteger(item.row_number)||item.row_number<1||!text(item.reason_code,100))return reject('manual_review_item_invalid');
  manual.push({row_number:item.row_number,reason_code:item.reason_code});
 }
 const payload={report_type:'gst_reconciliation_closeout',report_version:'1.0',generated_at_utc:input.generated_at_utc,provenance:{fixture_id:provenance.fixture_id,fixture_sha256:provenance.fixture_sha256,tool_version:provenance.tool_version,return_period:provenance.return_period},summary:{task_count:tasks.length,resolved_count:resolved,open_count:open,in_progress_count:inProgress,blocked_count:blocked,tasks_with_evidence_count:withEvidence,manual_review_count:manual.length},tasks,manual_review:manual,limitations:['This report summarizes supplied task and audit evidence only.','It does not establish GST return correctness, filing, payment, statutory compliance or GSTN acceptance.','No raw taxpayer or invoice values are included.']};
 const report_hash=sha(canonical(payload));
 return {ok:true,status:'closeout_report_generated',report:{...payload,report_sha256:report_hash},persisted:false};
}
function verifyReport(report){
 if(!report||typeof report!=='object'||typeof report.report_sha256!=='string'||! /^[a-f0-9]{64}$/.test(report.report_sha256))return {ok:false,status:'report_invalid'};
 const payload={};for(const k of Object.keys(report))if(k!=='report_sha256')payload[k]=report[k];
 return sha(canonical(payload))===report.report_sha256?{ok:true,status:'report_hash_verified'}:{ok:false,status:'report_hash_mismatch'};
}
module.exports={build,verifyReport,canonical};
