const assert=require('node:assert/strict');
const {inspectOOXMLPackage,MAX_ENTRIES}=require('../assets/ils-gst-xlsx-package-preflight.js');
const encoder=new TextEncoder();
function zip(names,withDescriptor=false){
 const locals=[],centrals=[];let offset=0;
 for(const name of names){
  const n=encoder.encode(name),data=encoder.encode('x');
  const local=new Uint8Array(31+n.length+(withDescriptor?16:0)),lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0,true);lv.setUint16(8,0,true);
  lv.setUint32(18,withDescriptor?0:data.length,true);lv.setUint32(22,withDescriptor?0:data.length,true);lv.setUint16(26,n.length,true);
  if(withDescriptor)lv.setUint16(6,8,true);
  local.set(n,30);local.set(data,30+n.length);
  if(withDescriptor){const dv=new DataView(local.buffer);const d=30+n.length+data.length;dv.setUint32(d,0x08074b50,true);dv.setUint32(d+4,0,true);dv.setUint32(d+8,data.length,true);dv.setUint32(d+12,data.length,true);}
  locals.push(local);
  const central=new Uint8Array(46+n.length),cv=new DataView(central.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);
  cv.setUint16(8,withDescriptor?8:0,true);cv.setUint16(10,0,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);
  cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);central.set(n,46);centrals.push(central);
  offset+=local.length;
 }
 const cdSize=centrals.reduce((s,x)=>s+x.length,0),total=offset+cdSize;
 const out=new Uint8Array(total+22);let p=0;
 for(const x of locals){out.set(x,p);p+=x.length;}
 for(const x of centrals){out.set(x,p);p+=x.length;}
 const v=new DataView(out.buffer);v.setUint32(p,0x06054b50,true);v.setUint16(p+8,names.length,true);v.setUint16(p+10,names.length,true);
 v.setUint32(p+12,cdSize,true);v.setUint32(p+16,offset,true);
 return out;
}
const validNames=['[Content_Types].xml','xl/workbook.xml','xl/worksheets/sheet1.xml'];
const valid=zip(validNames);
let result=inspectOOXMLPackage(valid,'purchase-register.xlsx');
assert.equal(result.ok,true);
assert.equal(result.status,'ooxml_package_structure_verified');
assert.equal(result.package.entry_count,3);
const descriptorPackage=inspectOOXMLPackage(zip(validNames,true),'purchase-register.xlsx');
assert.equal(descriptorPackage.ok,true,'valid ZIP data descriptors must be accepted');
assert.equal(JSON.stringify(result).includes('sheet1.xml'),false,'package report must not expose internal paths');
assert.equal(inspectOOXMLPackage(valid,'purchase-register.xls').error,'xlsx_or_xlsm_required');
assert.equal(inspectOOXMLPackage(new Uint8Array([1,2,3]),'purchase-register.xlsx').error,'zip_end_record_missing');
assert.equal(inspectOOXMLPackage(zip(['xl/workbook.xml']),'purchase-register.xlsx').error,'ooxml_workbook_parts_missing');
assert.equal(inspectOOXMLPackage(zip(['[Content_Types].xml','xl/workbook.xml','xl/vbaProject.bin']),'purchase-register.xlsx').error,'macro_content_in_xlsx_extension');
const encrypted=valid.slice();new DataView(encrypted.buffer).setUint16(8+0,1,true);
const cdOffset=new DataView(encrypted.buffer).getUint32(encrypted.length-22+16,true);
new DataView(encrypted.buffer).setUint16(cdOffset+8,1,true);
assert.equal(inspectOOXMLPackage(encrypted,'purchase-register.xlsx').error,'encrypted_zip_entry_unsupported');
const traversal=zip(['[Content_Types].xml','xl/workbook.xml','../secret.txt']);
assert.equal(inspectOOXMLPackage(traversal,'purchase-register.xlsx').error,'zip_entry_path_unsafe');
const macro=inspectOOXMLPackage(zip(['[Content_Types].xml','xl/workbook.xml','xl/vbaProject.bin']),'purchase-register.xlsm');
assert.equal(macro.ok,true);
assert.equal(macro.package.contains_vba_project,true);
assert.equal(MAX_ENTRIES,5000);
const perEntryBomb=valid.slice();
const validCd=new DataView(perEntryBomb.buffer).getUint32(perEntryBomb.length-22+16,true);
new DataView(perEntryBomb.buffer).setUint32(validCd+24,25*1024*1024+1,true);
assert.equal(inspectOOXMLPackage(perEntryBomb,'purchase-register.xlsx').error,'zip_entry_uncompressed_limit_exceeded');
const ratioBomb=valid.slice();
const ratioCd=new DataView(ratioBomb.buffer).getUint32(ratioBomb.length-22+16,true);
new DataView(ratioBomb.buffer).setUint32(ratioCd+20,0,true);
new DataView(ratioBomb.buffer).setUint32(ratioCd+24,5000,true);
assert.equal(inspectOOXMLPackage(ratioBomb,'purchase-register.xlsx').error,'zip_compression_ratio_exceeded');
const unsupportedFlags=valid.slice();
const flagsCd=new DataView(unsupportedFlags.buffer).getUint32(unsupportedFlags.length-22+16,true);
new DataView(unsupportedFlags.buffer).setUint16(flagsCd+8,0x0040,true);
assert.equal(inspectOOXMLPackage(unsupportedFlags,'purchase-register.xlsx').error,'encrypted_zip_entry_unsupported');
const badDescriptor=zip(validNames,true);
const badCd=new DataView(badDescriptor.buffer).getUint32(badDescriptor.length-22+16,true);
const firstLocalEnd=30+encoder.encode(validNames[0]).length+1;
new DataView(badDescriptor.buffer).setUint32(firstLocalEnd+8,99,true);
assert.equal(inspectOOXMLPackage(badDescriptor,'purchase-register.xlsx').error,'data_descriptor_mismatch');
console.log('GST OOXML package preflight tests passed.');
