(function(root){
'use strict';
const HEADS=['igst','cgst','sgst','cess'];
const REQUIRED=['supplierGstin','documentType','documentNumber','documentDate'];
function resultError(code,details={}){return {ok:false,status:'normalized_reconciliation_not_run',error:code,...details};}
function normalizeBatch(input,normalizer){
 try{return {ok:true,documents:normalizer.normalizeDocuments(input)};}
 catch(_error){return resultError('normalized_document_validation_failed');}
}
function toLegacyParsed(documents){
 const headers=['gstin','document_type','invoice_number','document_date','taxable_value','total_tax','igst','cgst','sgst','cess'];
 const rows=documents.map(doc=>{
  const derivedTotal=HEADS.reduce((sum,head)=>sum+doc.taxes[head],0);
  return {gstin:doc.supplierGstin,document_type:doc.documentType,invoice_number:doc.documentNumber,document_date:doc.documentDate,taxable_value:String(doc.taxes.taxable),total_tax:String(derivedTotal),igst:String(doc.taxes.igst),cgst:String(doc.taxes.cgst),sgst:String(doc.taxes.sgst),cess:String(doc.taxes.cess)};
 });
 const rowNumbers=documents.map((doc,index)=>doc.sourceRow===null?index+2:doc.sourceRow);
 return {headers,rows,rowNumbers};
}
function validateEvidence(documents,side){
 const issues=[];
 documents.forEach((doc,index)=>{
  const missing=[];
  for(const field of REQUIRED)if(!doc[field])missing.push(field);
  if(doc.taxes.taxable===null)missing.push('taxable');
  for(const head of HEADS)if(doc.taxes[head]===null)missing.push(head);
  if(missing.length)issues.push({side,index:index+1,missing_fields:missing});
 });
 return issues;
}
function reconcileNormalized(booksInput,gstInput,mode='itc',options={}){
 const normalizer=root.ILS_GST_NORMALIZED_DOCUMENT;
 const engine=root.ILS_GST_RECONCILIATION;
 const quality=root.ILS_GST_DATA_QUALITY;
 if(!normalizer||typeof normalizer.normalizeDocuments!=='function')return resultError('normalized_document_module_not_loaded');
 if(!engine||typeof engine.reconcile!=='function')return resultError('legacy_reconciliation_engine_not_loaded');
 if(!quality||typeof quality.auditDocuments!=='function')return resultError('gst_data_quality_module_not_loaded');
 const books=normalizeBatch(booksInput,normalizer);
 if(!books.ok)return books;
 const gst=normalizeBatch(gstInput,normalizer);
 if(!gst.ok)return gst;
 const booksQuality=quality.auditDocuments(books.documents,'books',{...options.qualityOptions,checkAmendmentParents:true});
 const gstQuality=quality.auditDocuments(gst.documents,'gst',{...options.qualityOptions,checkAmendmentParents:true});
 if(!booksQuality.ok||!gstQuality.ok)return resultError('gst_data_quality_audit_unavailable',{quality_errors:[booksQuality.ok?null:booksQuality.error,gstQuality.ok?null:gstQuality.error]});
 const qualityIssues=[...booksQuality.issues,...gstQuality.issues];
 const blockingQualityIssues=qualityIssues.filter(issue=>issue.severity==='blocking');
 if(blockingQualityIssues.length)return resultError('gst_data_quality_review_required',{
  quality_summary:{books:{record_count:booksQuality.record_count,blocking_issue_count:booksQuality.blocking_issue_count,warning_count:booksQuality.warning_count},gst:{record_count:gstQuality.record_count,blocking_issue_count:gstQuality.blocking_issue_count,warning_count:gstQuality.warning_count}},
  quality_issues:qualityIssues
 });
 const evidenceIssues=[...validateEvidence(books.documents,'books'),...validateEvidence(gst.documents,'gst')];
 if(evidenceIssues.length)return resultError('required_comparison_evidence_missing',{evidence_issues:evidenceIssues});
 try{
  const booksParsed=toLegacyParsed(books.documents),gstParsed=toLegacyParsed(gst.documents);
  const reconciliation=engine.reconcile(booksParsed,gstParsed,mode,options);
  const reportedTotalDiscrepancies=[...books.documents,...gst.documents].filter(doc=>doc.taxes.totalTax!==null&&Math.abs(doc.taxes.totalTax-HEADS.reduce((sum,head)=>sum+doc.taxes[head],0))>0.0000001).length;
  return {
   ok:true,status:'normalized_documents_reconciled',compatibility_scope:'existing_ils_csv_reconciliation_rules',gstn_parity_claimed:false,
   summary:reconciliation.summary,details:reconciliation.details,
   input_metadata:{books_records:books.documents.length,gst_records:gst.documents.length,books_reported_total_tax_discrepancies:books.documents.filter(doc=>doc.taxes.totalTax!==null&&Math.abs(doc.taxes.totalTax-HEADS.reduce((sum,head)=>sum+doc.taxes[head],0))>0.0000001).length,gst_reported_total_tax_discrepancies:gst.documents.filter(doc=>doc.taxes.totalTax!==null&&Math.abs(doc.taxes.totalTax-HEADS.reduce((sum,head)=>sum+doc.taxes[head],0))>0.0000001).length,source_rows_preserved:true,source_sections_preserved_in_input:true},
   quality_summary:{books:{record_count:booksQuality.record_count,blocking_issue_count:0,warning_count:booksQuality.warning_count},gst:{record_count:gstQuality.record_count,blocking_issue_count:0,warning_count:gstQuality.warning_count}},
   quality_warnings:qualityIssues.filter(issue=>issue.severity==='warning'),
   warnings:reportedTotalDiscrepancies?['One or more source-reported totalTax values differ from the tax-head-derived total; reconciliation uses the sum of IGST, CGST, SGST and Cess.']:[],
   limitations:['This adapter invokes the existing ILS CSV reconciliation engine; it does not independently implement GSTN matching.','Incomplete identity, taxable value or tax-head evidence blocks the adapter rather than treating unknown tax heads as zero.','Official GSTN workbook/output fixtures are still required to establish portal parity.']
  };
 }catch(_error){return resultError('legacy_reconciliation_rejected_normalized_input');}
}
const api={HEADS:[...HEADS],reconcileNormalized};
if(root)root.ILS_GST_NORMALIZED_RECONCILIATION_ADAPTER=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
