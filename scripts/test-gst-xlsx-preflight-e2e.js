const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const encoder=new TextEncoder();
global.window=globalThis;
require('../assets/ils-gst-fixture-manifest.js');
require('../assets/ils-gst-fixture-integrity.js');
global.ILS_GST_XLSX_PACKAGE_PREFLIGHT=require('../assets/ils-gst-xlsx-package-preflight.js');
global.ILS_GST_OOXML_METADATA_EXTRACTOR=require('../assets/ils-gst-ooxml-metadata-extractor.js');
global.ILS_GST_OOXML_WORKBOOK_INSPECTOR=require('../assets/ils-gst-ooxml-workbook-inspector.js');
global.ILS_GST_OOXML_WORKSHEET_INSPECTOR=require('../assets/ils-gst-ooxml-worksheet-inspector.js');
global.ILS_GST_XLSX_STRUCTURE_PREFLIGHT=require('../assets/ils-gst-xlsx-structure-preflight.js');
const {preflightWorkbook}=require('../assets/ils-gst-xlsx-local-preflight.js');
const {crc32}=global.ILS_GST_OOXML_METADATA_EXTRACTOR;
function makeZip(entries){
 const locals=[],centrals=[];let offset=0;
 for(const [name,value] of Object.entries(entries)){
  const n=encoder.encode(name),raw=encoder.encode(value),crc=crc32(raw);
  const local=new Uint8Array(30+n.length+raw.length),lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint32(14,crc,true);
  lv.setUint32(18,raw.length,true);lv.setUint32(22,raw.length,true);lv.setUint16(26,n.length,true);
  local.set(n,30);local.set(raw,30+n.length);locals.push(local);
  const central=new Uint8Array(46+n.length),cv=new DataView(central.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);
  cv.setUint32(16,crc,true);cv.setUint32(20,raw.length,true);cv.setUint32(24,raw.length,true);
  cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);central.set(n,46);centrals.push(central);
  offset+=local.length;
 }
 const cdSize=centrals.reduce((n,x)=>n+x.length,0),out=new Uint8Array(offset+cdSize+22);let p=0;
 for(const x of locals){out.set(x,p);p+=x.length;}for(const x of centrals){out.set(x,p);p+=x.length;}
 const v=new DataView(out.buffer);v.setUint32(p,0x06054b50,true);v.setUint16(p+8,locals.length,true);v.setUint16(p+10,locals.length,true);
 v.setUint32(p+12,cdSize,true);v.setUint32(p+16,offset,true);return out;
}
const entries={
 '[Content_Types].xml':'<Types><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 'xl/workbook.xml':'<workbook xmlns:r="urn:rel"><sheets><sheet name="Redacted" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/styles.xml':'<styleSheet><cellXfs count="1"><xf/></cellXfs></styleSheet>',
 'xl/worksheets/sheet1.xml':'<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>redacted</t></is></c></row></sheetData></worksheet>'
};
(async()=>{
 const bytes=makeZip(entries),hash=Buffer.from(await webcrypto.subtle.digest('SHA-256',bytes)).toString('hex');
 const manifest={fixture_id:'synthetic-e2e-01',source_kind:'gstn_purchase_register_template',source_authority:'Synthetic test fixture',downloaded_at_utc:'2026-12-01T10:30:00Z',return_period:'2026-04',tool_version:'synthetic-fixture',original_filename:'purchase-register.xlsx',redaction:{performed:true,reviewed_by:'test-reviewer',structure_preserved:true,sensitive_values_replaced:true},sha256:hash,notes:'Synthetic end-to-end fixture; not official GSTN evidence.'};
 let reads=0;
 const result=await preflightWorkbook({name:manifest.original_filename,size:bytes.byteLength,arrayBuffer:async()=>{reads++;return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);}},manifest,webcrypto);
 assert.equal(result.ok,true,JSON.stringify(result));
 assert.equal(result.status,'local_workbook_structure_preflight_complete');
 assert.equal(result.structure.sheet_count,1);
 assert.equal(result.structure.sheets[0].cell_count,1);
 assert.equal(result.structure.sheets[0].row_count,1);
 assert.equal(result.structure.next_step,'official_gstn_template_contract_mapping_required');
 assert.equal(reads,1,'full pipeline must read the source file exactly once');
 assert.equal(JSON.stringify(result).includes('redacted'),false,'cell values must not escape');
 const tampered=bytes.slice();tampered[tampered.length-1]^=1;
 const rejected=await preflightWorkbook({name:manifest.original_filename,size:tampered.byteLength,arrayBuffer:async()=>tampered.buffer.slice(0)},manifest,webcrypto);
 assert.equal(rejected.ok,false);
 assert.equal(rejected.status,'integrity_rejected');
 assert.equal(rejected.error,'sha256_mismatch');
 console.log('GST end-to-end local workbook preflight tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
