'use strict';
const crypto=require('node:crypto');
const SEVERITY={critical:40,high:30,medium:20,low:10};
function canonical(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';}
const digest=v=>crypto.createHash('sha256').update(canonical(v),'utf8').digest('hex');
const fail=error=>({ok:false,status:'scoring_rejected',error});
function score(input){
 if(!input||typeof input!=='object'||!Array.isArray(input.exceptions)||input.exceptions.length>10000||typeof input.as_of_utc!=='string'||Number.isNaN(Date.parse(input.as_of_utc))||!input.provenance||typeof input.provenance!=='object')return fail('invalid_scoring_input');
 const p=input.provenance;
 if(typeof p.fixture_id!=='string'||!p.fixture_id.trim()||typeof p.fixture_sha256!=='string'||!/^[a-f0-9]{64}$/.test(p.fixture_sha256)||typeof p.tool_version!=='string'||!p.tool_version.trim())return fail('provenance_required');
 const seen=new Set(),results=[];
 for(const e of input.exceptions){
  if(!e||typeof e.exception_id!=='string'||!e.exception_id.trim()||seen.has(e.exception_id))return fail('exception_identity_invalid');
  seen.add(e.exception_id);
  if(!Object.hasOwn(SEVERITY,e.severity)||!Number.isInteger(e.confidence)||e.confidence<0||e.confidence>100||!Array.isArray(e.evidence_refs)||e.evidence_refs.length>20||!e.evidence_refs.every(x=>typeof x==='string'&&x.trim()&&x.length<=300))return fail('exception_attributes_invalid');
  if(e.due_at_utc!==null&&e.due_at_utc!==undefined&&(typeof e.due_at_utc!=='string'||Number.isNaN(Date.parse(e.due_at_utc))))return fail('due_date_invalid');
  const severity=SEVERITY[e.severity];
  const confidence=Math.round(e.confidence*0.3);
  const evidence=e.evidence_refs.length?0:20;
  const overdue=e.due_at_utc&&Date.parse(e.due_at_utc)<Date.parse(input.as_of_utc)?10:0;
  const total=Math.min(100,severity+confidence+evidence+overdue);
  const band=total>=75?'urgent':total>=50?'high':total>=25?'medium':'low';
  results.push({exception_id:e.exception_id,score:total,band,components:{severity,confidence,evidence_gap:evidence,explicitly_overdue:overdue},requires_manual_review:!e.evidence_refs.length||e.confidence<50});
 }
 results.sort((a,b)=>b.score-a.score||a.exception_id.localeCompare(b.exception_id));
 const payload={report_type:'gst_exception_quality_risk_score',version:'1.0',as_of_utc:input.as_of_utc,provenance:{fixture_id:p.fixture_id,fixture_sha256:p.fixture_sha256,tool_version:p.tool_version},method:{severity_points:'critical 40, high 30, medium 20, low 10',confidence_points:'confidence percentage multiplied by 0.30 and rounded',evidence_gap_points:'20 when no evidence references are supplied',overdue_points:'10 only when an explicit due date precedes as_of_utc',bands:{urgent:'75-100',high:'50-74',medium:'25-49',low:'0-24'}},summary:{total:results.length,urgent:results.filter(x=>x.band==='urgent').length,high:results.filter(x=>x.band==='high').length,medium:results.filter(x=>x.band==='medium').length,low:results.filter(x=>x.band==='low').length,manual_review:results.filter(x=>x.requires_manual_review).length},results,limitations:['This is a transparent workflow-priority score, not a tax, legal, fraud or compliance risk assessment.','Severity, confidence, evidence references and due dates are supplied by the caller; no cause or deadline is inferred.','Scores do not establish liability, return correctness, eligibility, GSTN acceptance or filing priority.']};
 return {ok:true,status:'risk_score_generated',report:{...payload,report_sha256:digest(payload)},persisted:false};
}
function verify(report){
 if(!report||typeof report!=='object'||typeof report.report_sha256!=='string'||!/^[a-f0-9]{64}$/.test(report.report_sha256))return {ok:false,status:'report_invalid'};
 const p={};for(const k of Object.keys(report))if(k!=='report_sha256')p[k]=report[k];
 return digest(p)===report.report_sha256?{ok:true,status:'report_hash_verified'}:{ok:false,status:'report_hash_mismatch'};
}
module.exports={score,verify,SEVERITY:{...SEVERITY}};
