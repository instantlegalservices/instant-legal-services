const assert=require('node:assert/strict');
const zlib=require('node:zlib');
const {inspectOOXMLPackage}=require('../assets/ils-gst-xlsx-package-preflight.js');
const {extractWorkbookMetadataParts,crc32}=require('../assets/ils-gst-ooxml-metadata-extractor.js');
const enc=new TextEncoder();
function makeZip(entries,deflate=false){
 const locals=[],centrals=[];let offset=0;
 for(const [name,value] of Object.entries(entries)){
  const n=enc.encode(name),raw=enc.encode(value),packed=deflate?zlib.deflateRawSync(raw):raw;
  const method=deflate?8:0,crc=crc32(raw);
  const local=new Uint8Array(30+n.length+packed.length),lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(8,method,true);
  lv.setUint32(14,crc,true);lv.setUint32(18,packed.length,true);lv.setUint32(22,raw.length,true);lv.setUint16(26,n.length,true);
  local.set(n,30);local.set(packed,30+n.length);locals.push(local);
  const central=new Uint8Array(46+n.length),cv=new DataView(central.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(10,method,true);
  cv.setUint32(16,crc,true);cv.setUint32(20,packed.length,true);cv.setUint32(24,raw.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);
  central.set(n,46);centrals.push(central);offset+=local.length;
 }
 const cdSize=centrals.reduce((a,b)=>a+b.length,0),out=new Uint8Array(offset+cdSize+22);let p=0;
 for(const x of locals){out.set(x,p);p+=x.length;}for(const x of centrals){out.set(x,p);p+=x.length;}
 const v=new DataView(out.buffer);v.setUint32(p,0x06054b50,true);v.setUint16(p+8,locals.length,true);v.setUint16(p+10,locals.length,true);v.setUint32(p+12,cdSize,true);v.setUint32(p+16,offset,true);
 return out;
}
(async()=>{
 global.window=globalThis;
 global.ILS_GST_XLSX_PACKAGE_PREFLIGHT=require('../assets/ils-gst-xlsx-package-preflight.js');
 const entries={
  '[Content_Types].xml':'<?xml version="1.0"?><Types/>',
  'xl/workbook.xml':'<?xml version="1.0"?><workbook/>',
  'xl/_rels/workbook.xml.rels':'<Relationships/>',
  'xl/sharedStrings.xml':'<sst/>',
  'xl/styles.xml':'<styleSheet/>',
  'xl/worksheets/sheet1.xml':'<worksheet><sheetData/></worksheet>'
 };
 for(const deflate of [false,true]){
  const zip=makeZip(entries,deflate);
  assert.equal(inspectOOXMLPackage(zip,'official-template.xlsx').ok,true);
  const result=await extractWorkbookMetadataParts(zip,'official-template.xlsx');
  assert.equal(result.ok,true);
  assert.equal(result.part_count,5);
  assert.equal(result.parts['xl/workbook.xml'],'<?xml version="1.0"?><workbook/>');
  assert.equal(Object.keys(result.parts).some(x=>x.includes('sheet1')),false,'worksheet payload must not be extracted in metadata phase');
  assert.equal(result.privacy,'in_memory_only_no_upload_or_persistence');
  const withSheet=await extractWorkbookMetadataParts(zip,'official-template.xlsx',['xl/worksheets/sheet1.xml']);
  assert.equal(withSheet.ok,true);
  assert.equal(withSheet.requested_worksheet_count,1);
  assert.equal(withSheet.parts['xl/worksheets/sheet1.xml'],'<worksheet><sheetData/></worksheet>');
  const missingSheet=await extractWorkbookMetadataParts(zip,'official-template.xlsx',['xl/worksheets/missing.xml']);
  assert.equal(missingSheet.ok,false);
  assert.equal(missingSheet.error,'requested_part_missing');
 }
 const corrupt=makeZip(entries,false);const firstName=enc.encode('[Content_Types].xml');
 corrupt[30+firstName.length]^=1;
 const bad=await extractWorkbookMetadataParts(corrupt,'template.xlsx');
 assert.equal(bad.ok,false);
 assert.equal(bad.error,'part_crc_mismatch');
 assert.equal(crc32(enc.encode('123456789')),0xcbf43926);
 console.log('GST OOXML metadata extraction tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
