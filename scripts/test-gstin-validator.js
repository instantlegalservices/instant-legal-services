const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync('assets/ils-gstin-validator.js','utf8'),sandbox,{timeout:2000});
const catalogSandbox={window:{}};
vm.runInNewContext(fs.readFileSync('assets/ils-tools-catalog.js','utf8'),catalogSandbox,{timeout:2000});
const catalog=catalogSandbox.window.ILS_TOOL_CATALOG;
assert.equal(catalog.length,209,'the existing 208 entries plus GSTIN Validator should be present');
assert.equal(catalog.filter(tool=>tool.category==='gst').length,32);
assert.equal(catalog.find(tool=>tool.slug==='gstin-validator')?.id,209);
assert.equal(catalog.find(tool=>tool.slug==='gstin-validator')?.price,0,'basic GSTIN validation should be free');
assert.equal(catalog.find(tool=>tool.slug==='gstin-validator')?.popular,true,'GSTIN validator should be discoverable as a popular GST tool');

const api=sandbox.window.ILS_GSTIN_VALIDATOR;
assert.ok(api);
for(const gstin of ['27AAACR5055K1Z7','29AAACI1195H1ZI','07AABCU9603R1ZP','27ABCD12345A1ZH'])assert.equal(api.validateGSTIN(gstin).valid,true,'valid sample: '+gstin);
assert.equal(api.validateGSTIN('27AAACR5055K1Z8').checks.checksum,false);
assert.equal(api.validateGSTIN('00AAACR5055K1Z7').checks.stateCode,false);
assert.equal(api.validateGSTIN('27AAACR5055K1A7').checks.reservedPosition,false);
assert.equal(api.validateGSTIN('27AAACR5055K1Z').checks.length,false);
assert.equal(api.validateGSTIN('27-aaacr5055k1z7').valid,true,'lowercase, spaces and hyphens should be normalised safely');
const toolsSource=fs.readFileSync('assets/ils-tools.js','utf8');
const toolsHtml=fs.readFileSync('tools.html','utf8');
assert.ok(toolsSource.includes('function gstinValidator()'),'GSTIN tool UI handler should exist');
assert.ok(toolsSource.includes("result.rows.filter(row=>!row.valid||row.duplicate)"),'paid exception report should exclude valid GSTIN rows');

assert.ok(toolsSource.includes("'gstin-validator':gstinValidator"),'GSTIN tool should be routed from the existing workspace');
assert.ok(toolsHtml.indexOf('ils-gstin-validator.js')<toolsHtml.indexOf('ils-tools.js'),'GSTIN module must load before the tool UI');

const parser={parseCSV(text){const lines=text.trim().split('\n');const headers=lines.shift().toLowerCase().split(',');return{headers,rows:lines.map(line=>Object.fromEntries(line.split(',').map((v,i)=>[headers[i],v])))}}};
const bulk=api.validateCSV(parser,'gstin,supplier\n27AAACR5055K1Z7,A\n27AAACR5055K1Z7,B\n27AAACR5055K1Z8,C');
assert.deepEqual(JSON.parse(JSON.stringify(bulk.summary)),{total:3,valid:2,invalid:1,duplicates:1,validPercent:66.67});
assert.equal(bulk.rows[1].duplicate,true);
assert.throws(()=>api.validateCSV(parser,'supplier,invoice\nA,1'),/GSTIN column/);
console.log('PASS: GSTIN structure, state code, PAN, entity code, reserved Z, checksum, bulk CSV and duplicate detection.');
