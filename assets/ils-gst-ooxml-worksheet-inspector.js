(function(root){
'use strict';
const MAX_ROWS=1000000,MAX_CELLS=2000000,MAX_CELL_TEXT=32767;
function fail(error){return {ok:false,status:'worksheet_inspection_rejected',error};}
function colIndex(ref){
 const m=String(ref||'').match(/^\$?([A-Z]{1,3})\$?([1-9][0-9]*)$/i);
 if(!m)return null;let n=0;
 for(const c of m[1].toUpperCase())n=n*26+c.charCodeAt(0)-64;
 if(n<1||n>16384||Number(m[2])>MAX_ROWS)return null;
 return {column:n,row:Number(m[2])};
}
function inspectWorksheetXml(xml,options={}){
 try{
  const parser=root&&root.ILS_GST_OOXML_WORKBOOK_INSPECTOR;
  if(!parser||typeof parser.parseXml!=='function')return fail('xml_parser_unavailable');
  const doc=parser.parseXml(xml);
  if(localName(doc.name)!=='worksheet')return fail('worksheet_root_invalid');
  const sheetDataNodes=(doc.children||[]).filter(node=>localName(node.name)==='sheetData');
  if(sheetDataNodes.length!==1)return fail('sheet_data_section_invalid');
  const rowNodes=(sheetDataNodes[0].children||[]).filter(node=>localName(node.name)==='row');
  if(rowNodes.length>MAX_ROWS)return fail('row_limit_exceeded');
  if((sheetDataNodes[0].children||[]).some(node=>localName(node.name)!=='row'))return fail('sheet_data_child_invalid');

  let cellCount=0,formulaCount=0,inlineCount=0,sharedCount=0,errorCount=0,styledCellCount=0,maxRow=0,maxColumn=0,lastRow=0;
  const seenCells=new Set(),rowSummaries=[];
  for(const row of rowNodes){
   const rowNum=Number(attr(row,'r'));
   if(!Number.isSafeInteger(rowNum)||rowNum<1||rowNum>MAX_ROWS)return fail('row_reference_invalid');
   if(rowNum<=lastRow)return fail('row_order_invalid');
   lastRow=rowNum;
   maxRow=Math.max(maxRow,rowNum);
   const cells=(row.children||[]).filter(node=>localName(node.name)==='c'),cellRefs=new Set();let lastColumn=0;
   if((row.children||[]).some(node=>localName(node.name)!=='c'))return fail('row_child_invalid');
   for(const cell of cells){
    if(++cellCount>MAX_CELLS)return fail('cell_limit_exceeded');
    const ref=attr(cell,'r'),position=colIndex(ref);
    if(!position||position.row!==rowNum)return fail('cell_reference_invalid');
    if(cellRefs.has(ref)||seenCells.has(ref))return fail('cell_reference_duplicate');
    if(position.column<=lastColumn)return fail('cell_order_invalid');
    lastColumn=position.column;
    cellRefs.add(ref);seenCells.add(ref);maxColumn=Math.max(maxColumn,position.column);
    const styleId=attr(cell,'s');
    if(styleId!==null){
     const numericStyle=Number(styleId);
     if(!/^\d+$/.test(styleId)||!Number.isSafeInteger(numericStyle)||numericStyle<0||(Number.isSafeInteger(options.cellStyleCount)&&numericStyle>=options.cellStyleCount))return fail('cell_style_index_invalid');
     styledCellCount++;
    }
    if((cell.children||[]).some(node=>!['f','v','is','extLst'].includes(localName(node.name))))return fail('cell_child_invalid');
    const inlineParts=(cell.children||[]).filter(node=>localName(node.name)==='is');
    if(inlineParts.length>1)return fail('inline_string_section_duplicate');
    const type=attr(cell,'t')||'n';
    if(!['n','s','inlineStr','str','b','e','d'].includes(type))return fail('cell_type_unsupported');
    const formula=(cell.children||[]).filter(node=>localName(node.name)==='f');
    if(formula.length>1)return fail('cell_formula_duplicate');
    if(formula.length)formulaCount++;
    if(type==='s')sharedCount++;
    if(type==='inlineStr')inlineCount++;
    if(type==='e')errorCount++;
    const value=(cell.children||[]).filter(node=>localName(node.name)==='v');
    if(value.length>1)return fail('cell_value_duplicate');
    if(value.length&&String(value[0].text||'').length>MAX_CELL_TEXT)return fail('cell_value_length_exceeded');
    if(type==='s'&&value.length){
     const indexText=String(value[0].text||'');
     if(!/^\d+$/.test(indexText))return fail('shared_string_index_invalid');
     const index=Number(indexText);
     if(!Number.isSafeInteger(index)||(Number.isSafeInteger(options.sharedStringCount)&&index>=options.sharedStringCount))return fail('shared_string_index_out_of_range');
    }
    if(type==='b'&&value.length&&!['0','1'].includes(String(value[0].text||'')))return fail('boolean_cell_value_invalid');
    if(type==='e'&&value.length&&!String(value[0].text||'').trim())return fail('error_cell_value_missing');
   }
   rowSummaries.push({row:rowNum,cell_count:cells.length});
  }
  return {ok:true,status:'worksheet_structure_inspected',row_count:rowNodes.length,cell_count:cellCount,max_row:maxRow,max_column:maxColumn,formula_count:formulaCount,styled_cells:styledCellCount,shared_string_cells:sharedCount,inline_string_cells:inlineCount,error_cells:errorCount,rows:options.includeRowSummaries===true?rowSummaries:undefined,privacy:'cell_values_and_formulas_not_returned'};
 }catch(e){return fail(e&&e.message?e.message:'worksheet_xml_invalid');}
}
function localName(name){const i=name.indexOf(':');return i<0?name:name.slice(i+1);}
function attr(node,name){for(const key of Object.keys(node.attrs||{})){if(localName(key)===name)return node.attrs[key];}return null;}
const api={MAX_ROWS,MAX_CELLS,MAX_CELL_TEXT,colIndex,inspectWorksheetXml};
if(root)root.ILS_GST_OOXML_WORKSHEET_INSPECTOR=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
