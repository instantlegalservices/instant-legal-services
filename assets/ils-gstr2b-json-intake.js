(function(){
  'use strict';
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const MAX_DEPTH = 32;
  const MAX_NODES = 100000;
  function inspectJSON(text){
    if(typeof text !== 'string') throw new Error('Select a JSON file encoded as text.');
    const bytes = new TextEncoder().encode(text).byteLength;
    if(bytes > MAX_FILE_BYTES) throw new Error('GSTR-2B JSON exceeds the 10 MB safety limit.');
    if(!text.trim()) throw new Error('The selected JSON file is empty.');
    let value;
    try { value = JSON.parse(text); }
    catch(e){ throw new Error('Invalid JSON: check the downloaded file and try again.'); }
    if(!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('Unsupported JSON root: expected a JSON object. No records were imported.');
    const rootKeys = Object.keys(value).sort();
    const arrays = [];
    const objects = [];
    let nodes = 0;
    function walk(node,path,depth){
      nodes++;
      if(nodes > MAX_NODES) throw new Error('JSON structure exceeds the safety inspection limit.');
      if(depth > MAX_DEPTH) throw new Error('JSON nesting exceeds the safety inspection limit.');
      if(Array.isArray(node)){
        arrays.push({path,count:node.length});
        const sample = node.slice(0,Math.min(node.length,3));
        sample.forEach((item,index)=>walk(item,path+'['+index+']',depth+1));
        return;
      }
      if(node && typeof node === 'object'){
        const keys = Object.keys(node).sort();
        if(path) objects.push({path,keys});
        for(const key of keys) walk(node[key],path ? path+'.'+key : key,depth+1);
      }
    }
    walk(value,'',0);
    return {
      ok:true,
      status:'schema_unmapped',
      schema_mapped:false,
      import_ready:false,
      file_bytes:bytes,
      root_keys:rootKeys,
      arrays,
      object_shapes:objects.slice(0,250),
      inspected_nodes:nodes,
      message:'JSON parsed safely. GSTN schema mapping is not enabled; no invoice records or tax classifications were imported.'
    };
  }
  async function inspectFile(file){
    if(!file || typeof file.text !== 'function') throw new Error('Choose a local JSON file to inspect.');
    if(typeof file.name !== 'string' || !/\\.json$/i.test(file.name)) throw new Error('Choose a file with a .json extension.');
    if(!Number.isFinite(file.size) || file.size < 0) throw new Error('The selected file size could not be verified.');
    if(file.size > MAX_FILE_BYTES) throw new Error('GSTR-2B JSON exceeds the 10 MB safety limit.');
    let text;
    try { text = await file.text(); }
    catch(e){ throw new Error('The selected file could not be read. Try downloading it again.'); }
    return inspectJSON(text);
  }
  window.ILS_GSTR2B_JSON_INTAKE = {MAX_FILE_BYTES,MAX_DEPTH,MAX_NODES,inspectJSON,inspectFile};
})();