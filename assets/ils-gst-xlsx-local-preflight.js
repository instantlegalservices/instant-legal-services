(function(root){
'use strict';
const MAX_XLSX_BYTES=25*1024*1024;
async function preflightWorkbook(file,manifest,cryptoProvider){
 const integrity=root&&root.ILS_GST_FIXTURE_INTEGRITY;
 const packageInspector=root&&root.ILS_GST_XLSX_PACKAGE_PREFLIGHT;
 if(!integrity||typeof integrity.verifyFixtureFile!=='function')return {ok:false,status:'blocked',error:'integrity_verifier_unavailable'};
 if(!packageInspector||typeof packageInspector.inspectOOXMLPackage!=='function')return {ok:false,status:'blocked',error:'xlsx_package_inspector_unavailable'};
 if(!manifest||!['gstn_purchase_register_template','gstn_purchase_register_filled'].includes(manifest.source_kind))return {ok:false,status:'blocked',error:'source_kind_not_purchase_register'};
 if(!file||typeof file.name!=='string'||!/\.(xlsx|xlsm)$/i.test(file.name))return {ok:false,status:'blocked',error:'xlsx_or_xlsm_required'};
 if(!Number.isSafeInteger(file.size)||file.size<=0)return {ok:false,status:'blocked',error:'file_size_invalid'};
 if(file.size>MAX_XLSX_BYTES)return {ok:false,status:'blocked',error:'xlsx_exceeds_25mb_limit'};
 let bytes;
 try{
  if(typeof file.arrayBuffer!=='function')return {ok:false,status:'blocked',error:'file_unreadable'};
  bytes=await file.arrayBuffer();
 }catch(e){return {ok:false,status:'blocked',error:'file_read_failed'};}
 if(!bytes||!Number.isSafeInteger(bytes.byteLength)||bytes.byteLength!==file.size)return {ok:false,status:'blocked',error:'file_size_mismatch'};
 const snapshot={name:file.name,size:bytes.byteLength,arrayBuffer:async()=>bytes.slice(0)};
 const verified=await integrity.verifyFixtureFile(snapshot,manifest,cryptoProvider);
 if(!verified.ok)return {ok:false,status:'integrity_rejected',error:verified.error||'invalid_manifest',errors:verified.errors||[]};
 const packageResult=packageInspector.inspectOOXMLPackage(new Uint8Array(bytes),file.name);
 if(!packageResult.ok)return {ok:false,status:'package_rejected',error:packageResult.error};
 return {
  ok:true,status:'local_workbook_preflight_complete',
  integrity:{algorithm:verified.verification.algorithm,file_bytes:verified.verification.file_bytes,sha256:verified.verification.sha256},
  package:{container:packageResult.package.container,entry_count:packageResult.package.entry_count,has_content_types:packageResult.package.has_content_types,has_workbook:packageResult.package.has_workbook,contains_vba_project:packageResult.package.contains_vba_project,file_extension:packageResult.package.file_extension},
  next_step:'official_workbook_contract_inspection_required',
  message:'Local workbook integrity and OOXML container checks passed. Worksheet data, headers, formulas, validations, named ranges and GSTN compatibility have not been inspected.'
 };
}
const api={MAX_XLSX_BYTES,preflightWorkbook};
if(root)root.ILS_GST_XLSX_LOCAL_PREFLIGHT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
