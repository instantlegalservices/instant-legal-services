(function(root){
'use strict';
const MAX_ENTRIES=5000;
const MAX_CENTRAL_DIRECTORY_BYTES=2*1024*1024;
const MAX_ENTRY_UNCOMPRESSED_BYTES=25*1024*1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES=100*1024*1024;
const MAX_COMPRESSION_RATIO=200;
function reject(error){return {ok:false,status:'package_rejected',error};}
function inspectOOXMLPackage(input,filename,options={}){
 if(typeof filename!=='string'||!/\.(xlsx|xlsm)$/i.test(filename))return reject('xlsx_or_xlsm_required');
 if(!(input instanceof Uint8Array))return reject('byte_array_required');
 const bytes=input;
 if(bytes.byteLength<22)return reject('zip_end_record_missing');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const min=Math.max(0,bytes.byteLength-65557);
 let eocd=-1;
 for(let i=bytes.byteLength-22;i>=min;i--){
  if(view.getUint32(i,true)===0x06054b50){
   const commentLength=view.getUint16(i+20,true);
   if(i+22+commentLength===bytes.byteLength){eocd=i;break;}
  }
 }
 if(eocd<0)return reject('zip_end_record_missing');
 const disk=view.getUint16(eocd+4,true),cdDisk=view.getUint16(eocd+6,true);
 const diskEntries=view.getUint16(eocd+8,true),totalEntries=view.getUint16(eocd+10,true);
 const cdSize=view.getUint32(eocd+12,true),cdOffset=view.getUint32(eocd+16,true);
 if(disk!==0||cdDisk!==0||diskEntries!==totalEntries)return reject('multi_disk_zip_unsupported');
 if(totalEntries===0xffff||cdSize===0xffffffff||cdOffset===0xffffffff)return reject('zip64_unsupported');
 if(totalEntries<1||totalEntries>MAX_ENTRIES)return reject('zip_entry_count_out_of_range');
 if(cdSize>MAX_CENTRAL_DIRECTORY_BYTES||cdOffset+cdSize>eocd)return reject('central_directory_bounds_invalid');
 let cursor=cdOffset,totalUncompressed=0;
 const names=new Set(),entryInventory=[],localRanges=[];
 let hasContentTypes=false,hasWorkbook=false,hasVba=false;
 for(let n=0;n<totalEntries;n++){
  if(cursor+46>cdOffset+cdSize||view.getUint32(cursor,true)!==0x02014b50)return reject('central_directory_entry_invalid');
  const flags=view.getUint16(cursor+8,true),method=view.getUint16(cursor+10,true);
  const compressed=view.getUint32(cursor+20,true),uncompressed=view.getUint32(cursor+24,true);
  const nameLength=view.getUint16(cursor+28,true),extraLength=view.getUint16(cursor+30,true),commentLength=view.getUint16(cursor+32,true);
  const start=cursor+46,end=start+nameLength+extraLength+commentLength;
  if(nameLength===0||end>cdOffset+cdSize)return reject('central_directory_entry_bounds_invalid');
  if(flags&0x2041)return reject('encrypted_zip_entry_unsupported');
  if(flags&~0x080e)return reject('zip_general_flags_unsupported');
  if(method!==0&&method!==8)return reject('zip_compression_unsupported');
  if(method===0&&(flags&0x0006))return reject('zip_general_flags_unsupported');
  if(compressed===0xffffffff||uncompressed===0xffffffff)return reject('zip64_unsupported');
  if(uncompressed>MAX_ENTRY_UNCOMPRESSED_BYTES)return reject('zip_entry_uncompressed_limit_exceeded');
  totalUncompressed+=uncompressed;
  if(totalUncompressed>MAX_TOTAL_UNCOMPRESSED_BYTES)return reject('zip_total_uncompressed_limit_exceeded');
  if(uncompressed>0&&(compressed===0||uncompressed/compressed>MAX_COMPRESSION_RATIO))return reject('zip_compression_ratio_exceeded');
  if(method===0&&compressed!==uncompressed)return reject('stored_entry_size_mismatch');
  let name;
  try{name=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(start,start+nameLength));}
  catch(e){return reject('zip_entry_name_invalid_utf8');}
  if(name.includes('\\')||name.startsWith('/')||name.split('/').includes('..'))return reject('zip_entry_path_unsafe');
  const key=name.toLowerCase();
  if(names.has(key))return reject('duplicate_zip_entry_name');
  names.add(key);
  entryInventory.push(name);
  const localOffset=view.getUint32(cursor+42,true);
  if(localOffset+30>cdOffset||view.getUint32(localOffset,true)!==0x04034b50)return reject('local_file_header_invalid');
  const localFlags=view.getUint16(localOffset+6,true),localMethod=view.getUint16(localOffset+8,true);
  const localCrc=view.getUint32(localOffset+14,true),localCompressed=view.getUint32(localOffset+18,true),localUncompressed=view.getUint32(localOffset+22,true);
  const localNameLength=view.getUint16(localOffset+26,true),localExtraLength=view.getUint16(localOffset+28,true);
  if(localFlags!==flags||localMethod!==method||localNameLength!==nameLength)return reject('local_central_header_mismatch');
  if(flags&0x0008){
   if((localCrc!==0&&localCrc!==view.getUint32(cursor+16,true))||(localCompressed!==0&&localCompressed!==compressed)||(localUncompressed!==0&&localUncompressed!==uncompressed))return reject('local_central_header_mismatch');
  }else if(localCrc!==view.getUint32(cursor+16,true)||localCompressed!==compressed||localUncompressed!==uncompressed)return reject('local_central_header_mismatch');
  for(let j=0;j<nameLength;j++)if(bytes[localOffset+30+j]!==bytes[start+j])return reject('local_central_header_mismatch');
  const dataStart=localOffset+30+localNameLength+localExtraLength;
  if(dataStart+compressed>cdOffset)return reject('local_file_data_bounds_invalid');
  let recordEnd=dataStart+compressed;
  if(flags&0x0008){
   let descriptorStart=recordEnd;
   if(descriptorStart+4<=cdOffset&&view.getUint32(descriptorStart,true)===0x08074b50)descriptorStart+=4;
   if(descriptorStart+12>cdOffset)return reject('data_descriptor_bounds_invalid');
   if(view.getUint32(descriptorStart,true)!==view.getUint32(cursor+16,true)||view.getUint32(descriptorStart+4,true)!==compressed||view.getUint32(descriptorStart+8,true)!==uncompressed)return reject('data_descriptor_mismatch');
   recordEnd=descriptorStart+12;
  }
  localRanges.push([localOffset,recordEnd]);
  if(name==='[Content_Types].xml')hasContentTypes=true;
  if(name==='xl/workbook.xml')hasWorkbook=true;
  if(key==='xl/vbaproject.bin')hasVba=true;
  cursor=end;
 }
 if(cursor!==cdOffset+cdSize)return reject('central_directory_size_mismatch');
 localRanges.sort((a,b)=>a[0]-b[0]);
 for(let i=1;i<localRanges.length;i++)if(localRanges[i][0]<localRanges[i-1][1])return reject('local_file_records_overlap');
 if(!hasContentTypes||!hasWorkbook)return reject('ooxml_workbook_parts_missing');
 if(/\.xlsx$/i.test(filename)&&hasVba)return reject('macro_content_in_xlsx_extension');
 return {
  ok:true,status:'ooxml_package_structure_verified',
  package:{container:'zip_ooxml',entry_count:totalEntries,has_content_types:true,has_workbook:true,contains_vba_project:hasVba,file_extension:filename.toLowerCase().endsWith('.xlsm')?'xlsm':'xlsx'},
  message:'OOXML package structure was inspected without extracting worksheet cells, formulas, names, or taxpayer data. Workbook compatibility remains unverified.',
  ...(options.includeEntryInventory===true?{entry_inventory:entryInventory}: {})
 };
}
const api={MAX_ENTRIES,MAX_CENTRAL_DIRECTORY_BYTES,MAX_ENTRY_UNCOMPRESSED_BYTES,MAX_TOTAL_UNCOMPRESSED_BYTES,MAX_COMPRESSION_RATIO,inspectOOXMLPackage};
if(root)root.ILS_GST_XLSX_PACKAGE_PREFLIGHT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
