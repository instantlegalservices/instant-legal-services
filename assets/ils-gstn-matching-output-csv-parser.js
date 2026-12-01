(function(root){
'use strict';
const DEFAULTS={maxBytes:5*1024*1024,maxRows:50000,maxColumns:200,maxFieldLength:100000};
const HASH=/^[a-f0-9]{64}$/;
function fail(error,extra){return Object.assign({ok:false,status:'csv_rejected',error},extra||{});}
function normalizeHeader(s){return s.trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US');}
function validateProvenance(p){
 return !!p&&p.source_kind==='gstn_matching_output_csv'&&typeof p.fixture_id==='string'&&!!p.fixture_id.trim()&&
  typeof p.sha256==='string'&&HASH.test(p.sha256)&&typeof p.tool_version==='string'&&!!p.tool_version.trim();
}
function scanDelimiter(text,delimiter){
 let inQuotes=false,count=0,recordCount=0,fieldCount=1;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){if(inQuotes&&text[i+1]==='"'){i++;continue;}inQuotes=!inQuotes;continue;}
  if(!inQuotes&&(c==='\n'||c==='\r')){if(fieldCount>1||recordCount===0)recordCount++;fieldCount=1;if(c==='\r'&&text[i+1]==='\n')i++;if(recordCount>0)break;continue;}
  if(!inQuotes&&c===delimiter){count++;fieldCount++;}
 }
 return count;
}
function detectDelimiter(text){
 const sample=text.replace(/^\uFEFF/,'');
 const counts=[',',';','\t'].map(d=>({delimiter:d,count:scanDelimiter(sample,d)}));
 const max=Math.max(...counts.map(x=>x.count));
 if(max===0)return fail('delimiter_not_detected');
 const winners=counts.filter(x=>x.count===max);
 if(winners.length!==1)return fail('delimiter_ambiguous');
 return {ok:true,delimiter:winners[0].delimiter};
}
function parseRecords(text,delimiter,limits){
 const records=[];let row=[],field='',quoted=false,afterQuote=false;
 function pushField(){if(field.length>limits.maxFieldLength)throw new Error('field_limit_exceeded');row.push(field);field='';afterQuote=false;}
 function pushRow(){pushField();records.push(row);row=[];if(records.length>limits.maxRows+1)throw new Error('row_limit_exceeded');}
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){
   if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;afterQuote=true;}}
   else field+=c;
   continue;
  }
  if(afterQuote&&c!==delimiter&&c!=='\r'&&c!=='\n'&&c!==' '&&c!=='\t')throw new Error('unexpected_character_after_quote');
  if(c==='"'){
   if(field.length!==0)throw new Error('quote_in_unquoted_field');
   quoted=true;continue;
  }
  if(c===delimiter){pushField();continue;}
  if(c==='\r'||c==='\n'){pushRow();if(c==='\r'&&text[i+1]==='\n')i++;continue;}
  if(afterQuote&&(c===' '||c==='\t'))continue;
  field+=c;
 }
 if(quoted)throw new Error('unterminated_quoted_field');
 if(field.length||row.length||afterQuote)pushRow();
 return records;
}
function parseCsv(input,options){
 const opts=Object.assign({},DEFAULTS,options||{});
 if(typeof input!=='string')return fail('csv_text_required');
 if(!opts.provenance||!validateProvenance(opts.provenance))return fail('valid_provenance_required');
 const text=input.charCodeAt(0)===0xFEFF?input.slice(1):input;
 if(!text.trim())return fail('csv_empty');
 if(new TextEncoder().encode(text).length>opts.maxBytes)return fail('file_size_limit_exceeded');
 const detected=opts.delimiter?{ok:true,delimiter:opts.delimiter}:detectDelimiter(text);
 if(!detected.ok)return detected;
 if(![',',';','\t'].includes(detected.delimiter))return fail('delimiter_unsupported');
 let records;
 try{records=parseRecords(text,detected.delimiter,opts);}catch(e){return fail(e.message==='field_limit_exceeded'||e.message==='row_limit_exceeded'?e.message:e.message);}
 if(!records.length||!records[0].length)return fail('header_missing');
 const headers=records.shift().map(h=>h.trim());
 if(headers.length>opts.maxColumns)return fail('column_limit_exceeded');
 if(headers.some(h=>!h))return fail('blank_header');
 const normalized=headers.map(normalizeHeader);
 if(new Set(normalized).size!==normalized.length)return fail('duplicate_headers');
 const rows=[],seen=new Set(),unknownColumns=headers.filter(h=>!(opts.knownHeaders||[]).some(k=>normalizeHeader(k)===normalizeHeader(h)));
 for(let i=0;i<records.length;i++){
  const cells=records[i];
  if(cells.length===1&&cells[0]===''&&i===records.length-1)continue;
  if(cells.length!==headers.length)return fail('row_column_count_mismatch',{row_number:i+2});
  const obj=Object.create(null);headers.forEach((h,j)=>{obj[h]=cells[j];});
  const key=JSON.stringify(headers.map(h=>obj[h]));
  if(seen.has(key))return fail('duplicate_data_row',{row_number:i+2});
  seen.add(key);
  const resultLabelColumn=opts.resultLabelColumn;
  const mismatchTerminologyColumn=opts.mismatchTerminologyColumn;
  rows.push({row_number:i+2,fields:obj,result_label:resultLabelColumn&&Object.prototype.hasOwnProperty.call(obj,resultLabelColumn)?obj[resultLabelColumn]:null,
   mismatch_terminology:mismatchTerminologyColumn&&Object.prototype.hasOwnProperty.call(obj,mismatchTerminologyColumn)?obj[mismatchTerminologyColumn]:null});
 }
 return {ok:true,status:'csv_parsed',delimiter:detected.delimiter,headers,unknown_columns:unknownColumns,row_count:rows.length,rows,
  provenance:{source_kind:opts.provenance.source_kind,fixture_id:opts.provenance.fixture_id,sha256:opts.provenance.sha256,tool_version:opts.provenance.tool_version},
  privacy:'parser_errors_do_not_echo_cell_values',semantic_mapping:'not_performed'};
}
const api={DEFAULTS,validateProvenance,detectDelimiter,parseCsv};
if(root)root.ILS_GSTN_MATCHING_OUTPUT_CSV_PARSER=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
