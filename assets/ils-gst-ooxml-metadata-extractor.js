(function(root){
'use strict';
const MAX_PART_BYTES=5*1024*1024;
const MAX_TOTAL_BYTES=20*1024*1024;
const TARGET_PARTS=new Set(['[Content_Types].xml','xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/sharedStrings.xml','xl/styles.xml']);
function fail(error){return {ok:false,status:'metadata_extraction_rejected',error};}
function crc32(bytes){
 let crc=0xffffffff;
 for(let i=0;i<bytes.length;i++){
  crc^=bytes[i];
  for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 return (crc^0xffffffff)>>>0;
}
async function inflateRaw(bytes){
 if(typeof DecompressionStream!=='function')throw new Error('decompression_unavailable');
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
 const reader=stream.getReader(),chunks=[];let total=0;
 try{
  while(true){
   const item=await reader.read();if(item.done)break;
   total+=item.value.byteLength;
   if(total>MAX_PART_BYTES){await reader.cancel();throw new Error('part_uncompressed_limit_exceeded');}
   chunks.push(item.value);
  }
 }finally{reader.releaseLock();}
 const out=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.byteLength;}
 return out;
}
async function extractWorkbookMetadataParts(input,filename,requestedParts=[]){
 const inspector=root&&root.ILS_GST_XLSX_PACKAGE_PREFLIGHT;
 if(!inspector||typeof inspector.inspectOOXMLPackage!=='function')return fail('package_inspector_unavailable');
 const checked=inspector.inspectOOXMLPackage(input,filename,{includeEntryInventory:true});
 if(!checked.ok)return fail(checked.error);
 if(!Array.isArray(requestedParts)||requestedParts.length>512)return fail('requested_part_list_invalid');
 const requested=new Set();
 for(const name of requestedParts){
  if(typeof name!=='string'||!name.startsWith('xl/worksheets/')||!name.endsWith('.xml')||name.slice('xl/worksheets/'.length).includes('/')||name.includes('\\\\')||requested.has(name))return fail('requested_part_name_invalid');
  if(!checked.entry_inventory.includes(name))return fail('requested_part_missing');
  requested.add(name);
 }
 const targetParts=new Set([...TARGET_PARTS,...requested]);
 const bytes=input,view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let eocd=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){
  if(view.getUint32(i,true)===0x06054b50&&i+22+view.getUint16(i+20,true)===bytes.length){eocd=i;break;}
 }
 if(eocd<0)return fail('zip_end_record_missing');
 const count=view.getUint16(eocd+10,true),cdSize=view.getUint32(eocd+12,true);
 let cursor=view.getUint32(eocd+16,true),end=cursor+cdSize,total=0;
 const parts={};
 try{
  for(let i=0;i<count&&cursor<end;i++){
   const flags=view.getUint16(cursor+8,true),method=view.getUint16(cursor+10,true);
   const compressed=view.getUint32(cursor+20,true),uncompressed=view.getUint32(cursor+24,true);
   const nameLength=view.getUint16(cursor+28,true),extraLength=view.getUint16(cursor+30,true),commentLength=view.getUint16(cursor+32,true);
   const nameStart=cursor+46,nameEnd=nameStart+nameLength,next=nameEnd+extraLength+commentLength;
   const name=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(nameStart,nameEnd));
   if(targetParts.has(name)){
    if(uncompressed>MAX_PART_BYTES)return fail('part_uncompressed_limit_exceeded');
    total+=uncompressed;if(total>MAX_TOTAL_BYTES)return fail('metadata_total_limit_exceeded');
    const local=view.getUint32(cursor+42,true),localName=view.getUint16(local+26,true),localExtra=view.getUint16(local+28,true);
    const dataStart=local+30+localName+localExtra;
    const compressedBytes=bytes.subarray(dataStart,dataStart+compressed);
    let content;
    if(method===0)content=compressedBytes.slice();
    else if(method===8)content=await inflateRaw(compressedBytes);
    else return fail('zip_compression_unsupported');
    if(content.byteLength!==uncompressed)return fail('part_uncompressed_size_mismatch');
    if(crc32(content)!==view.getUint32(cursor+16,true))return fail('part_crc_mismatch');
    let xml;
    try{xml=new TextDecoder('utf-8',{fatal:true}).decode(content);}
    catch(e){return fail('metadata_xml_invalid_utf8');}
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))return fail('xml_doctype_or_entity_forbidden');
    parts[name]=xml;
   }
   cursor=next;
  }
 }catch(e){return fail(e&&e.message==='part_uncompressed_limit_exceeded'?e.message:'metadata_decompression_failed');}
 if(!parts['[Content_Types].xml']||!parts['xl/workbook.xml'])return fail('required_metadata_parts_missing');
 for(const name of requested)if(!parts[name])return fail('requested_part_not_extracted');
 return {ok:true,status:'workbook_metadata_parts_extracted',parts,part_count:Object.keys(parts).length,total_uncompressed_bytes:total,requested_worksheet_count:requested.size,entry_inventory:checked.entry_inventory,privacy:'in_memory_only_no_upload_or_persistence'};
}
const api={MAX_PART_BYTES,MAX_TOTAL_BYTES,TARGET_PARTS,crc32,extractWorkbookMetadataParts};
if(root)root.ILS_GST_OOXML_METADATA_EXTRACTOR=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
