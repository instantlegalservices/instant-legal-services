const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
global.window=globalThis;
require('../assets/ils-gst-fixture-manifest.js');
require('../assets/ils-gst-fixture-integrity.js');
require('../assets/ils-gst-xlsx-package-preflight.js');
const {preflightWorkbook,MAX_XLSX_BYTES}=require('../assets/ils-gst-xlsx-local-preflight.js');
const encoder=new TextEncoder();
function zip(names){
 const locals=[],centrals=[];let offset=0;
 for(const name of names){
  const n=encoder.encode(name),data=encoder.encode('x');
  const local=new Uint8Array(31+n.length),lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0,true);lv.setUint16(8,0,true);
  lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,n.length,true);
  local.set(n,30);local.set(data,30+n.length);locals.push(local);
  const central=new Uint8Array(46+n.length),cv=new DataView(central.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);
  cv.setUint16(8,0,true);cv.setUint16(10,0,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);
  cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);central.set(n,46);centrals.push(central);
  offset+=local.length;
 }
 const cdSize=centrals.reduce((s,x)=>s+x.length,0),total=offset+cdSize;
 const out=new Uint8Array(total+22);let p=0;
 for(const x of locals){out.set(x,p);p+=x.length;}
 for(const x of centrals){out.set(x,p);p+=x.length;}
 const v=new DataView(out.buffer);v.setUint32(p,0x06054b50,true);v.setUint16(p+8,names.length,true);v.setUint16(p+10,names.length,true);
 v.setUint32(p+12,cdSize,true);v.setUint32(p+16,offset,true);return out;
}
(async()=>{
 const bytes=zip(['[Content_Types].xml','xl/workbook.xml','xl/worksheets/sheet1.xml']);
 const hash=Buffer.from(await webcrypto.subtle.digest('SHA-256',bytes)).toString('hex');
 const manifest={
  fixture_id:'synthetic-workbook-01',source_kind:'gstn_purchase_register_template',source_authority:'Synthetic test fixture',
  downloaded_at_utc:'2026-12-01T10:30:00Z',return_period:'2026-04',tool_version:'unknown',
  original_filename:'purchase-register.xlsx',
  redaction:{performed:true,reviewed_by:'reviewer-01',structure_preserved:true,sensitive_values_replaced:true},
  sha256:hash,notes:'Synthetic OOXML package only.'
 };
 function file(name,data=bytes){return {name,size:data.byteLength,arrayBuffer:async()=>data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)};}
 let result=await preflightWorkbook(file(manifest.original_filename),manifest,webcrypto);
 assert.equal(result.ok,true);
 assert.equal(result.status,'local_workbook_preflight_complete');
 assert.equal(result.package.entry_count,3);
 assert.equal(JSON.stringify(result).includes('sheet1.xml'),false);
 let reads=0;
 result=await preflightWorkbook({name:manifest.original_filename,size:bytes.byteLength,arrayBuffer:async()=>{reads++;return bytes.buffer.slice(0);}},manifest,webcrypto);
 assert.equal(result.ok,true);
 assert.equal(reads,1);
 result=await preflightWorkbook(file(manifest.original_filename,new TextEncoder().encode('tampered')),manifest,webcrypto);
 assert.equal(result.status,'integrity_rejected');
 assert.equal(result.error,'sha256_mismatch');
 result=await preflightWorkbook(file('wrong.txt'),manifest,webcrypto);
 assert.equal(result.error,'xlsx_or_xlsm_required');
 result=await preflightWorkbook(file(manifest.original_filename,new Uint8Array(MAX_XLSX_BYTES+1)),manifest,webcrypto);
 assert.equal(result.error,'xlsx_exceeds_25mb_limit');
 result=await preflightWorkbook(file(manifest.original_filename),{...manifest,source_kind:'gstr2b_json'},webcrypto);
 assert.equal(result.error,'source_kind_not_purchase_register');
 const badZip=new Uint8Array([1,2,3]);
 const badHash=Buffer.from(await webcrypto.subtle.digest('SHA-256',badZip)).toString('hex');
 result=await preflightWorkbook(file(manifest.original_filename,badZip),{...manifest,sha256:badHash},webcrypto);
 assert.equal(result.status,'package_rejected');
 assert.equal(result.error,'zip_end_record_missing');

 let structureReads=0;
 global.ILS_GST_XLSX_STRUCTURE_PREFLIGHT={inspectWorkbookStructure:async(snapshot,filename)=>{
  structureReads++;
  assert.equal(filename,manifest.original_filename);
  assert.equal(snapshot instanceof Uint8Array,true);
  assert.deepEqual(snapshot,bytes,'structure inspector must receive the exact integrity-verified byte snapshot');
  return {ok:true,status:'local_workbook_structure_inspection_complete',sheet_count:1,next_step:'official_gstn_template_contract_mapping_required',privacy:'in_memory_only'};
 }};
 let structureFileReads=0;
 result=await preflightWorkbook({name:manifest.original_filename,size:bytes.byteLength,arrayBuffer:async()=>{structureFileReads++;return bytes.buffer.slice(0);}},manifest,webcrypto);
 assert.equal(result.ok,true);
 assert.equal(result.status,'local_workbook_structure_preflight_complete');
 assert.equal(result.structure.sheet_count,1);
 assert.equal(result.next_step,'official_gstn_template_contract_mapping_required');
 assert.equal(structureReads,1);
 assert.equal(structureFileReads,1,'source file must be read only once across integrity and structure checks');
 global.ILS_GST_XLSX_STRUCTURE_PREFLIGHT={inspectWorkbookStructure:async()=>({ok:false,error:'worksheet_structure_invalid',status:'worksheet_rejected'})};
 result=await preflightWorkbook(file(manifest.original_filename),manifest,webcrypto);
 assert.equal(result.ok,false);
 assert.equal(result.status,'structure_rejected');
 assert.equal(result.error,'worksheet_structure_invalid');
 delete global.ILS_GST_XLSX_STRUCTURE_PREFLIGHT;
 console.log('GST local XLSX preflight tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
