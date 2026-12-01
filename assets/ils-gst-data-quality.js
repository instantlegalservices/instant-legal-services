(function(root){
'use strict';
const DUPLICATE_SEPARATOR='|';
function resultIssue(code,severity,side,index,details={}){
 return {code,severity,side,record_index:index+1,...details};
}
function auditDocuments(inputs,side='input',options={}){
 const normalizer=root.ILS_GST_NORMALIZED_DOCUMENT;
 const gstinValidator=root.ILS_GSTIN_VALIDATOR;
 const resolver=root.ILS_GST_AMENDMENT_PARENT_RESOLVER;
 if(!normalizer||typeof normalizer.normalizeDocuments!=='function')return {ok:false,status:'quality_audit_unavailable',error:'normalized_document_module_not_loaded'};
 if(!gstinValidator||typeof gstinValidator.validateGSTIN!=='function')return {ok:false,status:'quality_audit_unavailable',error:'gstin_validator_module_not_loaded'};
 if(!resolver||typeof resolver.resolveAmendmentParents!=='function')return {ok:false,status:'quality_audit_unavailable',error:'amendment_parent_resolver_not_loaded'};
 let documents;
 try{documents=normalizer.normalizeDocuments(inputs);}
 catch(_error){return {ok:false,status:'quality_audit_rejected',error:'normalized_document_validation_failed',issues:[{code:'normalized_document_invalid',severity:'blocking',side,record_index:null}]};}
 const issues=[],seen=new Map(),referenceRecords=[];
 const roundingTolerance=options.reportedTotalTolerance===undefined?0.01:Number(options.reportedTotalTolerance);
 if(!Number.isFinite(roundingTolerance)||roundingTolerance<0||roundingTolerance>10)return {ok:false,status:'quality_audit_unavailable',error:'reported_total_tolerance_out_of_range'};
 documents.forEach((doc,index)=>{
  if(!doc.supplierGstin){
   issues.push(resultIssue('supplier_gstin_missing','blocking',side,index));
  }else{
   const validation=gstinValidator.validateGSTIN(doc.supplierGstin);
   if(!validation.valid)issues.push(resultIssue('supplier_gstin_invalid','blocking',side,index,{failed_checks:Object.keys(validation.checks).filter(key=>!validation.checks[key])}));
  }
  if(!doc.documentDate){
   issues.push(resultIssue('document_date_missing','blocking',side,index));
  }else{
   const date=doc.documentDate;
   if(date.slice(0,7)!==doc.returnPeriod)issues.push(resultIssue('document_date_outside_return_period','warning',side,index,{document_period:date.slice(0,7),return_period:doc.returnPeriod,reason:'Invoice date and GSTR return period can legitimately differ; manual review only'}));
  }
  const key=[doc.supplierGstin||'',doc.documentType,doc.documentNumber.trim().toUpperCase(),doc.documentDate||''].join(DUPLICATE_SEPARATOR);
  if(seen.has(key))issues.push(resultIssue('duplicate_document_identity','blocking',side,index,{first_record_index:seen.get(key)+1}));
  else seen.set(key,index);
  const signFields=['taxable','igst','cgst','sgst','cess'];
  const negative=signFields.filter(field=>doc.taxes[field]!==null&&doc.taxes[field]<0);
  const positive=signFields.filter(field=>doc.taxes[field]!==null&&doc.taxes[field]>0);
  if(doc.documentType==='invoice'&&negative.length)issues.push(resultIssue('negative_amount_on_invoice','warning',side,index,{fields:negative,reason:'Sign conventions vary by source; verify source document before changing signs'}));
  if(doc.documentType==='credit_note'&&positive.length)issues.push(resultIssue('positive_amount_on_credit_note','warning',side,index,{fields:positive,reason:'Some source exports use positive credit-note values; do not auto-negate'}));
  const heads=['igst','cgst','sgst','cess'];
  if(doc.taxes.totalTax!==null&&heads.every(field=>doc.taxes[field]!==null)){
   const derived=heads.reduce((sum,field)=>sum+doc.taxes[field],0);
   const difference=doc.taxes.totalTax-derived;
   if(Math.abs(difference)-roundingTolerance>1e-9)issues.push(resultIssue('reported_total_tax_variance','warning',side,index,{difference:Number(difference.toFixed(4)),tolerance:roundingTolerance,reason:'Retain source total and tax-head-derived total separately'}));
  }
  referenceRecords.push({id:doc.recordId,referenceKey:doc.documentNumber,isAmendment:doc.isAmendment,originalRef:doc.originalReference});
 });
 const amendmentResolution=options.checkAmendmentParents===false?{total:referenceRecords.length,resolved:0,parent_not_found:0,ambiguous_parent:0,parent_is_amendment:0,cycle_detected:0,records:[]}:resolver.resolveAmendmentParents(referenceRecords);
 amendmentResolution.records.forEach((entry,index)=>{
  if(entry.status==='parent_not_found'||entry.status==='ambiguous_parent'||entry.status==='parent_is_amendment'||entry.status==='cycle_detected'){
   issues.push(resultIssue('amendment_parent_'+entry.status,'blocking',side,index,{parent_status:entry.status}));
  }
 });
 const blocking=issues.filter(issue=>issue.severity==='blocking').length;
 const warnings=issues.length-blocking;
 return {
  ok:true,
  status:blocking?'quality_review_required':'quality_audit_complete',
  side,
  record_count:documents.length,
  blocking_issue_count:blocking,
  warning_count:warnings,
  issues,
  amendment_summary:{total:amendmentResolution.total,resolved:amendmentResolution.resolved,parent_not_found:amendmentResolution.parent_not_found,ambiguous_parent:amendmentResolution.ambiguous_parent,parent_is_amendment:amendmentResolution.parent_is_amendment,cycle_detected:amendmentResolution.cycle_detected},
  policy:{
   invalid_or_missing_gstin_blocks:true,
   missing_document_date_blocks:true,
   duplicate_document_identity_blocks:true,
   return_period_mismatch_warns_only:true,
   credit_note_sign_is_never_auto_changed:true,
   invoice_sign_is_never_auto_changed:true,
   reported_total_variance_warns_only:true,
   itc_eligibility_not_determined:true
  }
 };
}
const api={auditDocuments};
if(root)root.ILS_GST_DATA_QUALITY=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
