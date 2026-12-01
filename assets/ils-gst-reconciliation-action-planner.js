(function(root){
'use strict';
const STATES=['open','in_progress','blocked','resolved'];
const ROLES=['tax_professional','accountant','client','reviewer','admin'];
function fail(error){return {ok:false,status:'action_plan_blocked',error};}
function txt(v,n){return typeof v==='string'&&!!v.trim()&&v.trim().length<=n;}
function date(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===v;}
function plan(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return fail('planner_input_required');
 const a=input.exception_analysis,p=a&&a.provenance;
 if(!a||a.ok!==true||a.status!=='exception_analysis_complete'||!p||!txt(p.fixture_id,100)||! /^[a-f0-9]{64}$/.test(p.sha256||'')||!txt(p.tool_version,80)||!txt(p.return_period,7))return fail('verified_exception_analysis_required');
 if(!Array.isArray(a.rows)||!Array.isArray(a.manual_review_queue))return fail('exception_analysis_rows_required');
 if(!Array.isArray(input.action_catalog)||input.action_catalog.length>500)return fail('action_catalog_required');
 const catalog=new Map();
 for(const c of input.action_catalog){
  if(!c||!txt(c.exception_code,100)||!txt(c.action_id,100)||!txt(c.title,200)||!txt(c.description,1000)||!ROLES.includes(c.owner_role)||!Array.isArray(c.checklist)||c.checklist.length<1||c.checklist.length>30||!c.checklist.every(x=>txt(x,300)))return fail('action_catalog_entry_invalid');
  const k=c.exception_code.trim();if(catalog.has(k))return fail('duplicate_action_catalog_code');catalog.set(k,c);
 }
 const seen=new Set(),tasks=[],unplanned=[];
 for(const r of a.rows){
  if(!r||!Number.isSafeInteger(r.row_number)||r.row_number<2||!txt(r.exception_code,100)||!['urgent','review','routine'].includes(r.priority))return fail('exception_analysis_row_invalid');
  const k=r.row_number+'|'+r.exception_code;
  if(seen.has(k))return fail('duplicate_exception_task');
  seen.add(k);
  const c=catalog.get(r.exception_code);
  if(!c){unplanned.push({row_number:r.row_number,exception_code:r.exception_code,reason:'no_approved_action_template'});continue;}
  const due=input.due_dates&&input.due_dates[r.exception_code];
  if(!date(due))return fail('valid_due_date_required_for_catalogued_exception');
  tasks.push({task_id:c.action_id+'-'+r.row_number,fixture_id:p.fixture_id,fixture_sha256:p.sha256,tool_version:p.tool_version,return_period:p.return_period,
   row_number:r.row_number,exception_code:r.exception_code,priority:r.priority,title:c.title,description:c.description,owner_role:c.owner_role,
   assigned_to:null,due_date:due,status:'open',checklist:c.checklist.map((label,index)=>({item_id:index+1,label,completed:false})),
   resolution:{status:'pending',evidence_reference:null,evidence_sha256:null,reviewed_by:null}});
 }
 const manual=a.manual_review_queue.map(x=>({row_number:x.row_number,exception_code:x.exception_code,reason:'manual_review_required'}));
 return {ok:true,status:'action_plan_created',provenance:{fixture_id:p.fixture_id,sha256:p.sha256,tool_version:p.tool_version,return_period:p.return_period},
 summary:{source_exception_count:a.rows.length,planned_task_count:tasks.length,unplanned_exception_count:unplanned.length,manual_review_count:manual.length},
 tasks,unplanned_exceptions:unplanned,manual_review_queue:manual,
 execution:{auto_assigned:false,notifications_sent:false,records_persisted:false,external_actions_performed:false},
 controls:{assignment_requires_authorised_user:true,resolution_requires_evidence:true,overdue_status_not_inferred:true}};
}
function updateTask(task,change){
 if(!task||!change||typeof change!=='object')return fail('task_and_change_required');
 const next=JSON.parse(JSON.stringify(task));
 if(change.status!==undefined){if(!STATES.includes(change.status))return fail('invalid_task_status');next.status=change.status;}
 if(change.assigned_to!==undefined){if(change.assigned_to!==null&&!txt(change.assigned_to,120))return fail('invalid_assignee');next.assigned_to=change.assigned_to;}
 if(change.checklist!==undefined){
  if(!Array.isArray(change.checklist)||change.checklist.length!==next.checklist.length)return fail('checklist_shape_mismatch');
  for(let i=0;i<change.checklist.length;i++){if(!change.checklist[i]||change.checklist[i].item_id!==next.checklist[i].item_id||typeof change.checklist[i].completed!=='boolean')return fail('checklist_update_invalid');}
  next.checklist=change.checklist.map((x,i)=>({item_id:x.item_id,label:next.checklist[i].label,completed:x.completed}));
 }
 if(change.status==='resolved'){
  const e=change.resolution;
  if(!e||!txt(e.evidence_reference,300)||! /^[a-f0-9]{64}$/.test(e.evidence_sha256||'')||!txt(e.reviewed_by,120))return fail('resolution_evidence_required');
  if(next.checklist.some(x=>!x.completed))return fail('checklist_must_be_complete_before_resolution');
  next.resolution={status:'verified_by_reviewer',evidence_reference:e.evidence_reference,evidence_sha256:e.evidence_sha256,reviewed_by:e.reviewed_by};
 }
 return {ok:true,status:'task_update_validated',task:next,persisted:false};
}
const api={plan,updateTask,STATES:[...STATES],ROLES:[...ROLES]};
if(root)root.ILS_GST_RECONCILIATION_ACTION_PLANNER=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
