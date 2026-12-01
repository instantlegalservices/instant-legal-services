'use strict';
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const zlib=require('node:zlib');
global.window=globalThis;
global.ILS_GST_FIXTURE_MANIFEST=require('../assets/ils-gst-fixture-manifest.js');
global.ILS_GST_FIXTURE_INTEGRITY=require('../assets/ils-gst-fixture-integrity.js');
global.ILS_GST_XLSX_PACKAGE_PREFLIGHT=require('../assets/ils-gst-xlsx-package-preflight.js');
global.ILS_GST_OOXML_METADATA_EXTRACTOR=require('../assets/ils-gst-ooxml-metadata-extractor.js');
global.ILS_GST_OOXML_WORKBOOK_INSPECTOR=require('../assets/ils-gst-ooxml-workbook-inspector.js');
global.ILS_GST_OOXML_WORKSHEET_INSPECTOR=require('../assets/ils-gst-ooxml-worksheet-inspector.js');
const {inspectPurchaseRegisterHeaderRows}=require('../assets/ils-gst-xlsx-header-inspector.js');
const enc=new TextEncoder();
function zip(entries){
 const locals=[],centrals=[];let offset=0;
 for(const [name,value] of Object.entries(entries)){
  const n=enc.encode(name),raw=enc.encode(value),packed=zlib.deflateRawSync(raw),method=8;
  const crc=global.ILS_GST_OOXML_METADATA_EXTRACTOR.crc32(raw);
  const local=new Uint8Array(30+n.length+packed.length),lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(8,method,true);lv.setUint32(14,crc,true);lv.setUint32(18,packed.length,true);lv.setUint32(22,raw.length,true);lv.setUint16(26,n.length,true);local.set(n,30);local.set(packed,30+n.length);locals.push(local);
  const central=new Uint8Array(46+n.length),cv=new DataView(central.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(10,method,true);cv.setUint32(16,crc,true);cv.setUint32(20,packed.length,true);cv.setUint32(24,raw.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);central.set(n,46);centrals.push(central);offset+=local.length;
 }
 const cdSize=centrals.reduce((sum,x)=>sum+x.length,0),out=new Uint8Array(offset+cdSize+22);let pos=0;
 for(const x of locals){out.set(x,pos);pos+=x.length;}for(const x of centrals){out.set(x,pos);pos+=x.length;}
 const view=new DataView(out.buffer);view.setUint32(pos,0x06054b50,true);view.setUint16(pos+8,locals.length,true);view.setUint16(pos+10,locals.length,true);view.setUint32(pos+12,cdSize,true);view.setUint32(pos+16,offset,true);return out;
}
const entries={
 '[Content_Types].xml':'<Types><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 'xl/workbook.xml':'<workbook xmlns:r="urn:rel"><sheets><sheet name="Purchase Register" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/sharedStrings.xml':'<sst count="5" uniqueCount="5"><si><t>Supplier GSTIN</t></si><si><t>Document Type</t></si><si><t>Document Number</t></si><si><t>Invoice Date</t></si><si><t>SECRET-TAXPAYER-VALUE</t></si></sst>',
 'xl/styles.xml':'<styleSheet><cellXfs count="1"><xf numFmtId="0"/></cellXfs></styleSheet>',
 'xl/worksheets/sheet1.xml':'<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row><row r="2"><c r="A2" t="s"><v>4</v></c></row></sheetData></worksheet>'
};
function makeManifest(bytes,kind='gstn_purchase_register_template'){
 return {fixture_id:'synthetic-template-header-test',source_kind:kind,source_authority:'Synthetic test fixture',downloaded_at_utc:'2026-12-01T00:00:00Z',return_period:'2026-10',tool_version:'synthetic-only',original_filename:'official-template.xlsx',redaction:{performed:true,reviewed_by:'test',structure_preserved:true,sensitive_values_replaced:true},sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
}
function makeFile(bytes){return {name:'official-template.xlsx',size:bytes.byteLength,arrayBuffer:async()=>bytes.slice().buffer};}
(async()=>{
 const bytes=zip(entries),manifest=makeManifest(bytes);
 const result=await inspectPurchaseRegisterHeaderRows(makeFile(bytes),manifest,[{sheet_index:1,row_number:1}],crypto.webcrypto);
 assert.equal(result.ok,true,JSON.stringify(result));
 assert.deepEqual(result.header_rows[0].cells.map(cell=>cell.text),['Supplier GSTIN','Document Type','Document Number','Invoice Date']);
 assert.equal(JSON.stringify(result).includes('SECRET-TAXPAYER-VALUE'),false);
 const badHash=await inspectPurchaseRegisterHeaderRows(makeFile(bytes),{...manifest,sha256:'0'.repeat(64)},[{sheet_index:1,row_number:1}],crypto.webcrypto);
 assert.equal(badHash.ok,false);assert.equal(badHash.error,'sha256_mismatch');
 const filled=await inspectPurchaseRegisterHeaderRows(makeFile(bytes),makeManifest(bytes,'gstn_purchase_register_filled'),[{sheet_index:1,row_number:1}],crypto.webcrypto);
 assert.equal(filled.ok,false);assert.equal(filled.error,'official_template_fixture_required');
 const badRow=await inspectPurchaseRegisterHeaderRows(makeFile(bytes),manifest,[{sheet_index:1,row_number:51}],crypto.webcrypto);
 assert.equal(badRow.ok,false);assert.equal(badRow.error,'header_row_selection_invalid');
 const wrongSheet=await inspectPurchaseRegisterHeaderRows(makeFile(bytes),manifest,[{sheet_index:2,row_number:1}],crypto.webcrypto);
 assert.equal(wrongSheet.ok,false);assert.equal(wrongSheet.error,'header_sheet_index_out_of_range');
 console.log('GST XLSX official-template selected-header inspection tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
