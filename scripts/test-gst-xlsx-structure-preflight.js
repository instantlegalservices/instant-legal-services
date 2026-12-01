const assert=require('node:assert/strict');
const zlib=require('node:zlib');
global.window=globalThis;
global.ILS_GST_XLSX_PACKAGE_PREFLIGHT=require('../assets/ils-gst-xlsx-package-preflight.js');
global.ILS_GST_OOXML_METADATA_EXTRACTOR=require('../assets/ils-gst-ooxml-metadata-extractor.js');
global.ILS_GST_OOXML_WORKBOOK_INSPECTOR=require('../assets/ils-gst-ooxml-workbook-inspector.js');
global.ILS_GST_OOXML_WORKSHEET_INSPECTOR=require('../assets/ils-gst-ooxml-worksheet-inspector.js');
const {inspectWorkbookStructure}=require('../assets/ils-gst-xlsx-structure-preflight.js');
const enc=new TextEncoder();
function zip(entries,deflate=false){
 const locals=[],centrals=[];let offset=0;
 for(const [name,value] of Object.entries(entries)){
  const n=enc.encode(name),raw=enc.encode(value),packed=deflate?zlib.deflateRawSync(raw):raw,method=deflate?8:0;
  const crc=require('../assets/ils-gst-ooxml-metadata-extractor.js').crc32(raw);
  const local=new Uint8Array(30+n.length+packed.length),lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(8,method,true);lv.setUint32(14,crc,true);
  lv.setUint32(18,packed.length,true);lv.setUint32(22,raw.length,true);lv.setUint16(26,n.length,true);local.set(n,30);local.set(packed,30+n.length);locals.push(local);
  const central=new Uint8Array(46+n.length),cv=new DataView(central.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(10,method,true);
  cv.setUint32(16,crc,true);cv.setUint32(20,packed.length,true);cv.setUint32(24,raw.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);
  central.set(n,46);centrals.push(central);offset+=local.length;
 }
 const cdSize=centrals.reduce((a,b)=>a+b.length,0),out=new Uint8Array(offset+cdSize+22);let p=0;
 for(const x of locals){out.set(x,p);p+=x.length;}for(const x of centrals){out.set(x,p);p+=x.length;}
 const v=new DataView(out.buffer);v.setUint32(p,0x06054b50,true);v.setUint16(p+8,locals.length,true);v.setUint16(p+10,locals.length,true);v.setUint32(p+12,cdSize,true);v.setUint32(p+16,offset,true);return out;
}
const base={
 '[Content_Types].xml':'<Types><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 'xl/workbook.xml':'<workbook xmlns:r="urn:rel"><workbookPr date1904="0"/><definedNames><definedName name="Taxable_Total">SUM(A1:A1)</definedName></definedNames><sheets><sheet name="Register" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/sharedStrings.xml':'<sst count="2" uniqueCount="2"><si><t>redacted</t></si><si><t>redacted</t></si></sst>',
 'xl/styles.xml':'<styleSheet><numFmts count="1"><numFmt numFmtId="164" formatCode="0.00"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>',
 'xl/worksheets/sheet1.xml':'<worksheet><conditionalFormatting sqref="A1"><cfRule type="cellIs" priority="1"/></conditionalFormatting><sheetData><row r="1"><c r="A1" s="1" t="s"><v>0</v></c><c r="B1"><f t="normal">SUM(A1:A1)</f><v>1</v></c></row><row r="3"><c r="C3" t="b"><v>1</v></c></row></sheetData></worksheet>'
};
(async()=>{
 for(const deflate of [false,true]){
  const result=await inspectWorkbookStructure(zip(base,deflate),'fixture.xlsx');
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.equal(result.status,'local_workbook_structure_inspection_complete');
  assert.equal(result.sheet_count,1);
  assert.equal(result.sheets[0].row_count,2);
  assert.equal(result.sheets[0].cell_count,3);
  assert.equal(result.sheets[0].formula_count,1);
  assert.equal(result.sheets[0].conditional_formatting_rules,1);
  assert.equal(result.sheets[0].styled_cells,1);
  assert.equal(result.cell_style_count,2);
  assert.equal(result.date_system,'1900');
  assert.equal(result.defined_name_count,1);
  assert.equal(result.custom_number_format_count,1);
  assert.equal(result.shared_string_unique_count,2);
  assert.equal(JSON.stringify(result).includes('SUM(A1:A1)'),false);
  assert.equal(JSON.stringify(result).includes('redacted'),false);
 }
 const missing={...base};delete missing['xl/worksheets/sheet1.xml'];
 const missingResult=await inspectWorkbookStructure(zip(missing),'fixture.xlsx');
 assert.equal(missingResult.ok,false);
 assert.equal(missingResult.error,'content_type_part_missing');
 const badIndex={...base,'xl/worksheets/sheet1.xml':'<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>2</v></c></row></sheetData></worksheet>'};
 const badIndexResult=await inspectWorkbookStructure(zip(badIndex),'fixture.xlsx');
 assert.equal(badIndexResult.ok,false);
 assert.equal(badIndexResult.error,'shared_string_index_out_of_range');
 console.log('GST XLSX composed structure preflight tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
