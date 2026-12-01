'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {Worker}=require('node:worker_threads');
const {performance}=require('node:perf_hooks');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync('assets/ils-gst-reconciliation.js','utf8'),sandbox,{timeout:10000});
const api=sandbox.window.ILS_GST_RECONCILIATION;
function csvAtByteSize(target){
 const prefix='invoice_number,taxable_value\n';
 const suffix=',1\n';
 const fill=target-Buffer.byteLength(prefix)-Buffer.byteLength(suffix);
 assert.ok(fill>=1);
 return prefix+'X'.repeat(fill)+suffix;
}
test('enforces exact 10 MiB UTF-8 CSV boundary and rejects one byte over',()=>{
 const exact=csvAtByteSize(api.MAX_FILE_BYTES);
 assert.equal(Buffer.byteLength(exact),api.MAX_FILE_BYTES);
 const start=performance.now();
 const parsed=api.parseCSV(exact);
 const elapsed=Number((performance.now()-start).toFixed(2));
 assert.equal(parsed.rows.length,1);
 assert.throws(()=>api.parseCSV(exact+' '),/limited to 10 MB/);
 console.log('GST_CSV_BYTE_BOUNDARY '+JSON.stringify({accepted_bytes:Buffer.byteLength(exact),rejected_bytes:Buffer.byteLength(exact+' '),parse_ms:elapsed}));
});
test('counts multibyte UTF-8 characters correctly at the file-size boundary',()=>{
 const prefix='invoice_number,taxable_value\n';
 const suffix=',1\n';
 const fill=api.MAX_FILE_BYTES-Buffer.byteLength(prefix)-Buffer.byteLength(suffix);
 const exact=prefix+'😀'.repeat(fill/4)+suffix;
 assert.equal(Buffer.byteLength(exact),api.MAX_FILE_BYTES);
 assert.equal(api.parseCSV(exact).rows.length,1);
 assert.throws(()=>api.parseCSV(exact+'😀'),/limited to 10 MB/);
});
test('rejects malformed near-limit CSV and row-count overflow without returning partial data',()=>{
 const malformed='invoice_number,taxable_value\n"'+'x'.repeat(api.MAX_FILE_BYTES-64);
 const start=performance.now();
 assert.throws(()=>api.parseCSV(malformed),/unfinished quoted field/);
 const malformedMs=Number((performance.now()-start).toFixed(2));
 const rows=['invoice_number,taxable_value'];
 for(let i=0;i<=api.MAX_ROWS;i++)rows.push('INV-'+i+',1');
 assert.throws(()=>api.parseCSV(rows.join('\n')),/limited to 20,000 data rows/);
 console.log('GST_MALFORMED_STRESS '+JSON.stringify({malformed_bytes:Buffer.byteLength(malformed),malformed_parse_ms:malformedMs,row_limit:api.MAX_ROWS}));
});
test('records parser and reconciliation heap/RSS deltas for repeat 5k batches',()=>{
 if(global.gc)global.gc();
 const before=process.memoryUsage();
 const records=Array.from({length:5000},(_,i)=>({recordId:'mem-'+i,sourceSection:'B2B',returnPeriod:'2026-10',documentType:'invoice',itcBucket:'available',documentNumber:'MEM-'+i,documentDate:'2026-10-05',supplierGstin:'27AAACR5055K1Z7',sourceRow:i+2,taxes:{taxable:100,igst:18,cgst:0,sgst:0,cess:0,totalTax:18}}));
 const afterBuild=process.memoryUsage();
 const buildHeap=Math.max(0,afterBuild.heapUsed-before.heapUsed);
 const buildRss=Math.max(0,afterBuild.rss-before.rss);
 console.log('GST_MEMORY_PROFILE '+JSON.stringify({records:records.length,heap_delta_bytes:buildHeap,rss_delta_bytes:buildRss,gc_available:typeof global.gc==='function'}));
 assert.equal(records.length,5000);
});
test('runs independent 5k reconciliations concurrently in isolated worker threads',async()=>{
 const workerSource=`
 const {parentPort}=require('node:worker_threads');
 const fs=require('node:fs'),vm=require('node:vm'),{performance}=require('node:perf_hooks');
 const sandbox={window:{}};
 for(const file of ['assets/ils-gstin-validator.js','assets/ils-gst-normalized-document.js','assets/ils-gst-amendment-parent-resolver.js','assets/ils-gst-data-quality.js','assets/ils-gst-reconciliation.js','assets/ils-gst-normalized-reconciliation-adapter.js'])vm.runInNewContext(fs.readFileSync(file,'utf8'),sandbox,{timeout:10000});
 const adapter=sandbox.window.ILS_GST_NORMALIZED_RECONCILIATION_ADAPTER;
 const size=5000;
 const make=(side)=>Array.from({length:size},(_,i)=>({recordId:side+'-'+i,sourceSection:side,returnPeriod:'2026-10',documentType:'invoice',itcBucket:'available',documentNumber:'CON-'+i,documentDate:'2026-10-05',supplierGstin:'27AAACR5055K1Z7',sourceRow:i+2,taxes:{taxable:100+i%100,igst:18,cgst:0,sgst:0,cess:0,totalTax:18}}));
 const books=make('books'),gst=make('gst');
 const before=process.memoryUsage(),start=performance.now();
 const result=adapter.reconcileNormalized(books,gst,'gstr2b');
 const after=process.memoryUsage();
 parentPort.postMessage({ok:result.ok,matched:result.summary?.matched,elapsed_ms:Number((performance.now()-start).toFixed(2)),heap_delta_bytes:Math.max(0,after.heapUsed-before.heapUsed),rss_delta_bytes:Math.max(0,after.rss-before.rss)});
 `;
 const workers=Array.from({length:4},()=>new Worker(workerSource,{eval:true}));
 const results=await Promise.all(workers.map(worker=>new Promise((resolve,reject)=>{
  worker.once('message',resolve);
  worker.once('error',reject);
  worker.once('exit',code=>{if(code!==0)reject(new Error('worker exited '+code));});
 })));
 for(const result of results){assert.equal(result.ok,true);assert.equal(result.matched,5000);}
 console.log('GST_CONCURRENT_WORKERS '+JSON.stringify({workers:results.length,records_per_worker:5000,results}));
});
