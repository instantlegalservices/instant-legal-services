(function(root){
'use strict';
const MAX_XML_NODES=200000,MAX_XML_DEPTH=128,MAX_SHEETS=512,MAX_RELATIONSHIPS=2048;
function fail(error){return {ok:false,status:'workbook_structure_rejected',error};}
function decodeEntities(value){
 return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,(all,entity)=>{
  if(entity==='amp')return '&';if(entity==='lt')return '<';if(entity==='gt')return '>';
  if(entity==='quot')return '"';if(entity==='apos')return "'";
  const cp=entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):parseInt(entity.slice(1),10);
  if(!Number.isInteger(cp)||cp<=0||cp>0x10ffff||(cp>=0xd800&&cp<=0xdfff))throw new Error('xml_entity_invalid');
  return String.fromCodePoint(cp);
 }).replace(/&[^;\s]+;/g,()=>{throw new Error('xml_entity_unsupported');});
}
function parseXml(xml){
 if(typeof xml!=='string'||xml.length>5*1024*1024||/<!DOCTYPE|<!ENTITY/i.test(xml))throw new Error('xml_input_rejected');
 const rootNode={name:'#document',attrs:{},children:[],text:''},stack=[rootNode];
 const tokens=xml.match(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]*>|[^<]+/g)||[];
 if(tokens.join('')!==xml)throw new Error('xml_tokenization_failed');
 let count=0;
 for(const token of tokens){
  if(token.startsWith('<!--')||token.startsWith('<?'))continue;
  if(token.startsWith('<![CDATA[')){stack[stack.length-1].text+=token.slice(9,-3);continue;}
  if(token.startsWith('</')){
   const name=token.slice(2,-1).trim();
   if(stack.length<2||stack[stack.length-1].name!==name)throw new Error('xml_tag_mismatch');
   stack.pop();continue;
  }
  if(token.startsWith('<!'))throw new Error('xml_declaration_unsupported');
  if(token.startsWith('<')){
   const selfClosing=/\/\s*>$/.test(token),inside=token.slice(1,selfClosing?-2:-1).trim();
   const m=inside.match(/^([^\s/>]+)/);if(!m)throw new Error('xml_tag_invalid');
   const name=m[1],rest=inside.slice(name.length),attrs={};
   const attrRe=/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/gy;let pos=0,match;
   while(pos<rest.length){while(/\s/.test(rest[pos]||' '))pos++;if(pos>=rest.length)break;
    attrRe.lastIndex=pos;match=attrRe.exec(rest);if(!match)throw new Error('xml_attribute_invalid');
    if(Object.prototype.hasOwnProperty.call(attrs,match[1]))throw new Error('xml_attribute_duplicate');
    attrs[match[1]]=decodeEntities(match[3]!==undefined?match[3]:match[4]);pos=attrRe.lastIndex;
   }
   const node={name,attrs,children:[],text:''};stack[stack.length-1].children.push(node);
   if(++count>MAX_XML_NODES)throw new Error('xml_node_limit_exceeded');
   if(!selfClosing){if(stack.length>MAX_XML_DEPTH)throw new Error('xml_depth_limit_exceeded');stack.push(node);}
  }else if(token)stack[stack.length-1].text+=decodeEntities(token);
 }
 if(stack.length!==1||rootNode.children.length!==1)throw new Error('xml_document_unbalanced');
 const document=rootNode.children[0];validateNamespaces(document);
 return document;
}
function validateNamespaces(node,inherited={'xml':'http://www.w3.org/XML/1998/namespace'}){
 const ns={...inherited},attrs=node.attrs||{};
 for(const [key,value] of Object.entries(attrs)){
  if(key==='xmlns')ns['']=value;
  else if(key.startsWith('xmlns:')){
   const prefix=key.slice(6);
   if(!prefix||prefix==='xmlns'||(prefix==='xml'&&value!=='http://www.w3.org/XML/1998/namespace')||(prefix!=='xml'&&!value))throw new Error('xml_namespace_declaration_invalid');
   ns[prefix]=value;
  }
 }
 const resolve=(name,isAttribute)=>{
  const parts=name.split(':');
  if(parts.length>2||parts.some(part=>! /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(part)))throw new Error('xml_qualified_name_invalid');
  if(parts.length===1)return isAttribute?'':(ns['']||'');
  const prefix=parts[0];
  if(prefix==='xmlns')throw new Error('xml_namespace_prefix_reserved');
  if(!Object.prototype.hasOwnProperty.call(ns,prefix))throw new Error('xml_namespace_prefix_unbound');
  return ns[prefix];
 };
 resolve(node.name,false);
 const expanded=new Set();
 for(const key of Object.keys(attrs)){
  if(key==='xmlns'||key.startsWith('xmlns:'))continue;
  const uri=resolve(key,true),local=key.split(':').pop(),expandedKey=uri+'|'+local;
  if(expanded.has(expandedKey))throw new Error('xml_attribute_expanded_duplicate');
  expanded.add(expandedKey);
 }
 for(const child of node.children||[])validateNamespaces(child,ns);
}
function localName(name){const i=name.indexOf(':');return i<0?name:name.slice(i+1);}
function descendants(node,name,out=[]){for(const child of node.children){if(localName(child.name)===name)out.push(child);descendants(child,name,out);}return out;}
function attr(node,name){for(const key of Object.keys(node.attrs)){if(localName(key)===name)return node.attrs[key];}return null;}
function normalizeTarget(target){
 if(typeof target!=='string'||!target||/[?#\\]/.test(target))throw new Error('relationship_target_invalid');
 let path=target.startsWith('/')?target.slice(1):'xl/'+target;
 const out=[];
 for(const segment of path.split('/')){if(!segment||segment==='.')continue;if(segment==='..'){if(!out.length)throw new Error('relationship_target_escapes_package');out.pop();}else out.push(segment);}
 const normalized=out.join('/');
 if(!normalized.startsWith('xl/'))throw new Error('relationship_target_outside_xl');
 return normalized;
}
function validateContentTypes(xml,entryInventory,requiredParts){
 const root=parseXml(xml);
 if(localName(root.name)!=='Types')return {ok:false,error:'content_types_root_invalid'};
 const defaults=new Map(),overrides=new Map();
 for(const node of root.children||[]){
  const kind=localName(node.name);
  if(kind==='Default'){
   const ext=attr(node,'Extension'),type=attr(node,'ContentType');
   if(!ext||!type||defaults.has(ext.toLowerCase()))return {ok:false,error:'content_type_default_invalid'};
   defaults.set(ext.toLowerCase(),type);
  }else if(kind==='Override'){
   const part=attr(node,'PartName'),type=attr(node,'ContentType');
   if(!part||!part.startsWith('/')||!type)return {ok:false,error:'content_type_override_invalid'};
   const path=part.slice(1);
   if(path.split('/').some(segment=>!segment||segment==='.'||segment==='..')||overrides.has(path))return {ok:false,error:'content_type_override_duplicate_or_unsafe'};
   if(!entryInventory.includes(path))return {ok:false,error:'content_type_part_missing'};
   overrides.set(path,type);
  }else return {ok:false,error:'content_type_element_unsupported'};
 }
 for(const path of requiredParts){
  if(!entryInventory.includes(path))return {ok:false,error:'content_type_required_part_missing'};
  const type=overrides.get(path)||defaults.get(path.split('.').pop().toLowerCase());
  if(!type)return {ok:false,error:'content_type_declaration_missing'};
  if(path==='xl/workbook.xml'&&!/(spreadsheetml\.sheet\.main\+xml|ms-excel\.sheet\.macroEnabled\.main\+xml)$/.test(type))return {ok:false,error:'workbook_content_type_invalid'};
  if(path.startsWith('xl/worksheets/')&&!/worksheet\+xml$/.test(type))return {ok:false,error:'worksheet_content_type_invalid'};
  if(path==='xl/styles.xml'&&!/styles\+xml$/.test(type))return {ok:false,error:'styles_content_type_invalid'};
  if(path==='xl/sharedStrings.xml'&&!/sharedStrings\+xml$/.test(type))return {ok:false,error:'shared_strings_content_type_invalid'};
 }
 return {ok:true,count:overrides.size};
}
function validateDefinedNameReferences(formula,sheetNames){
 if(typeof formula!=='string'||!formula.trim())return false;
 if(/#REF!|[\\[\\]]/.test(formula))return false;
 const refs=[];
 const quoted=/'((?:[^']|'')+)'!/g;let match;
 while((match=quoted.exec(formula))!==null)refs.push(match[1].replace(/''/g,"'"));
 const unquoted=/(^|[-=+*/,( ])([A-Za-z_][A-Za-z0-9_.]*)!/g;
 while((match=unquoted.exec(formula))!==null)refs.push(match[2]);
 const known=new Set(sheetNames.map(name=>name.toLocaleLowerCase()));
 return refs.every(name=>known.has(name.toLocaleLowerCase()));
}
function inspectWorkbookMetadata(parts,entryInventory){
 try{
  if(!parts||typeof parts!=='object'||!parts['xl/workbook.xml']||!parts['xl/_rels/workbook.xml.rels'])return fail('workbook_or_relationships_missing');
  const contentTypeParts=['xl/workbook.xml','xl/styles.xml','xl/sharedStrings.xml'].filter(path=>!!parts[path]);
  const declaredTypes=validateContentTypes(parts['[Content_Types].xml'],entryInventory,contentTypeParts);
  if(!declaredTypes.ok)return fail(declaredTypes.error);
  const workbook=parseXml(parts['xl/workbook.xml']),rels=parseXml(parts['xl/_rels/workbook.xml.rels']);
  const relNodes=descendants(rels,'Relationship');
  if(relNodes.length>MAX_RELATIONSHIPS)return fail('relationship_count_exceeded');
  if(entryInventory.some(path=>String(path).toLowerCase().startsWith('xl/externallinks/')))return fail('external_workbook_link_part_forbidden');
  if(descendants(workbook,'externalReference').length)return fail('external_workbook_reference_forbidden');
  const relationships=new Map();
  for(const node of relNodes){
   const id=attr(node,'Id'),target=attr(node,'Target'),mode=attr(node,'TargetMode'),type=attr(node,'Type');
   if(!id||!target||relationships.has(id))return fail('relationship_invalid_or_duplicate');
   if(mode&&mode.toLowerCase()==='external')return fail('external_relationship_forbidden');
   if(type&&(type.endsWith('/externalLink')||type.endsWith('/externalLinkPath')))return fail('external_workbook_link_relationship_forbidden');
   relationships.set(id,{target:normalizeTarget(target),type});
  }
  const workbookPr=descendants(workbook,'workbookPr');
  if(workbookPr.length>1)return fail('workbook_properties_duplicate');
  const calcPr=descendants(workbook,'calcPr');
  if(calcPr.length>1)return fail('calculation_properties_duplicate');
  if(calcPr.length){
   const mode=attr(calcPr[0],'calcMode');
   if(mode!==null&&!['auto','manual','autoNoTable'].includes(mode))return fail('calculation_mode_invalid');
   for(const flag of ['fullCalcOnLoad','forceFullCalc','iterate','iterateOnly']){
    const value=attr(calcPr[0],flag);
    if(value!==null&&!['0','1','true','false'].includes(value))return fail('calculation_flag_invalid');
   }
   for(const number of ['iterateCount','iterateDelta']){
    const value=attr(calcPr[0],number);
    if(value!==null&&(!Number.isFinite(Number(value))||Number(value)<0))return fail('calculation_numeric_setting_invalid');
   }
  }
  let dateSystem='1900';
  if(workbookPr.length){
   const date1904=attr(workbookPr[0],'date1904');
   if(date1904!==null&&!['0','1','true','false'].includes(date1904))return fail('date_system_flag_invalid');
   if(date1904==='1'||date1904==='true')dateSystem='1904';
  }
  const definedNameNodes=descendants(workbook,'definedName');
  if(definedNameNodes.length>10000)return fail('defined_name_limit_exceeded');
  const sheetNodes=descendants(workbook,'sheet');
  if(!sheetNodes.length||sheetNodes.length>MAX_SHEETS)return fail('sheet_count_invalid');
  const sheetNames=sheetNodes.map(node=>attr(node,'name')).filter(Boolean);
  const definedNames=new Set();
  for(const node of definedNameNodes){
   const name=attr(node,'name'),localSheetId=attr(node,'localSheetId'),formula=String(node.text||'').trim();
   if(!name||formula.length>8192)return fail('defined_name_invalid');
   if(localSheetId!==null&&(!/^\d+$/.test(localSheetId)||!Number.isSafeInteger(Number(localSheetId))||Number(localSheetId)>=sheetNodes.length))return fail('defined_name_scope_invalid');
   const scope=localSheetId===null?'workbook':localSheetId;
   const key=name.toLocaleLowerCase()+'::'+scope;
   if(definedNames.has(key))return fail('defined_name_duplicate_in_scope');
   if(!validateDefinedNameReferences(formula,sheetNames))return fail('defined_name_reference_invalid');
   definedNames.add(key);
  }
  const seenNames=new Set(),seenSheetIds=new Set(),sheets=[];
  for(const node of sheetNodes){
   const name=attr(node,'name'),sheetId=attr(node,'sheetId'),rid=attr(node,'id');
   if(!name||!sheetId||!rid||!relationships.has(rid))return fail('sheet_relationship_unresolved');
   if(!/^\d+$/.test(sheetId)||!Number.isSafeInteger(Number(sheetId))||Number(sheetId)<1||seenSheetIds.has(sheetId))return fail('sheet_id_invalid_or_duplicate');
   seenSheetIds.add(sheetId);
   const key=name.toLocaleLowerCase();
   if(seenNames.has(key))return fail('sheet_name_duplicate');
   seenNames.add(key);
   const state=attr(node,'state')||'visible';
   if(!['visible','hidden','veryHidden'].includes(state))return fail('sheet_visibility_invalid');
   const relationship=relationships.get(rid);
   if(!relationship.type||!relationship.type.endsWith('/worksheet'))return fail('sheet_relationship_type_invalid');
   if(!Array.isArray(entryInventory)||!entryInventory.includes(relationship.target))return fail('worksheet_relationship_target_missing');
   sheets.push({name,sheet_id:sheetId,relationship_id:rid,target:relationship.target,visibility:state});
  }
  const worksheetTypes=validateContentTypes(parts['[Content_Types].xml'],entryInventory,sheets.map(sheet=>sheet.target));
  if(!worksheetTypes.ok)return fail(worksheetTypes.error);
  let sharedStringCount=null,sharedStringUniqueCount=null;
  if(parts['xl/sharedStrings.xml']){
   const shared=parseXml(parts['xl/sharedStrings.xml']);
   const rootAttrs=shared.attrs||{};
   sharedStringCount=rootAttrs.count?Number(rootAttrs.count):null;
   sharedStringUniqueCount=rootAttrs.uniqueCount?Number(rootAttrs.uniqueCount):descendants(shared,'si').length;
   if((sharedStringCount!==null&&!Number.isSafeInteger(sharedStringCount))||!Number.isSafeInteger(sharedStringUniqueCount))return fail('shared_string_count_invalid');
  }
  let stylePartPresent=!!parts['xl/styles.xml'],cellStyleCount=null,customNumberFormatCount=0,builtInFormatReferences=[],customNumberFormatIds=new Set();
  if(stylePartPresent){
   const styles=parseXml(parts['xl/styles.xml']);
   const xfs=descendants(styles,'cellXfs');
   if(xfs.length!==1)return fail('cell_xfs_section_invalid');
   const xfNodes=descendants(xfs[0],'xf');
   cellStyleCount=xfNodes.length;
   const declared=attr(xfs[0],'count');
   if(!cellStyleCount||cellStyleCount>65536||(declared!==null&&Number(declared)!==cellStyleCount))return fail('cell_style_count_invalid');
   const numFmts=descendants(styles,'numFmts');
   if(numFmts.length>1)return fail('number_format_section_duplicate');
   if(numFmts.length){
    const formats=descendants(numFmts[0],'numFmt');
    const ids=new Set();
    for(const format of formats){
     const id=Number(attr(format,'numFmtId')),code=attr(format,'formatCode');
     if(!Number.isSafeInteger(id)||id<164||id>65535||!code||ids.has(id))return fail('custom_number_format_invalid');
     ids.add(id);customNumberFormatIds.add(id);
    }
    customNumberFormatCount=ids.size;
    const declaredFormats=attr(numFmts[0],'count');
    if(declaredFormats!==null&&Number(declaredFormats)!==customNumberFormatCount)return fail('custom_number_format_count_invalid');
   }
   for(const xf of xfNodes){
    const numFmtId=attr(xf,'numFmtId');
    if(numFmtId!==null){
     const id=Number(numFmtId);
     if(!Number.isSafeInteger(id)||id<0||id>65535)return fail('cell_number_format_reference_invalid');
     if(id>=164&&!customNumberFormatIds.has(id))return fail('custom_number_format_reference_missing');
     if(id<164)builtInFormatReferences.push(id);
    }
   }
  }
  return {ok:true,status:'workbook_structure_inspected',sheet_count:sheets.length,sheets,relationship_count:relationships.size,date_system:dateSystem,defined_name_count:definedNameNodes.length,shared_strings:{present:!!parts['xl/sharedStrings.xml'],count:sharedStringCount,unique_count:sharedStringUniqueCount},styles_part_present:stylePartPresent,cell_style_count:cellStyleCount,custom_number_format_count:customNumberFormatCount,built_in_number_format_references:[...new Set(builtInFormatReferences)],calculation_mode:calcPr.length?(attr(calcPr[0],'calcMode')||'auto'):'default',external_relationships_allowed:false,privacy:'metadata_only_no_cell_values_returned'};
 }catch(e){return fail(e&&e.message?e.message:'xml_metadata_invalid');}
}
const api={MAX_XML_NODES,MAX_XML_DEPTH,MAX_SHEETS,MAX_RELATIONSHIPS,parseXml,validateNamespaces,validateDefinedNameReferences,inspectWorkbookMetadata};
if(root)root.ILS_GST_OOXML_WORKBOOK_INSPECTOR=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
