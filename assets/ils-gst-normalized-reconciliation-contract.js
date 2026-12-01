(function(root){
'use strict';
const HEADS=['igst','cgst','sgst','cess'];
const REQUIRED=['supplierGstin','documentType','documentNumber','documentDate'];
function fail(code){return {ok:false,status:'comparison_not_ready',error:code};}
function finiteOrNull(value){return value===null||value===undefined?null:(typeof value==='number'&&Number.isFinite(value)?value:null);}
function prepareDocument(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return fail('normalized_document_required');
 const missing=[];
 for(const field of REQUIRED)if(typeof input[field]!=='string'||!input[field].trim())missing.push(field);
 const taxable=finiteOrNull(input.taxes&&input.taxes.taxable);
 if(taxable===null)missing.push('taxable');
 const heads={};
 for(const head of HEADS){
  heads[head]=finiteOrNull(input.taxes&&input.taxes[head]);
  if(heads[head]===null)missing.push(head);
 }
 if(missing.length)return {...fail('required_comparison_evidence_missing'),missing_fields:[...new Set(missing)]};
 const derivedTotalTax=HEADS.reduce((sum,head)=>sum+heads[head],0);
 const reportedTotalTax=finiteOrNull(input.taxes&&input.taxes.totalTax);
 return {
  ok:true,status:'comparison_ready',
  comparison:{
   recordId:input.recordId,
   supplierGstin:input.supplierGstin.trim().toUpperCase().replace(/\\s+/g,''),
   documentType:input.documentType.trim().toLowerCase(),
   documentNumber:input.documentNumber.trim(),
   documentDate:input.documentDate,
   taxable,
   taxHeads:heads,
   totalTax:derivedTotalTax,
   totalTaxBasis:'derived_from_igst_cgst_sgst_cess',
   reportedTotalTax,
   reportedTotalTaxDifference:reportedTotalTax===null?null:reportedTotalTax-derivedTotalTax,
   sourceSection:input.sourceSection||null,
   returnPeriod:input.returnPeriod||null,
   itcBucket:input.itcBucket||'unknown',
   sourceRow:input.sourceRow??null,
   isAmendment:input.isAmendment===true,
   originalReference:input.originalReference||null
  }
 };
}
function compareDocuments(leftInput,rightInput,options={}){
 const left=prepareDocument(leftInput),right=prepareDocument(rightInput);
 if(!left.ok||!right.ok)return {ok:false,status:'comparison_not_ready',left_error:left.ok?null:left.error,right_error:right.ok?null:right.error,left_missing:left.missing_fields||[],right_missing:right.missing_fields||[]};
 const a=left.comparison,b=right.comparison;
 const raw=options.taxHeadTolerance||{},tolerance={};
 for(const head of HEADS){
  const value=raw[head]===undefined?0:Number(raw[head]);
  if(!Number.isFinite(value)||value<0||value>10)return fail('tax_head_tolerance_out_of_range');
  tolerance[head]=value;
 }
 const differences={
  supplierGstin:a.supplierGstin===b.supplierGstin?0:1,
  documentType:a.documentType===b.documentType?0:1,
  documentNumber:a.documentNumber===b.documentNumber?0:1,
  documentDate:a.documentDate===b.documentDate?0:1,
  taxable:a.taxable-b.taxable,
  totalTax:a.totalTax-b.totalTax
 };
 const taxHeadDifferences={};
 for(const head of HEADS)taxHeadDifferences[head]=a.taxHeads[head]-b.taxHeads[head];
 const identityFields=['supplierGstin','documentType','documentNumber','documentDate'];
 const identityMismatch=identityFields.filter(field=>differences[field]!==0);
 const taxableMismatch=differences.taxable!==0;
 const totalTaxMismatch=differences.totalTax!==0;
 const taxHeadMismatches=HEADS.filter(head=>Math.abs(taxHeadDifferences[head])>tolerance[head]);
 const anyVariance=identityMismatch.length>0||taxableMismatch||totalTaxMismatch||taxHeadMismatches.length>0;
 return {
  ok:true,
  status:anyVariance?'comparison_variance':'all_parameters_equal',
  classification:anyVariance?'variance':'equal',
  classificationScope:'ils_parameter_comparison_only_not_gstn_match_category',
  parameter_count:7,
  compared_parameters:{supplierGstin:true,documentType:true,documentNumber:true,documentDate:true,taxable:true,totalTax:true,taxHeads:true},
  differences,
  tax_head_differences:taxHeadDifferences,
  tax_head_tolerance:tolerance,
  mismatched_tax_heads:taxHeadMismatches,
  identity_mismatches:identityMismatch,
  taxable_mismatch:taxableMismatch,
  total_tax_mismatch:totalTaxMismatch,
  source_evidence:{
   left:{recordId:a.recordId,sourceSection:a.sourceSection,returnPeriod:a.returnPeriod,itcBucket:a.itcBucket,sourceRow:a.sourceRow,isAmendment:a.isAmendment,originalReference:a.originalReference,reportedTotalTaxDifference:a.reportedTotalTaxDifference},
   right:{recordId:b.recordId,sourceSection:b.sourceSection,returnPeriod:b.returnPeriod,itcBucket:b.itcBucket,sourceRow:b.sourceRow,isAmendment:b.isAmendment,originalReference:b.originalReference,reportedTotalTaxDifference:b.reportedTotalTaxDifference}
  },
  warning:'This compares normalized evidence only. It does not reproduce GSTN result buckets, pair documents, determine ITC eligibility, or establish GSTN parity.'
 };
}
const api={HEADS:[...HEADS],prepareDocument,compareDocuments};
if(root)root.ILS_GST_NORMALIZED_RECONCILIATION_CONTRACT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
