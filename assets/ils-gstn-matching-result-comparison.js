(function(root){
'use strict';
const TAX_HEADS=['igst','cgst','sgst','cess'];
const CATEGORIES=['exact_match','partial_match','probable_match','unmatched'];
const REQUIRED=['supplierGstin','documentType','documentNumber','documentDate'];
function fail(code,extra){return Object.assign({ok:false,status:'comparison_not_ready',error:code},extra||{});}
function finite(value){return typeof value==='number'&&Number.isFinite(value);}
function validDate(value){
 if(typeof value!=='string'||!/^\\d{4}-\\d{2}-\\d{2}$/.test(value))return false;
 const d=new Date(value+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
function normalize(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return fail('normalized_document_required');
 const missing=[];
 for(const field of REQUIRED)if(typeof input[field]!=='string'||!input[field].trim())missing.push(field);
 if(typeof input.documentDate==='string'&&!validDate(input.documentDate))missing.push('documentDate_invalid');
 if(!finite(input.taxable))missing.push('taxable');
 const heads={};
 for(const head of TAX_HEADS){
  const value=input.taxHeads&&input.taxHeads[head];
  heads[head]=finite(value)?value:null;
  if(heads[head]===null)missing.push('taxHeads.'+head);
 }
 if(missing.length)return fail('required_comparison_evidence_missing',{missing_fields:[...new Set(missing)]});
 const supplierGstin=input.supplierGstin.trim().toUpperCase().replace(/\\s+/g,'');
 const documentType=input.documentType.trim().toLowerCase();
 const documentNumber=input.documentNumber.trim().toUpperCase();
 const derivedTotalTax=TAX_HEADS.reduce((sum,head)=>sum+heads[head],0);
 const reportedTotalTax=input.reportedTotalTax===undefined||input.reportedTotalTax===null?null:input.reportedTotalTax;
 if(reportedTotalTax!==null&&!finite(reportedTotalTax))return fail('reported_total_tax_invalid');
 return {ok:true,doc:{supplierGstin,documentType,documentNumber,documentDate:input.documentDate,taxable:input.taxable,taxHeads:heads,derivedTotalTax,reportedTotalTax}};
}
function tolerances(options){
 const raw=options&&options.taxHeadTolerance||{},out={};
 for(const head of TAX_HEADS){
  const value=raw[head]===undefined?0:Number(raw[head]);
  if(!Number.isFinite(value)||value<0||value>10)return null;
  out[head]=value;
 }
 const taxable=options&&options.taxableTolerance===undefined?0:Number(options.taxableTolerance);
 const reported=options&&options.reportedTotalTaxTolerance===undefined?0:Number(options.reportedTotalTaxTolerance);
 if(!Number.isFinite(taxable)||taxable<0||taxable>10||!Number.isFinite(reported)||reported<0||reported>10)return null;
 return {taxHeads:out,taxable,reportedTotalTax:reported};
}
function comparePair(leftInput,rightInput,options){
 options=options||{};
 if(options.ambiguous===true||options.candidateCount>1)return fail('candidate_pair_ambiguous',{manual_review_required:true,manual_review_exceptions:['multiple_candidate_records'],category:null});
 const left=normalize(leftInput),right=normalize(rightInput);
 if(!left.ok||!right.ok)return fail('comparison_evidence_incomplete',{manual_review_required:true,manual_review_exceptions:['required_source_evidence_missing'],category:null,left_missing:left.missing_fields||[],right_missing:right.missing_fields||[]});
 const tol=tolerances(options);
 if(!tol)return fail('tolerance_out_of_range');
 const a=left.doc,b=right.doc;
 const sameSupplier=a.supplierGstin===b.supplierGstin;
 const sameNumber=a.documentNumber===b.documentNumber;
 const sameType=a.documentType===b.documentType;
 const sameDate=a.documentDate===b.documentDate;
 const identityExact=sameSupplier&&sameNumber&&sameType&&sameDate;
 const coreIdentity=sameSupplier&&sameNumber;
 const taxableDifference=a.taxable-b.taxable;
 const taxHeadDifferences={};
 const mismatchedTaxHeads=[];
 for(const head of TAX_HEADS){
  taxHeadDifferences[head]=a.taxHeads[head]-b.taxHeads[head];
  if(Math.abs(taxHeadDifferences[head])>tol.taxHeads[head])mismatchedTaxHeads.push(head);
 }
 const totalTaxDifference=a.derivedTotalTax-b.derivedTotalTax;
 const taxableMismatch=Math.abs(taxableDifference)>tol.taxable;
 const reportedInconsistencies=[];
 for(const [side,doc] of [['left',a],['right',b]]){
  if(doc.reportedTotalTax!==null&&Math.abs(doc.reportedTotalTax-doc.derivedTotalTax)>tol.reportedTotalTax)reportedInconsistencies.push(side+'_reported_total_tax_differs_from_tax_heads');
 }
 const exceptions=[];
 if(!sameType||!sameDate)exceptions.push('document_type_or_date_conflict');
 if(taxableMismatch)exceptions.push('taxable_value_variance');
 if(mismatchedTaxHeads.length)exceptions.push('tax_head_variance');
 exceptions.push(...reportedInconsistencies);
 let category=null;
 if(identityExact)category=taxableMismatch||mismatchedTaxHeads.length?'partial_match':'exact_match';
 else if(coreIdentity)category='probable_match';
 else exceptions.push('candidate_identity_not_sufficient');
 if(!category)exceptions.push('classification_requires_human_confirmation');
 return {
  ok:true,status:category||'manual_review_required',category,
  category_scope:'ils_candidate_comparison_only_not_verified_gstn_result_semantics',
  manual_review_required:exceptions.length>0,
  manual_review_exceptions:exceptions,
  identity:{supplier_gstin_equal:sameSupplier,document_number_equal:sameNumber,document_type_equal:sameType,document_date_equal:sameDate,core_identity_equal:coreIdentity},
  financial_differences:{taxable:taxableDifference,derived_total_tax:totalTaxDifference,tax_heads:taxHeadDifferences,mismatched_tax_heads:mismatchedTaxHeads},
  tolerances:tol,
  source_reported_total_tax:{left:a.reportedTotalTax,right:b.reportedTotalTax,derived_left:a.derivedTotalTax,derived_right:b.derivedTotalTax},
  next_action:exceptions.length?'manual_review':'retain_comparison_result',
  privacy:'source_identifiers_and_document_values_not_echoed'
 };
}
function classifyUnmatched(side,reason){
 if(!['left','right'].includes(side))return fail('unmatched_side_invalid');
 if(typeof reason!=='string'||!reason.trim()||reason.length>120)return fail('unmatched_reason_required');
 return {ok:true,status:'unmatched',category:'unmatched',category_scope:'ils_candidate_comparison_only_not_verified_gstn_result_semantics',unmatched_side:side,reason:reason.trim(),manual_review_required:reason!=='no_candidate_found',manual_review_exceptions:reason==='no_candidate_found'?[]:['unmatched_reason_requires_confirmation'],next_action:reason==='no_candidate_found'?'retain_unmatched_exception':'manual_review',privacy:'source_identifiers_and_document_values_not_echoed'};
}
const api={TAX_HEADS:[...TAX_HEADS],CATEGORIES:[...CATEGORIES],comparePair,classifyUnmatched};
if(root)root.ILS_GSTN_MATCHING_RESULT_COMPARISON=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
