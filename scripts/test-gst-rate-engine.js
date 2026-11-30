const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = { Date, console };
context.globalThis = context;
vm.runInNewContext(fs.readFileSync('assets/ils-gst-rate-data.js','utf8'), context);
vm.runInNewContext(fs.readFileSync('assets/ils-gst-rate-engine.js','utf8'), context);
const engine = context.ILSGSTRateEngine;
assert.ok(engine, 'engine must expose a public API');
const base = {
  id:'goods-1001', supplyType:'goods', code:'1001', description:'Test tariff entry',
  effectiveFrom:'2025-09-22', effectiveTo:null,
  tax:{cgst:2.5,sgst:2.5,igst:5}, cess:null, conditions:[], amendedBy:[],
  notification:{number:'09/2025-Central Tax (Rate)',issuedOn:'2025-09-17',url:'https://taxinformation.cbic.gov.in/view-pdf/1010436/ENG/Notifications'},
  verified:true,verifiedAt:'2026-11-30',verifiedBy:'reviewer'
};
assert.equal(engine.validateRecord(base).valid,true);
assert.equal(engine.resolveRate({code:'1001',supplyType:'goods',asOf:'2026-11-30',records:[base]}).status,'verified');
assert.equal(engine.resolveRate({code:'100',supplyType:'goods',asOf:'2026-11-30',records:[base]}).status,'not_verified','must not prefix-match truncated HSN');
assert.equal(engine.resolveRate({code:'1001',supplyType:'goods',asOf:'2025-09-21',records:[base]}).status,'not_verified','must respect effective-from date');
assert.equal(engine.resolveRate({code:'1001',supplyType:'goods',asOf:'2026-11-30',records:[base,{...base,id:'duplicate'}]}).status,'ambiguous','overlapping records must not silently choose one');
assert.equal(engine.resolveRate({code:'1001',supplyType:'goods',asOf:'bad',records:[base]}).status,'invalid_input');
assert.equal(engine.resolveRate({code:'1001',supplyType:'goods',asOf:'2026-11-30',records:[{...base,verified:false}]}).status,'not_verified');
assert.equal(engine.validateRecord({...base,tax:{cgst:2.5,sgst:2.5,igst:18}}).valid,false,'tax components must reconcile');
assert.equal(engine.validateRecord({...base,notification:{...base.notification,url:'https://example.com/fake.pdf'}}).valid,false,'non-official notification URL must be rejected');
assert.equal(engine.validateRecord({...base,effectiveTo:'2025-09-22'}).valid,false,'empty effective period must be rejected');
assert.equal(context.ILS_GST_RATE_DATA.records.length,0,'no fabricated tariff rows may be seeded');
console.log('PASS: GST rate engine exact-code, effective-date, notification provenance, verification and ambiguity tests.');
