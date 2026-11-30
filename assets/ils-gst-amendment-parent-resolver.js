(function(){
  'use strict';
  function normalizeKey(value){
    if(value===null || value===undefined) return '';
    return String(value).trim();
  }
  function resolveAmendmentParents(records){
    if(!Array.isArray(records)) throw new Error('Amendment records must be an array.');
    const byId=new Map(), byReference=new Map();
    for(let index=0;index<records.length;index++){
      const record=records[index];
      if(!record || typeof record!=='object' || Array.isArray(record)) throw new Error('Each amendment record must be an object.');
      const id=normalizeKey(record.id);
      if(!id) throw new Error('Every amendment record needs a stable id.');
      if(byId.has(id)) throw new Error('Duplicate amendment record id: '+id);
      const entry={record,index,id,parentId:null,status:record.isAmendment===true?'pending':'not_amendment',reason:null};
      byId.set(id,entry);
      const referenceKey=normalizeKey(record.referenceKey);
      if(referenceKey){
        if(!byReference.has(referenceKey)) byReference.set(referenceKey,[]);
        byReference.get(referenceKey).push(entry);
      }
    }
    for(const entry of byId.values()){
      if(entry.record.isAmendment!==true) continue;
      const originalRef=normalizeKey(entry.record.originalRef);
      if(!originalRef){
        entry.status='parent_not_found';
        entry.reason='Original document reference is missing.';
        continue;
      }
      const candidates=byReference.get(originalRef)||[];
      if(candidates.length===0){
        entry.status='parent_not_found';
        entry.reason='No original document has the supplied reference.';
      }else if(candidates.length>1){
        entry.status='ambiguous_parent';
        entry.reason='More than one original document has the supplied reference.';
      }else if(candidates[0].id===entry.id){
        entry.status='cycle_detected';
        entry.reason='An amendment cannot reference itself as its original document.';
      }else if(candidates[0].record.isAmendment===true){
        entry.status='parent_is_amendment';
        entry.reason='The referenced record is itself marked as an amendment; chain resolution requires an explicit verified original link.';
      }else{
        entry.parentId=candidates[0].id;
        entry.status='resolved';
        entry.reason='Unique original reference resolved.';
      }
    }
    // Defensive cycle check for future normalized inputs that may support amendment chains.
    for(const entry of byId.values()){
      if(entry.status!=='resolved') continue;
      const seen=new Set([entry.id]);
      let cursor=entry;
      while(cursor.parentId){
        if(seen.has(cursor.parentId)){
          entry.status='cycle_detected';
          entry.parentId=null;
          entry.reason='A cycle was detected in the amendment parent chain.';
          break;
        }
        seen.add(cursor.parentId);
        cursor=byId.get(cursor.parentId);
        if(!cursor) break;
        if(cursor.status!=='resolved') break;
      }
    }
    const results=[];
    for(const entry of byId.values()){
      results.push({id:entry.id,parentId:entry.parentId,status:entry.status,reason:entry.reason});
    }
    return {
      total:results.length,
      resolved:results.filter(x=>x.status==='resolved').length,
      parent_not_found:results.filter(x=>x.status==='parent_not_found').length,
      ambiguous_parent:results.filter(x=>x.status==='ambiguous_parent').length,
      cycle_detected:results.filter(x=>x.status==='cycle_detected').length,
      parent_is_amendment:results.filter(x=>x.status==='parent_is_amendment').length,
      not_amendment:results.filter(x=>x.status==='not_amendment').length,
      records:results
    };
  }
  window.ILS_GST_AMENDMENT_PARENT_RESOLVER={resolveAmendmentParents};
})();