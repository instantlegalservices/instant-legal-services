(function(root){
'use strict';
async function inspectWorkbookStructure(input,filename){
 const extractor=root&&root.ILS_GST_OOXML_METADATA_EXTRACTOR;
 const workbookInspector=root&&root.ILS_GST_OOXML_WORKBOOK_INSPECTOR;
 const worksheetInspector=root&&root.ILS_GST_OOXML_WORKSHEET_INSPECTOR;
 if(!extractor||typeof extractor.extractWorkbookMetadataParts!=='function')return fail('metadata_extractor_unavailable');
 if(!workbookInspector||typeof workbookInspector.inspectWorkbookMetadata!=='function')return fail('workbook_inspector_unavailable');
 if(!worksheetInspector||typeof worksheetInspector.inspectWorksheetXml!=='function')return fail('worksheet_inspector_unavailable');
 const metadata=await extractor.extractWorkbookMetadataParts(input,filename);
 if(!metadata.ok)return fail(metadata.error,'metadata_rejected');
 const workbook=workbookInspector.inspectWorkbookMetadata(metadata.parts,metadata.entry_inventory);
 if(!workbook.ok)return fail(workbook.error,'workbook_rejected');
 const targets=workbook.sheets.map(sheet=>sheet.target);
 const extracted=await extractor.extractWorkbookMetadataParts(input,filename,targets);
 if(!extracted.ok)return fail(extracted.error,'worksheet_extraction_rejected');
 const sheets=[];
 for(let i=0;i<workbook.sheets.length;i++){
  const sheet=workbook.sheets[i],xml=extracted.parts[sheet.target];
  if(typeof xml!=='string')return fail('worksheet_part_missing','worksheet_rejected');
  const inspected=worksheetInspector.inspectWorksheetXml(xml,{sharedStringCount:workbook.shared_strings.unique_count,cellStyleCount:workbook.cell_style_count});
  if(!inspected.ok)return fail(inspected.error,'worksheet_rejected');
  sheets.push({
   sheet_index:i+1,
   visibility:sheet.visibility,
   row_count:inspected.row_count,
   cell_count:inspected.cell_count,
   max_row:inspected.max_row,
   max_column:inspected.max_column,
   formula_count:inspected.formula_count,
   styled_cells:inspected.styled_cells,
   hidden_rows:inspected.hidden_rows,
   hidden_columns:inspected.hidden_columns,
   merged_ranges:inspected.merged_ranges,
   data_validations:inspected.data_validations,
   conditional_formatting_sections:inspected.conditional_formatting_sections,
   conditional_formatting_rules:inspected.conditional_formatting_rules,
   shared_string_cells:inspected.shared_string_cells,
   inline_string_cells:inspected.inline_string_cells,
   error_cells:inspected.error_cells
  });
 }
 return {
  ok:true,
  status:'local_workbook_structure_inspection_complete',
  sheet_count:sheets.length,
  sheets,
  shared_strings_present:workbook.shared_strings.present,
  shared_string_unique_count:workbook.shared_strings.unique_count,
  styles_part_present:workbook.styles_part_present,
  cell_style_count:workbook.cell_style_count,
  date_system:workbook.date_system,
  defined_name_count:workbook.defined_name_count,
  custom_number_format_count:workbook.custom_number_format_count,
  next_step:'official_gstn_template_contract_mapping_required',
  privacy:'in_memory_only_no_cell_values_or_formulas_returned'
 };
}
function fail(error,status='workbook_structure_rejected'){return {ok:false,status,error};}
const api={inspectWorkbookStructure};
if(root)root.ILS_GST_XLSX_STRUCTURE_PREFLIGHT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
