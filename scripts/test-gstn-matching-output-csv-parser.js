'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const api=require('../assets/ils-gstn-matching-output-csv-parser.js');
const provenance={source_kind:'gstn_matching_output_csv',fixture_id:'synthetic-fixture-01',sha256:'b'.repeat(64),tool_version:'synthetic-tool-version'};
const parse=(csv,options={})=>api.parseCsv(csv,{provenance,...options});
test('parses UTF-8 BOM, comma delimiter, quoted commas and escaped quotes',()=>{
 const r=parse('\uFEFFInvoice,Result,Note\r\nA-1,Exact Match,"hello, ""world"""\r\n',{knownHeaders:['Invoice','Result'],resultLabelColumn:'Result'});
 assert.equal(r.ok,true);assert.equal(r.rows[0].fields.Note,'hello, "world"');assert.equal(r.rows[0].result_label,'Exact Match');
});
test('detects semicolon and tab delimiters',()=>{
 assert.equal(parse('A;B\n1;2').delimiter,';');assert.equal(parse('A\tB\n1\t2').delimiter,'\t');
});
test('rejects ambiguous and undetectable delimiters',()=>{
 assert.equal(api.detectDelimiter('A,B;C\n1,2;3').error,'delimiter_ambiguous');
 assert.equal(api.detectDelimiter('single column\nvalue').error,'delimiter_not_detected');
});
test('rejects duplicate and blank headers after normalization',()=>{
 assert.equal(parse('Name,name\nA,B').error,'duplicate_headers');assert.equal(parse('Name,\nA,B').error,'blank_header');
});
test('rejects inconsistent row widths without exposing values',()=>{
 const r=parse('A,B\nSECRET,VALUE,EXTRA');assert.equal(r.error,'row_column_count_mismatch');assert.equal(JSON.stringify(r).includes('SECRET'),false);
});
test('supports CRLF, LF and embedded newlines in quoted cells',()=>{
 const r=parse('A,B\r\n1,"line one\nline two"\r\n2,ok\n');assert.equal(r.row_count,2);assert.equal(r.rows[0].fields.B,'line one\nline two');
});
test('rejects malformed quotes and quote characters in unquoted fields',()=>{
 assert.equal(parse('A,B\n1,"broken').error,'unterminated_quoted_field');
 assert.equal(parse('A,B\n1,ab"cd').error,'quote_in_unquoted_field');
});
test('rejects duplicate data rows',()=>{assert.equal(parse('A,B\n1,2\n1,2').error,'duplicate_data_row');});
test('preserves unknown columns and does not perform semantic mapping',()=>{
 const r=parse('A,Unfamiliar\n1,Keep',{knownHeaders:['A']});assert.deepEqual(r.unknown_columns,['Unfamiliar']);assert.equal(r.semantic_mapping,'not_performed');
});
test('requires fixture-linked SHA-256 provenance',()=>{
 assert.equal(api.parseCsv('A,B\n1,2',{}).error,'valid_provenance_required');
 assert.equal(parse('A,B\n1,2',{provenance:{...provenance,sha256:'bad'}}).error,'valid_provenance_required');
});
test('enforces file, field, row and column limits',()=>{
 assert.equal(parse('A,B\n1,2',{maxBytes:2}).error,'file_size_limit_exceeded');
 assert.equal(parse('A,B\n12345,2',{maxFieldLength:3}).error,'field_limit_exceeded');
 assert.equal(parse('A,B\n1,2\n3,4',{maxRows:1}).error,'row_limit_exceeded');
 assert.equal(parse('A,B,C\n1,2,3',{maxColumns:2}).error,'column_limit_exceeded');
});
test('requires consistent schema and keeps mismatch terminology separate',()=>{
 const r=parse('Result,Term\nExact,Mismatch',{resultLabelColumn:'Result',mismatchTerminologyColumn:'Term'});
 assert.equal(r.rows[0].result_label,'Exact');assert.equal(r.rows[0].mismatch_terminology,'Mismatch');assert.equal(r.semantic_mapping,'not_performed');
});
console.log('GSTN matching output CSV parser tests passed.');
