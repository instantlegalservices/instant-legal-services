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
 const structureInspector=root&&root.ILS_GST_XLSX_STRUCTURE_PREFLIGHT;
 let structure=null;
 if(structureInspector&&typeof structureInspector.inspectWorkbookStructure==='function'){
  structure=await structureInspector.inspectWorkbookStructure(new Uint8Array(bytes),file.name);
  if(!structure.ok)return {ok:false,status:'structure_rejected',error:structure.error,stage:structure.status||'workbook_structure_rejected'};
 }
 const structureInspected=!!structure;
 return {
  ok:true,status:structureInspected?'local_workbook_structure_preflight_complete':'local_workbook_preflight_complete',
  integrity:{algorithm:verified.verification.algorithm,file_bytes:verified.verification.file_bytes,sha256:verified.verification.sha256},
  package:{container:packageResult.package.container,entry_count:packageResult.package.entry_count,has_content_types:packageResult.package.has_content_types,has_workbook:packageResult.package.has_workbook,contains_vba_project:packageResult.package.contains_vba_project,file_extension:packageResult.package.file_extension},
  structure:structureInspected?structure:null,
  next_step:structureInspected?'official_gstn_template_contract_mapping_required':'local_workbook_structure_inspector_not_loaded',
  message:structureInspected?'Local integrity, OOXML package and bounded workbook structure checks passed. GSTN template compatibility and matching parity remain unverified.':'Local workbook integrity and OOXML container checks passed. Workbook structure inspection was not run because its module is not loaded; GSTN compatibility remains unverified.'
 };
}
const api={MAX_XLSX_BYTES,preflightWorkbook};
if(root)root.ILS_GST_XLSX_LOCAL_PREFLIGHT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
