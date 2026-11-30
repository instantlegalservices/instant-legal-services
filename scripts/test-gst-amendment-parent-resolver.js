'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync('assets/ils-gst-amendment-parent-resolver.js','utf8'),sandbox,{timeout:2000});
const resolve=sandbox.window.ILS_GST_AMENDMENT_PARENT_RESOLVER.resolveAmendmentParents;
test('resolves an amendment only to one unique original reference',()=>{
  const result=resolve([
    {id:'orig-1',referenceKey:'INV-001',isAmendment:false},
    {id:'amend-1',referenceKey:'INV-001-A',originalRef:'INV-001',isAmendment:true}
  ]);
  assert.equal(result.resolved,1);
  assert.deepEqual({...result.records[1]},{id:'amend-1',parentId:'orig-1',status:'resolved',reason:'Unique original reference resolved.'});
});
test('marks missing original reference as parent_not_found',()=>{
  const result=resolve([{id:'amend-1',isAmendment:true,originalRef:'NO-SUCH-INVOICE'}]);
  assert.equal(result.parent_not_found,1);
  assert.equal(result.records[0].parentId,null);
});
test('marks missing original reference field as parent_not_found',()=>{
  const result=resolve([{id:'amend-1',isAmendment:true}]);
  assert.equal(result.records[0].status,'parent_not_found');
});
test('does not guess when more than one original shares a reference',()=>{
  const result=resolve([
    {id:'orig-1',referenceKey:'INV-001'},
    {id:'orig-2',referenceKey:'INV-001'},
    {id:'amend-1',isAmendment:true,originalRef:'INV-001'}
  ]);
  assert.equal(result.ambiguous_parent,1);
  assert.equal(result.records[2].parentId,null);
});
test('does not silently attach an amendment to another amendment',()=>{
  const result=resolve([
    {id:'orig-1',referenceKey:'INV-001'},
    {id:'amend-1',referenceKey:'INV-001-A',isAmendment:true,originalRef:'INV-001'},
    {id:'amend-2',isAmendment:true,originalRef:'INV-001-A'}
  ]);
  assert.equal(result.records[2].status,'parent_is_amendment');
  assert.equal(result.records[2].parentId,null);
});
test('detects self-reference and keeps non-amendment rows unchanged',()=>{
  const result=resolve([
    {id:'orig-1',referenceKey:'INV-001'},
    {id:'amend-1',referenceKey:'SELF',isAmendment:true,originalRef:'SELF'},
    {id:'plain-1',referenceKey:'INV-002',isAmendment:false}
  ]);
  assert.equal(result.records[1].status,'cycle_detected');
  assert.equal(result.records[2].status,'not_amendment');
});
test('rejects malformed collections and duplicate record ids',()=>{
  assert.throws(()=>resolve({}),/must be an array/);
  assert.throws(()=>resolve([null]),/must be an object/);
  assert.throws(()=>resolve([{referenceKey:'A'}]),/stable id/);
  assert.throws(()=>resolve([{id:'x'},{id:'x'}]),/Duplicate amendment record id/);
});
console.log('GST amendment parent resolver tests passed.');
