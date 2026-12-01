'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {performance}=require('node:perf_hooks');
const sandbox={window:{}};
for(const file of [
 'assets/ils-gstin-validator.js',
 'assets/ils-gst-normalized-document.js',
 'assets/ils-gst-amendment-parent-resolver.js',
 'assets/ils-gst-data-quality.js',
 'assets/ils-gst-reconciliation.js',
 'assets/ils-gst-normalized-reconciliation-adapter.js'
])vm.runInNewContext(fs.readFileSync(file,'utf8'),sandbox,{timeout:5000});
const adapter=sandbox.window.ILS_GST_NORMALIZED_RECONCILIATION_ADAPTER;
function makeDocument(id,index,duplicate=false){
 const invoice=duplicate?'DUP-'+String(index).padStart(6,'0'):'INV-'+String(index).padStart(6,'0');
 return {
  recordId:id+'-'+index,
  sourceSection:id==='books'?'B2B':'GSTR2B',
  returnPeriod:'2026-10',
  documentType:'invoice',
  itcBucket:'available',
  documentNumber:invoice,
  documentDate:'2026-10-05',
  supplierGstin:'27AAACR5055K1Z7',
  sourceRow:index+2,
  taxes:{taxable:1000+(index%997),igst:180+(index%997)*0.18,cgst:0,sgst:0,cess:0,totalTax:180+(index%997)*0.18}
 };
}
function makeBatch(size,id,duplicate=false){
 const docs=[];
 for(let i=0;i<size;i++)docs.push(makeDocument(id,i,duplicate));
 if(duplicate){
  for(let i=0;i<size;i++)docs[i].documentNumber='DUP-'+String(Math.floor(i/2)).padStart(6,'0');
 }
 return docs;
}
test('scales exact-match reconciliation to 1k, 5k and the 20k per-file limit',()=>{
 const metrics=[];
 for(const size of [1000,5000,20000]){
  const books=makeBatch(size,'books');
  const gst=makeBatch(size,'gst');
  const start=performance.now();
  const result=adapter.reconcileNormalized(books,gst,'gstr2b');
  const elapsedMs=Number((performance.now()-start).toFixed(2));
  assert.equal(result.ok,true);
  assert.equal(result.summary.books_rows,size);
  assert.equal(result.summary.gst_rows,size);
  assert.equal(result.summary.matched,size);
  assert.equal(result.summary.exact_matches,size);
  assert.equal(result.summary.mismatches,0);
  assert.equal(result.details.length,0);
  assert.ok(elapsedMs<60000,'20k benchmark should complete within a generous 60-second CI safety ceiling');
  metrics.push({records_per_side:size,elapsed_ms:elapsedMs,exact_matches:result.summary.exact_matches});
 }
 console.log('GST_SCALE_BENCHMARK '+JSON.stringify(metrics));
});
test('handles 20k duplicate-heavy rows without arbitrary invoice pairing',()=>{
 const size=20000;
 const books=makeBatch(size,'books',true);
 const gst=makeBatch(size,'gst',true);
 const start=performance.now();
 const result=adapter.reconcileNormalized(books,gst,'gstr2b');
 const elapsedMs=Number((performance.now()-start).toFixed(2));
 assert.equal(result.ok,false);
 assert.equal(result.error,'gst_data_quality_review_required');
 assert.equal(result.quality_issues.filter(issue=>issue.code==='duplicate_document_identity').length,size);
 assert.equal(result.quality_summary.books.blocking_issue_count,size/2);
 assert.equal(result.quality_summary.gst.blocking_issue_count,size/2);
 assert.ok(elapsedMs<60000,'20k duplicate-heavy benchmark should complete within a generous 60-second CI safety ceiling');
 console.log('GST_DUPLICATE_BENCHMARK '+JSON.stringify({records_per_side:size,elapsed_ms:elapsedMs,blocking_issues:result.quality_issues.length,books_blocking:result.quality_summary.books.blocking_issue_count,gst_blocking:result.quality_summary.gst.blocking_issue_count}));
});
test('preserves probable-match outcomes and ambiguity after indexed candidate lookup',()=>{
 const csv='gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess';
 const parse=sandbox.window.ILS_GST_RECONCILIATION.parseCSV;
 const books=parse(csv+'\n27AAAAA0000A1Z5,INV,P-1,2026-10-05,100,18,18,0,0,0');
 const gst=parse(csv+'\n29BBBBB0000B1Z4,INV,P-1,2026-10-05,100,18,18,0,0,0');
 const engine=sandbox.window.ILS_GST_RECONCILIATION;
 const probable=engine.reconcile(books,gst,'gstr2b');
 assert.equal(probable.summary.probable_matches,1);
 const ambiguousBooks=parse(csv+'\n27AAAAA0000A1Z5,INV,P-2,2026-10-05,100,18,18,0,0,0\n29BBBBB0000B1Z4,INV,P-2,2026-10-05,100,18,18,0,0,0');
 const ambiguousGST=parse(csv+'\n30CCCCC0000C1Z3,INV,P-2,2026-10-05,100,18,18,0,0,0');
 const ambiguous=engine.reconcile(ambiguousBooks,ambiguousGST,'gstr2b');
 assert.equal(ambiguous.summary.probable_matches,0);
 assert.equal(ambiguous.summary.duplicates_in_books,0);
 assert.equal(ambiguous.details.some(row=>row.status==='GST-only invoice'),true);
});
console.log('GST reconciliation performance regression tests passed.');
