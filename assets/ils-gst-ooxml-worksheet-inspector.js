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
function parseSqref(value){
 if(typeof value!=='string'||!value.trim())return null;
 const tokens=value.trim().split(/\s+/),ranges=[];
 for(const token of tokens){
  const parts=token.split(':');
  if(parts.length>2)return null;
  const start=colIndex(parts[0]),end=parts.length===2?colIndex(parts[1]):start;
  if(!start||!end||start.row>end.row||start.column>end.column)return null;
  ranges.push({startRow:start.row,endRow:end.row,startColumn:start.column,endColumn:end.column});
 }
 return ranges;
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

  let cellCount=0,formulaCount=0,inlineCount=0,sharedCount=0,errorCount=0,styledCellCount=0,hiddenRowCount=0,conditionalFormattingCount=0,conditionalRuleCount=0,maxRow=0,maxColumn=0,lastRow=0;
  const seenCells=new Set(),rowSummaries=[],sharedFormulaGroups=new Map(),arrayFormulaRanges=[],formulaCells=new Set();
  for(const row of rowNodes){
   const rowNum=Number(attr(row,'r'));
   if(!Number.isSafeInteger(rowNum)||rowNum<1||rowNum>MAX_ROWS)return fail('row_reference_invalid');
   if(rowNum<=lastRow)return fail('row_order_invalid');
   lastRow=rowNum;
   const hidden=attr(row,'hidden');
   if(hidden!==null&&!['0','1','true','false'].includes(hidden))return fail('row_hidden_flag_invalid');
   if(hidden==='1'||hidden==='true')hiddenRowCount++;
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
    if(formula.length){
     formulaCells.add(ref);
     formulaCount++;
     if(String(formula[0].text||'').length>8192)return fail('formula_length_exceeded');
     const formulaType=attr(formula[0],'t');
     if(formulaType!==null&&!['normal','shared','array','dataTable'].includes(formulaType))return fail('formula_type_invalid');
     const sharedIndex=attr(formula[0],'si');
     if(formulaType==='shared'){
      if(sharedIndex===null||!/^\d+$/.test(sharedIndex))return fail('formula_shared_index_invalid');
      const group=sharedFormulaGroups.get(sharedIndex)||{masters:[],followers:[],members:[]};
      group.members.push(ref);
      const formulaRef=attr(formula[0],'ref');
      if(String(formula[0].text||'').trim()){
       if(!formulaRef)return fail('shared_formula_master_range_missing');
       group.masters.push({cell:ref,range:formulaRef});
      }else{
       if(formulaRef!==null)return fail('shared_formula_follower_range_unexpected');
       group.followers.push(ref);
      }
      sharedFormulaGroups.set(sharedIndex,group);
     }else if(sharedIndex!==null)return fail('formula_shared_index_unexpected');
     if(formulaType==='array'){
      const formulaRef=attr(formula[0],'ref');
      if(!formulaRef)return fail('array_formula_range_missing');
      arrayFormulaRanges.push({ref:formulaRef,cell:ref});
     }
    }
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
  const sharedRanges=[];
  for(const group of sharedFormulaGroups.values()){
   if(group.masters.length!==1)return fail('shared_formula_master_invalid');
   const parts=group.masters[0].range.split(':');
   if(parts.length!==2)return fail('shared_formula_range_invalid');
   const start=colIndex(parts[0]),end=colIndex(parts[1]);
   if(!start||!end||start.row>end.row||start.column>end.column)return fail('shared_formula_range_invalid');
   const master=colIndex(group.masters[0].cell);
   if(master.row!==start.row||master.column!==start.column)return fail('shared_formula_master_anchor_invalid');
   for(const follower of group.followers){
    const position=colIndex(follower);
    if(!position||position.row<start.row||position.row>end.row||position.column<start.column||position.column>end.column)return fail('shared_formula_follower_outside_range');
   }
   const area=(end.row-start.row+1)*(end.column-start.column+1);
   if(!Number.isSafeInteger(area)||area>MAX_CELLS||area!==group.members.length)return fail('shared_formula_range_coverage_invalid');
   const memberSet=new Set(group.members);
   for(let row=start.row;row<=end.row;row++)for(let column=start.column;column<=end.column;column++){
    let n=column,letters='';
    while(n){const rem=(n-1)%26;letters=String.fromCharCode(65+rem)+letters;n=Math.floor((n-1)/26);}
    if(!memberSet.has(letters+row))return fail('shared_formula_range_coverage_invalid');
   }
   sharedRanges.push({startRow:start.row,endRow:end.row,startColumn:start.column,endColumn:end.column});
  }
  for(let i=0;i<sharedRanges.length;i++)for(let j=i+1;j<sharedRanges.length;j++){
   const a=sharedRanges[i],b=sharedRanges[j];
   if(a.startRow<=b.endRow&&b.startRow<=a.endRow&&a.startColumn<=b.endColumn&&b.startColumn<=a.endColumn)return fail('shared_formula_range_overlap');
  }
  const parsedArrayRanges=[];
  for(const item of arrayFormulaRanges){
   const parts=item.ref.split(':');
   if(parts.length!==2)return fail('array_formula_range_invalid');
   const start=colIndex(parts[0]),end=colIndex(parts[1]),anchor=colIndex(item.cell);
   if(!start||!end||!anchor||start.row>end.row||start.column>end.column)return fail('array_formula_range_invalid');
   if(anchor.row!==start.row||anchor.column!==start.column)return fail('array_formula_anchor_invalid');
   parsedArrayRanges.push({startRow:start.row,endRow:end.row,startColumn:start.column,endColumn:end.column});
  }
  for(let i=0;i<parsedArrayRanges.length;i++)for(let j=i+1;j<parsedArrayRanges.length;j++){
   const a=parsedArrayRanges[i],b=parsedArrayRanges[j];
   if(a.startRow<=b.endRow&&b.startRow<=a.endRow&&a.startColumn<=b.endColumn&&b.startColumn<=a.endColumn)return fail('array_formula_range_overlap');
  }
  const worksheetChildren=doc.children||[];
  const colsSections=worksheetChildren.filter(node=>localName(node.name)==='cols');
  if(colsSections.length>1)return fail('column_sections_duplicate');
  let hiddenColumnCount=0,hiddenColumnRanges=0;
  if(colsSections.length){
   for(const col of colsSections[0].children||[]){
    if(localName(col.name)!=='col')return fail('column_section_child_invalid');
    const min=Number(attr(col,'min')),max=Number(attr(col,'max')),flag=attr(col,'hidden');
    if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<1||max<min||max>16384)return fail('column_range_invalid');
    if(flag!==null&&!['0','1','true','false'].includes(flag))return fail('column_hidden_flag_invalid');
    if(flag==='1'||flag==='true'){hiddenColumnCount+=max-min+1;hiddenColumnRanges++;}
   }
  }
  const mergeSections=worksheetChildren.filter(node=>localName(node.name)==='mergeCells');
  if(mergeSections.length>1)return fail('merged_cell_sections_duplicate');
  let mergedRangeCount=0;
  if(mergeSections.length){
   const mergeNodes=mergeSections[0].children||[];
   if(mergeNodes.length>2000)return fail('merged_range_limit_exceeded');
   const ranges=[];
   for(const merge of mergeNodes){
    if(localName(merge.name)!=='mergeCell')return fail('merged_cell_child_invalid');
    const ref=attr(merge,'ref'),parts=typeof ref==='string'?ref.split(':'):[];
    if(parts.length!==2)return fail('merged_range_invalid');
    const start=colIndex(parts[0]),end=colIndex(parts[1]);
    if(!start||!end||start.row>end.row||start.column>end.column||(start.row===end.row&&start.column===end.column))return fail('merged_range_invalid');
    ranges.push({startRow:start.row,endRow:end.row,startColumn:start.column,endColumn:end.column});
    mergedRangeCount++;
   }
   ranges.sort((a,b)=>a.startRow-b.startRow||a.startColumn-b.startColumn);
   for(let i=0;i<ranges.length;i++)for(let j=i+1;j<ranges.length&&ranges[j].startRow<=ranges[i].endRow;j++){
    if(ranges[i].startColumn<=ranges[j].endColumn&&ranges[j].startColumn<=ranges[i].endColumn)return fail('merged_range_overlap');
   }
   for(const range of ranges){
    for(const cellRef of seenCells){
     const position=colIndex(cellRef);
     if(position&&position.row>=range.startRow&&position.row<=range.endRow&&position.column>=range.startColumn&&position.column<=range.endColumn&&!(position.row===range.startRow&&position.column===range.startColumn))return fail('merged_range_contains_non_anchor_cell');
    }
   }
   for(const range of ranges)for(const arrayRange of parsedArrayRanges){
    if(range.startRow<=arrayRange.endRow&&arrayRange.startRow<=range.endRow&&range.startColumn<=arrayRange.endColumn&&arrayRange.startColumn<=range.endColumn)return fail('merged_range_array_formula_conflict');
   }
   const declared=attr(mergeSections[0],'count');
   if(declared!==null&&Number(declared)!==mergedRangeCount)return fail('merged_range_count_invalid');
  }
  const conditionalSections=worksheetChildren.filter(node=>localName(node.name)==='conditionalFormatting');
  conditionalFormattingCount=conditionalSections.length;
  if(conditionalFormattingCount>10000)return fail('conditional_formatting_limit_exceeded');
  for(const section of conditionalSections){
   const sqref=parseSqref(attr(section,'sqref'));
   if(!sqref)return fail('conditional_formatting_range_invalid');
   const rules=section.children||[];
   if(!rules.length||rules.some(node=>localName(node.name)!=='cfRule'))return fail('conditional_formatting_structure_invalid');
   conditionalRuleCount+=rules.length;
   if(conditionalRuleCount>20000)return fail('conditional_rule_limit_exceeded');
   for(const rule of rules){
    const priority=attr(rule,'priority'),type=attr(rule,'type');
    if(!type||!priority||!Number.isSafeInteger(Number(priority))||Number(priority)<1)return fail('conditional_rule_metadata_invalid');
   }
  }
  const validationSections=worksheetChildren.filter(node=>localName(node.name)==='dataValidations');
  if(validationSections.length>1)return fail('data_validation_sections_duplicate');
  let dataValidationCount=0;
  if(validationSections.length){
   const nodes=validationSections[0].children||[];
   if(nodes.length>10000||nodes.some(node=>localName(node.name)!=='dataValidation'))return fail('data_validation_structure_invalid');
   for(const node of nodes)if(!parseSqref(attr(node,'sqref')))return fail('data_validation_range_invalid');
   dataValidationCount=nodes.length;
   const declared=attr(validationSections[0],'count');
   if(declared!==null&&Number(declared)!==dataValidationCount)return fail('data_validation_count_invalid');
  }
  return {ok:true,status:'worksheet_structure_inspected',row_count:rowNodes.length,cell_count:cellCount,max_row:maxRow,max_column:maxColumn,formula_count:formulaCount,styled_cells:styledCellCount,hidden_rows:hiddenRowCount,hidden_columns:hiddenColumnCount,hidden_column_ranges:hiddenColumnRanges,merged_ranges:mergedRangeCount,data_validations:dataValidationCount,conditional_formatting_sections:conditionalFormattingCount,conditional_formatting_rules:conditionalRuleCount,shared_formula_groups:sharedFormulaGroups.size,array_formula_count:arrayFormulaRanges.length,shared_string_cells:sharedCount,inline_string_cells:inlineCount,error_cells:errorCount,rows:options.includeRowSummaries===true?rowSummaries:undefined,privacy:'cell_values_and_formulas_not_returned'};
 }catch(e){return fail(e&&e.message?e.message:'worksheet_xml_invalid');}
}
function localName(name){const i=name.indexOf(':');return i<0?name:name.slice(i+1);}
function attr(node,name){for(const key of Object.keys(node.attrs||{})){if(localName(key)===name)return node.attrs[key];}return null;}
const api={MAX_ROWS,MAX_CELLS,MAX_CELL_TEXT,colIndex,parseSqref,inspectWorksheetXml};
if(root)root.ILS_GST_OOXML_WORKSHEET_INSPECTOR=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
