'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync('assets/ils-gst-amendment-delta.js','utf8'),sandbox,{timeout:2000});
const api=sandbox.window.ILS_GST_AMENDMENT_DELTA;
const original={taxable:1000,igst:180,cgst:0,sgst:0,cess:0,totalTax:180};
const amended={taxable:900,igst:162,cgst:0,sgst:0,cess:0,totalTax:162};
test('calculates amendment delta as amended minus original including negative deltas',()=>{
  const result=api.calculateAmendmentDelta(original,amended);
  assert.equal(result.status,'complete');
  assert.equal(result.basis,'amended_minus_original');
  assert.equal(result.delta.taxable,-100);
  assert.equal(result.delta.igst,-18);
  assert.equal(result.delta.totalTax,-18);
});
test('positive deltas and zero deltas are preserved',()=>{
  const result=api.calculateAmendmentDelta(original,{taxable:1100,igst:198,cgst:0,sgst:0,cess:0,totalTax:198});
  assert.equal(result.delta.taxable,100);
  assert.equal(result.delta.igst,18);
  assert.equal(result.delta.cess,0);
});
test('missing original or amended amount stays unknown, never silently becomes zero',()=>{
  const result=api.calculateAmendmentDelta({taxable:1000,igst:null,cgst:0,sgst:0,cess:0,totalTax:180},amended);
  assert.equal(result.status,'incomplete');
  assert.equal(result.delta.igst,null);
});
test('compares portal deltas by individual tax head and surfaces variances',()=>{
  const calculated=api.calculateAmendmentDelta(original,amended);
  const comparison=api.comparePortalDelta(calculated,{taxable:-100,igst:-18,cgst:0,sgst:0,cess:0,totalTax:-17.5},0.01);
  assert.equal(comparison.status,'variance');
  assert.equal(comparison.fields.taxable.status,'match');
  assert.equal(comparison.fields.totalTax.status,'variance');
  assert.equal(comparison.fields.totalTax.difference,0.5);
});
test('portal comparison reports unknown when either side is unavailable',()=>{
  const calculated=api.calculateAmendmentDelta({taxable:1000,igst:null,cgst:0,sgst:0,cess:0,totalTax:180},amended);
  const comparison=api.comparePortalDelta(calculated,{taxable:-100,igst:null,cgst:0,sgst:0,cess:0,totalTax:-18});
  assert.equal(comparison.fields.igst.status,'unknown');
  assert.equal(comparison.unknown_count,1);
});
test('rejects malformed numeric amounts and invalid tolerances',()=>{
  assert.throws(()=>api.calculateAmendmentDelta({...original,igst:'not-a-number'},amended),/Invalid numeric/);
  assert.throws(()=>api.comparePortalDelta(api.calculateAmendmentDelta(original,amended),amended,11),/from 0 to 10/);
});
console.log('GST amendment delta regression tests passed.');
