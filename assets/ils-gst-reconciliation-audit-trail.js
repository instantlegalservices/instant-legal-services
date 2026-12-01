'use strict';
const crypto=require('node:crypto');
const ZERO='0'.repeat(64);
const TYPES=['task_created','assigned','status_changed','checklist_item_completed','evidence_attached','resolved','reopened'];
const STATES=['open','in_progress','blocked','resolved'];
const hash=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
function canonical(v){
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
}
function fail(error){return {ok:false,status:'audit_event_rejected',error};}
function validText(v,n){return typeof v==='string'&&!!v.trim()&&v.trim().length<=n;}
function validTime(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v)&&!Number.isNaN(Date.parse(v));}
function eventBody(e){const x={};for(const k of ['sequence','task_id','event_type','occurred_at_utc','actor_id','previous_hash','data'])x[k]=e[k];return x;}
function stateFrom(chain){
 let state={created:false,status:null,assignee:null,checklist:new Set(),evidence:null};
 for(const e of chain){
  const d=e.data||{};
  switch(e.event_type){
   case 'task_created':state.created=true;state.status='open';state.checklist=new Set(d.checklist_item_ids);break;
   case 'assigned':state.assignee=d.assignee_id;break;
   case 'status_changed':state.status=d.status;break;
   case 'checklist_item_completed':state.checklist.delete(d.item_id);break;
   case 'evidence_attached':state.evidence=d;break;
   case 'resolved':state.status='resolved';break;
   case 'reopened':state.status='open';state.evidence=null;break;
  }
 }
 return state;
}
function validateEventShape(e,expectedSeq,expectedPrev,taskId){
 if(!e||!Number.isSafeInteger(e.sequence)||e.sequence!==expectedSeq||e.task_id!==taskId||!TYPES.includes(e.event_type)||!validTime(e.occurred_at_utc)||!validText(e.actor_id,120)||e.previous_hash!==expectedPrev||!e.data||typeof e.data!=='object'||Array.isArray(e.data)||! /^[a-f0-9]{64}$/.test(e.event_hash||''))return false;
 return hash(canonical(eventBody(e)))===e.event_hash;
}
function append(chain,input){
 if(!Array.isArray(chain)||!input||typeof input!=='object')return fail('chain_and_event_required');
 const verified=verify(chain);if(!verified.ok)return fail('existing_chain_integrity_failed');
 const taskId=chain.length?chain[0].task_id:input.task_id;
 if(!validText(taskId,160)||input.task_id!==taskId||!TYPES.includes(input.event_type)||!validTime(input.occurred_at_utc)||!validText(input.actor_id,120)||!input.data||typeof input.data!=='object'||Array.isArray(input.data))return fail('event_shape_invalid');
 const state=stateFrom(chain),d=input.data;
 const allowed={
  task_created:['checklist_item_ids','fixture_id','fixture_sha256','tool_version'],
  assigned:['assignee_id','owner_role'],
  status_changed:['status'],
  checklist_item_completed:['item_id'],
  evidence_attached:['evidence_reference','evidence_sha256','evidence_kind'],
  resolved:['reviewer_id'],
  reopened:['reason_code']
 }[input.event_type];
 if(Object.keys(d).some(k=>!allowed.includes(k)))return fail('event_data_field_not_allowed');
 if(input.event_type==='task_created'){
  if(state.created||!Array.isArray(d.checklist_item_ids)||!d.checklist_item_ids.length||d.checklist_item_ids.length>30||new Set(d.checklist_item_ids).size!==d.checklist_item_ids.length||!d.checklist_item_ids.every(x=>Number.isSafeInteger(x)&&x>0)||!validText(d.fixture_id,100)||! /^[a-f0-9]{64}$/.test(d.fixture_sha256||'')||!validText(d.tool_version,80))return fail('task_creation_evidence_invalid');
 }else if(!state.created)return fail('task_must_be_created_first');
 if(input.event_type==='assigned'&&(!validText(d.assignee_id,120)||!validText(d.owner_role,80)))return fail('assignment_details_invalid');
 if(input.event_type==='status_changed'&&(!STATES.includes(d.status)||d.status==='resolved'||state.status==='resolved'))return fail('status_transition_invalid');
 if(input.event_type==='checklist_item_completed'&&(!state.checklist.has(d.item_id)||!Number.isSafeInteger(d.item_id)))return fail('checklist_item_invalid_or_already_completed');
 if(input.event_type==='evidence_attached'&&(!validText(d.evidence_reference,300)||! /^[a-f0-9]{64}$/.test(d.evidence_sha256||'')||!validText(d.evidence_kind,80)))return fail('evidence_details_invalid');
 if(input.event_type==='resolved'&&(state.status==='resolved'||state.checklist.size!==0||!state.evidence||!validText(d.reviewer_id,120)||d.reviewer_id===input.actor_id))return fail('resolution_requirements_not_met');
 if(input.event_type==='reopened'&&(state.status!=='resolved'||!validText(d.reason_code,120)))return fail('reopen_reason_required');
 const e={sequence:chain.length+1,task_id:taskId,event_type:input.event_type,occurred_at_utc:input.occurred_at_utc,actor_id:input.actor_id,previous_hash:chain.length?chain[chain.length-1].event_hash:ZERO,data:JSON.parse(JSON.stringify(d))};
 e.event_hash=hash(canonical(eventBody(e)));
 return {ok:true,status:'audit_event_appended_in_memory',event:e,chain:[...chain,e],persisted:false};
}
function verify(chain){
 if(!Array.isArray(chain))return fail('audit_chain_array_required');
 let previous=ZERO,taskId=null;
 for(let i=0;i<chain.length;i++){
  const e=chain[i];if(i===0)taskId=e&&e.task_id;
  if(!validateEventShape(e,i+1,previous,taskId))return {ok:false,status:'audit_chain_invalid',error:'event_hash_or_sequence_invalid',invalid_sequence:i+1};
  if(i===0&&e.event_type!=='task_created')return {ok:false,status:'audit_chain_invalid',error:'first_event_must_create_task',invalid_sequence:1};
  previous=e.event_hash;
 }
 // Replay the event stream through append's transition checks without trusting stored hashes.
 let replay=[];
 for(const e of chain){
  const r=append(replay,{task_id:e.task_id,event_type:e.event_type,occurred_at_utc:e.occurred_at_utc,actor_id:e.actor_id,data:e.data});
  if(!r.ok)return {ok:false,status:'audit_chain_invalid',error:r.error,invalid_sequence:e.sequence};
  replay=r.chain;
 }
 return {ok:true,status:'audit_chain_verified',event_count:chain.length,task_id:taskId||null,head_hash:previous};
}
module.exports={append,verify,canonical,TYPES:[...TYPES],STATES:[...STATES]};
