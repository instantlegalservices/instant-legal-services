const assert=require('node:assert/strict');
const {inspectWorkbookMetadata,parseXml}=require('../assets/ils-gst-ooxml-workbook-inspector.js');
const parts={
 '[Content_Types].xml':'<Types><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 'xl/workbook.xml':'<?xml version="1.0"?><workbook xmlns="urn:test" xmlns:r="urn:rel"><workbookPr date1904="1"/><definedNames><definedName name="Taxable_Total">SUM(A1:A2)</definedName></definedNames><sheets><sheet name="Purchase Register" sheetId="1" r:id="rId1"/><sheet name="Hidden Notes" sheetId="2" state="veryHidden" r:id="rId2"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="urn:rels"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
 'xl/sharedStrings.xml':'<sst count="15" uniqueCount="9"><si><t>Confidential value</t></si></sst>',
 'xl/styles.xml':'<styleSheet><numFmts count="1"><numFmt numFmtId="164" formatCode="0.00"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>'
};
const inventory=['[Content_Types].xml','xl/workbook.xml','xl/worksheets/sheet1.xml','xl/worksheets/sheet2.xml','xl/sharedStrings.xml','xl/styles.xml'];
const result=inspectWorkbookMetadata(parts,inventory);
assert.equal(result.ok,true);
assert.equal(result.sheet_count,2);
assert.equal(result.date_system,'1904');
assert.equal(result.defined_name_count,1);
assert.equal(result.sheets[0].target,'xl/worksheets/sheet1.xml');
assert.equal(result.sheets[1].visibility,'veryHidden');
assert.equal(result.shared_strings.count,15);
assert.equal(result.cell_style_count,2);
assert.equal(result.custom_number_format_count,1);
assert.deepEqual(result.built_in_number_format_references,[0]);
assert.equal(JSON.stringify(result).includes('Confidential value'),false,'shared-string values must not escape');
assert.equal(inspectWorkbookMetadata({...parts,'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Target="https://evil.example/x" TargetMode="External"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'},inventory).error,'external_relationship_forbidden');
assert.equal(inspectWorkbookMetadata({...parts,'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Target="../../outside.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'},inventory).error,'relationship_target_escapes_package');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':'<workbook xmlns:r="urn:rel"><sheets><sheet name="A" sheetId="1" r:id="missing"/></sheets></workbook>'},inventory).error,'sheet_relationship_unresolved');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':'<workbook xmlns:r="urn:rel"><sheets><sheet name="A" sheetId="1" r:id="rId1"/><sheet name="a" sheetId="2" r:id="rId2"/></sheets></workbook>'},inventory).error,'sheet_name_duplicate');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':'<workbook><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets>'},inventory).error,'xml_document_unbalanced');
assert.equal(inspectWorkbookMetadata(parts,['[Content_Types].xml','xl/workbook.xml','xl/worksheets/sheet1.xml']).error,'content_type_part_missing');
assert.equal(inspectWorkbookMetadata({...parts,'xl/styles.xml':'<styleSheet><cellXfs count="2"><xf/><xf/></cellXfs></styleSheet>'},inventory).cell_style_count,2);
assert.equal(inspectWorkbookMetadata({...parts,'xl/styles.xml':'<styleSheet><cellXfs count="1"><xf numFmtId="165"/></cellXfs></styleSheet>'},inventory).error,'custom_number_format_reference_missing');
assert.equal(inspectWorkbookMetadata({...parts,'xl/styles.xml':'<styleSheet><cellXfs count="2"><xf/></cellXfs></styleSheet>'},inventory).error,'cell_style_count_invalid');
const scopedNames=parts['xl/workbook.xml'].replace('<definedName name="Taxable_Total">SUM(A1:A2)</definedName>','<definedName name="Taxable_Total">SUM(A1:A2)</definedName><definedName name="Local_Total" localSheetId="0">SUM(A1:A2)</definedName><definedName name="Local_Total" localSheetId="1">SUM(A1:A2)</definedName>');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':scopedNames},inventory).ok,true,'same local name is valid in different sheet scopes');
const invalidScope=parts['xl/workbook.xml'].replace('name="Taxable_Total"','name="Taxable_Total" localSheetId="2"');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':invalidScope},inventory).error,'defined_name_scope_invalid');
const duplicateScope=parts['xl/workbook.xml'].replace('<definedName name="Taxable_Total">SUM(A1:A2)</definedName>','<definedName name="Taxable_Total">SUM(A1:A2)</definedName><definedName name="taxable_total">SUM(B1:B2)</definedName>');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':duplicateScope},inventory).error,'defined_name_duplicate_in_scope');
const duplicateSheetId=parts['xl/workbook.xml'].replace('sheetId="2"','sheetId="1"');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':duplicateSheetId},inventory).error,'sheet_id_invalid_or_duplicate');
const invalidSheetId=parts['xl/workbook.xml'].replace('sheetId="1"','sheetId="0"');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':invalidSheetId},inventory).error,'sheet_id_invalid_or_duplicate');
const validSheetReference=parts['xl/workbook.xml'].replace('SUM(A1:A2)',"'Purchase Register'!$A$1:$A$2");
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':validSheetReference},inventory).ok,true);
const unknownSheetReference=parts['xl/workbook.xml'].replace('SUM(A1:A2)',"'Missing Sheet'!$A$1");
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':unknownSheetReference},inventory).error,'defined_name_reference_invalid');
const invalidReference=parts['xl/workbook.xml'].replace('SUM(A1:A2)','#REF!');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':invalidReference},inventory).error,'defined_name_reference_invalid');
const externalReference=parts['xl/workbook.xml'].replace('SUM(A1:A2)',"'[Other.xlsx]Sheet1'!$A$1");
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':externalReference},inventory).error,'defined_name_reference_invalid');


assert.equal(inspectWorkbookMetadata({...parts,'[Content_Types].xml':'<Types><Override PartName="/xl/workbook.xml" ContentType="text/plain"/></Types>'},inventory).error,'workbook_content_type_invalid');
const validCalc=parts['xl/workbook.xml'].replace('<workbookPr date1904="1"/>','<workbookPr date1904="1"/><calcPr calcMode="auto" fullCalcOnLoad="1" forceFullCalc="true" iterate="0"/>');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':validCalc},inventory).calculation_mode,'auto');
const badCalcMode=parts['xl/workbook.xml'].replace('<workbookPr date1904="1"/>','<workbookPr date1904="1"/><calcPr calcMode="unsafe"/>');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':badCalcMode},inventory).error,'calculation_mode_invalid');
const badCalcFlag=parts['xl/workbook.xml'].replace('<workbookPr date1904="1"/>','<workbookPr date1904="1"/><calcPr iterate="yes"/>');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':badCalcFlag},inventory).error,'calculation_flag_invalid');
const duplicateCalc=parts['xl/workbook.xml'].replace('<workbookPr date1904="1"/>','<calcPr calcMode="auto"/><calcPr calcMode="manual"/>');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':duplicateCalc},inventory).error,'calculation_properties_duplicate');
const workbookExternalRef=parts['xl/workbook.xml'].replace('<sheets>','<externalReferences><externalReference r:id="rId9"/></externalReferences><sheets>');
assert.equal(inspectWorkbookMetadata({...parts,'xl/workbook.xml':workbookExternalRef},inventory).error,'external_workbook_reference_forbidden');
assert.equal(inspectWorkbookMetadata(parts,[...inventory,'xl/externalLinks/externalLink1.xml']).error,'external_workbook_link_part_forbidden');


assert.throws(()=>parseXml('<x:root/>'),/xml_namespace_prefix_unbound/,'undeclared element prefixes must be rejected');
assert.throws(()=>parseXml('<root xmlns:a="urn:same" xmlns:b="urn:same" a:id="1" b:id="2"/>'),/xml_attribute_expanded_duplicate/,'duplicate expanded attribute names must be rejected');
assert.throws(()=>parseXml('<root xmlns:xml="urn:wrong"/>'),/xml_namespace_declaration_invalid/,'reserved xml namespace binding must be protected');
assert.throws(()=>parseXml('<!DOCTYPE x [<!ENTITY e "bad">]><x/>'));
assert.throws(()=>parseXml('<x>'.repeat(130)+'</x>'.repeat(130)),/xml_depth_limit_exceeded/,'excessive XML nesting must be rejected');
console.log('GST OOXML workbook inspector tests passed.');
