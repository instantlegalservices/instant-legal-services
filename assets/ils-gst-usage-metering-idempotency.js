'use strict';
const fail=error=>({ok:false,error});
const validText=(v,max=160)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
function initialLedger(periodId){if(!validText(periodId))throw new TypeError('period_id_invalid');return {period_id:periodId,committed_count:0,reservations:[],idempotency:[]};}
function reserve(input){
 if(!input||!input.ledger||!input.authorization||!input.entitlement||!input.request)return fail('reservation_input_required');
 const {ledger,authorization,entitlement,request}=input;
 if(!validText(ledger.period_id)||!Number.isSafeInteger(ledger.committed_count)||ledger.committed_count<0||!Array.isArray(ledger.reservations)||!Array.isArray(ledger.idempotency))return fail('ledger_invalid');
 if(!validText(request.idempotency_key)||!validText(request.request_fingerprint,256)||!validText(request.reservation_id))return fail('request_identity_invalid');
 if(!authorization.server_authorized||(entitlement.requires_payment===true&&!authorization.payment_verified))return fail('authorization_or_payment_required');
 if(entitlement.requires_payment!==true&&entitlement.requires_payment!==false)return fail('entitlement_invalid');
 if(entitlement.entitlement_period_id!==ledger.period_id)return fail('entitlement_period_mismatch');
 const prior=ledger.idempotency.find(x=>x.key===request.idempotency_key);
 if(prior){if(prior.fingerprint!==request.request_fingerprint)return fail('idempotency_key_reused_with_different_request');return {ok:true,replayed:true,result:prior.result,ledger};}
 if(ledger.reservations.some(x=>x.id===request.reservation_id))return fail('reservation_id_conflict');
 const record={id:request.reservation_id,key:request.idempotency_key,fingerprint:request.request_fingerprint,status:'reserved',period_id:ledger.period_id,charge_minor:entitlement.charge_minor};
 const result={reservation_id:record.id,status:'reserved',period_id:record.period_id};
 const next={...ledger,reservations:[...ledger.reservations,record],idempotency:[...ledger.idempotency,{key:request.idempotency_key,fingerprint:request.request_fingerprint,result}]};
 return {ok:true,replayed:false,result,ledger:next};
}
function settle(input){
 if(!input||!input.ledger||!input.reservation_id||!['succeeded','failed'].includes(input.outcome))return fail('settlement_input_invalid');
 const {ledger,reservation_id,outcome}=input;
 if(!Array.isArray(ledger.reservations)||!Number.isSafeInteger(ledger.committed_count)||ledger.committed_count<0)return fail('ledger_invalid');
 const index=ledger.reservations.findIndex(x=>x.id===reservation_id);
 if(index<0)return fail('reservation_not_found');
 const current=ledger.reservations[index];
 if(current.status!=='reserved'){
  if(current.status===outcome)return {ok:true,replayed:true,result:{reservation_id,status:current.status,usage_consumed:current.status==='succeeded'},ledger};
  return fail('reservation_already_settled');
 }
 const updated={...current,status:outcome};
 const reservations=ledger.reservations.map((x,i)=>i===index?updated:x);
 const next={...ledger,committed_count:ledger.committed_count+(outcome==='succeeded'?1:0),reservations};
 return {ok:true,replayed:false,result:{reservation_id,status:outcome,usage_consumed:outcome==='succeeded'},ledger:next};
}
module.exports={initialLedger,reserve,settle};
