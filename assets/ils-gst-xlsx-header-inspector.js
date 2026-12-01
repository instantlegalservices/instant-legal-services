(function(root){
'use strict';
const MAX_HEADER_ROWS=64,MAX_HEADER_CELLS=256,MAX_HEADER_TEXT=256;
function fail(error,status='header_contract_inspection_rejected'){return {ok:false,status,error};}
function localName(name){const index=name.indexOf(':');return index<0?name:name.slice(index+1);}
function descendants(node,name,out=[]){for(const child of node.children||[]){if(localName(child.name)===name)out.push(child);descendants(child,name,out);}return out;}
function textContent(node){let value=String(node.text||'');for(const child of node.children||[])value+=textContent(child);return value;}
function attr(node,name){for(const key of Object.keys(node.attrs||{}))if(localName(key)===name)return node.attrs[key];return null;}
function columnLabel(number){let out='';while(number){const remainder=(number-1)%26;out=String.fromCharCode(65+remainder)+out;number=Math.floor((number-1)/26);}return out;}
function readSharedStrings(xml,parser){
 const doc=parser.parseXml(xml);
 if(localName(doc.name)!=='sst')throw new Error('shared_strings_root_invalid');
 const items=(doc.children||[]).filter(node=>localName(node.name)==='si');
 if(items.length>200000)return null;
 return items.map(item=>descendants(item,'t').map(textContent).join(''));
}
function readHeaderRow(xml,rowNumber,sharedStrings,parser,worksheetInspector){
 const doc=parser.parseXml(xml);
 if(localName(doc.name)!=='worksheet')throw new Error('worksheet_root_invalid');
 const sheetData=(doc.children||[]).filter(node=>localName(node.name)==='sheetData');
 if(sheetData.length!==1)throw new Error('sheet_data_section_invalid');
 const rows=(sheetData[0].children||[]).filter(node=>localName(node.name)==='row'&&Number(attr(node,'r'))===rowNumber);
 if(rows.length!==1)return fail('selected_header_row_not_found');
 const cells=[];
 for(const cell of rows[0].children||[]){
  if(localName(cell.name)!=='c')return fail('header_row_cell_structure_invalid');
  const reference=attr(cell,'r'),position=worksheetInspector.colIndex(reference);
  if(!position||position.row!==rowNumber)return fail('header_cell_reference_invalid');
  if(position.column>16384)return fail('header_column_limit_exceeded');
  const formulas=(cell.children||[]).filter(node=>localName(node.name)==='f');
  if(formulas.length)return fail('formula_in_header_row_unsupported');
  const type=attr(cell,'t')||'n';
  let value='';
  if(type==='s'){
   const values=(cell.children||[]).filter(node=>localName(node.name)==='v');
   if(values.length!==1||!/^(0|[1-9][0-9]*)$/.test(String(values[0].text||'')))return fail('header_shared_string_index_invalid');
   const index=Number(values[0].text);
   if(!Number.isSafeInteger(index)||index>=sharedStrings.length)return fail('header_shared_string_index_out_of_range');
   value=sharedStrings[index];
  }else if(type==='inlineStr'){
   const inline=(cell.children||[]).filter(node=>localName(node.name)==='is');
   if(inline.length!==1)return fail('header_inline_string_invalid');
   value=descendants(inline[0],'t').map(textContent).join('');
  }else if(type==='str'){
   const values=(cell.children||[]).filter(node=>localName(node.name)==='v');
   value=values.length?String(values[0].text||''):'';
  }else if(type==='n'||type==='b'||type==='e'||type==='d'){
   value='';
  }else return fail('header_cell_type_unsupported');
  value=String(value).trim();
  if(value){
   if(value.length>MAX_HEADER_TEXT)return fail('header_text_limit_exceeded');
   cells.push({column:columnLabel(position.column),column_index:position.column,text:value});
   if(cells.length>MAX_HEADER_CELLS)return fail('header_cell_limit_exceeded');
  }
 }
 return {ok:true,row_number:rowNumber,non_empty_header_cells:cells.length,cells};
}
async function inspectPurchaseRegisterHeaderRows(file,manifest,headerRows,cryptoProvider){
 const integrity=root&&root.ILS_GST_FIXTURE_INTEGRITY;
 const extractor=root&&root.ILS_GST_OOXML_METADATA_EXTRACTOR;
 const parser=root&&root.ILS_GST_OOXML_WORKBOOK_INSPECTOR;
 const worksheetInspector=root&&root.ILS_GST_OOXML_WORKSHEET_INSPECTOR;
 if(!integrity||!extractor||!parser||!worksheetInspector)return fail('required_workbook_inspection_dependency_missing');
 if(!Array.isArray(headerRows)||headerRows.length<1||headerRows.length>MAX_HEADER_ROWS)return fail('header_row_selection_invalid');
 const seen=new Set();
 for(const item of headerRows){
  if(!item||!Number.isSafeInteger(item.sheet_index)||item.sheet_index<1||item.sheet_index>512||!Number.isSafeInteger(item.row_number)||item.row_number<1||item.row_number>50)return fail('header_row_selection_invalid');
  const key=item.sheet_index+':'+item.row_number;if(seen.has(key))return fail('header_row_selection_duplicate');seen.add(key);
 }
 if(!file||typeof file.name!=='string'||!file.name.toLowerCase().endsWith('.xlsx'))return fail('xlsx_template_required');
 let raw;
 try{if(typeof file.arrayBuffer!=='function')return fail('file_unreadable');raw=await file.arrayBuffer();}catch(e){return fail('file_read_failed');}
 if(!raw||!Number.isSafeInteger(raw.byteLength)||raw.byteLength!==file.size)return fail('file_size_mismatch');
 const bytes=new Uint8Array(raw);
 const snapshot={name:file.name,size:bytes.byteLength,arrayBuffer:async()=>bytes.slice().buffer};
 const verified=await integrity.verifyFixtureFile(snapshot,manifest,cryptoProvider);
 if(!verified.ok)return fail(verified.error,'fixture_integrity_rejected');
 if(verified.manifest.source_kind!=='gstn_purchase_register_template')return fail('official_template_fixture_required');
 const extracted=await extractor.extractWorkbookMetadataParts(bytes,file.name);
 if(!extracted.ok)return fail(extracted.error,'workbook_metadata_rejected');
 const workbook=parser.inspectWorkbookMetadata(extracted.parts,extracted.entry_inventory);
 if(!workbook.ok)return fail(workbook.error,'workbook_metadata_rejected');
 const requested=[];
 for(const item of headerRows){
  if(item.sheet_index>workbook.sheets.length)return fail('header_sheet_index_out_of_range');
  const sheet=workbook.sheets[item.sheet_index-1];
  if(!requested.includes(sheet.target))requested.push(sheet.target);
 }
 const worksheets=await extractor.extractWorkbookMetadataParts(bytes,file.name,requested);
 if(!worksheets.ok)return fail(worksheets.error,'worksheet_parts_rejected');
 let shared=[];
 if(worksheets.parts['xl/sharedStrings.xml']){
  try{shared=readSharedStrings(worksheets.parts['xl/sharedStrings.xml'],parser);}catch(e){return fail('shared_strings_rejected');}
  if(!shared)return fail('shared_string_limit_exceeded');
 }
 const inspected=[];
 for(const item of headerRows){
  const sheet=workbook.sheets[item.sheet_index-1];
  const row=readHeaderRow(worksheets.parts[sheet.target],item.row_number,shared,parser,worksheetInspector);
  if(!row.ok)return row;
  inspected.push({sheet_index:item.sheet_index,sheet_name:sheet.name,sheet_visibility:sheet.visibility,...row});
 }
 return {
  ok:true,status:'purchase_register_header_rows_inspected',
  fixture:{source_kind:verified.manifest.source_kind,tool_version:verified.manifest.tool_version,sha256:verified.verification.sha256,file_bytes:verified.verification.file_bytes},
  workbook:{sheet_count:workbook.sheet_count,date_system:workbook.date_system},
  header_rows:inspected,
  next_step:'manual_official_header_mapping_review_required',
  privacy:'local_in_memory_only_selected_rows_only_no_upload_or_persistence'
 };
}
const api={MAX_HEADER_ROWS,MAX_HEADER_CELLS,MAX_HEADER_TEXT,inspectPurchaseRegisterHeaderRows};
if(root)root.ILS_GST_XLSX_HEADER_INSPECTOR=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
