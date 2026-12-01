(function(root){
'use strict';
const MAX_FILE_BYTES=25*1024*1024;
function cleanError(code){return {ok:false,status:'fixture_rejected',error:code};}
function toHex(buffer){
 return Array.from(new Uint8Array(buffer),byte=>byte.toString(16).padStart(2,'0')).join('');
}
async function verifyFixtureFile(file,manifest,cryptoProvider){
 const validator=root&&root.ILS_GST_FIXTURE_MANIFEST;
 if(!validator||typeof validator.validateManifest!=='function')return cleanError('manifest_validator_unavailable');
 const checked=validator.validateManifest(manifest);
 if(!checked.ok)return {ok:false,status:'invalid_manifest',errors:checked.errors};
 if(!file||typeof file.arrayBuffer!=='function')return cleanError('file_unreadable');
 if(typeof file.name!=='string'||file.name!==checked.manifest.original_filename)return cleanError('filename_mismatch');
 if(!Number.isSafeInteger(file.size)||file.size<=0)return cleanError('file_size_invalid');
 if(file.size>MAX_FILE_BYTES)return cleanError('file_exceeds_25mb_limit');
 const provider=cryptoProvider||(root&&root.crypto);
 if(!provider||!provider.subtle||typeof provider.subtle.digest!=='function')return cleanError('webcrypto_unavailable');
 let bytes;
 try{bytes=await file.arrayBuffer();}catch(e){return cleanError('file_read_failed');}
 if(!bytes||typeof bytes.byteLength!=='number'||bytes.byteLength!==file.size)return cleanError('file_size_mismatch');
 let digest;
 try{digest=await provider.subtle.digest('SHA-256',bytes);}catch(e){return cleanError('sha256_calculation_failed');}
 const actual=toHex(digest);
 if(actual!==checked.manifest.sha256)return cleanError('sha256_mismatch');
 return {
  ok:true,status:'fixture_integrity_verified',
  verification:{algorithm:'SHA-256',file_name:checked.manifest.original_filename,file_bytes:file.size,sha256:actual,source_kind:checked.manifest.source_kind,return_period:checked.manifest.return_period},
  manifest:checked.manifest
 };
}
const api={MAX_FILE_BYTES,verifyFixtureFile};
if(root)root.ILS_GST_FIXTURE_INTEGRITY=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
