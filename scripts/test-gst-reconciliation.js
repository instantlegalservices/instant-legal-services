const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync('assets/ils-gst-reconciliation.js','utf8'), sandbox, { timeout: 2000 });
const api = sandbox.window.ILS_GST_RECONCILIATION;
assert.ok(api, 'GST reconciliation module should register');
assert.equal(api.MAX_FILE_BYTES, 10 * 1024 * 1024);
assert.equal(api.MAX_ROWS, 20000);

const books = api.parseCSV([
  'Supplier GSTIN,Invoice No.,Taxable Value,Integrated Tax,Central Tax,State Tax,Cess',
  '27AAAAA0000A1Z5,INV-01,100,18,0,0,0',
  '27BBBBB0000B1Z4,INV-01,200,0,18,18,0'
].join('\r\n'));
const gst = api.parseCSV([
  'GSTIN of Supplier,Document Number,Taxable Value,IGST,CGST,SGST,Cess',
  '27BBBBB0000B1Z4,INV-01,200,0,18,18,0',
  '27AAAAA0000A1Z5,INV-01,100,18,0,0,0'
].join('\n'));
let result = api.reconcile(books,gst,'gstr2b');
assert.equal(result.summary.matched,2,'same invoice number from different suppliers must match by GSTIN + invoice');
assert.equal(result.summary.mismatches,0);
assert.equal(result.summary.missing_from_gst,0);
assert.equal(result.summary.unmatched_gst,0);

const duplicateBooks = api.parseCSV([
  'gstin,invoice_number,taxable_value,igst',
  '27AAAAA0000A1Z5,DUP-1,100,18',
  '27AAAAA0000A1Z5,DUP-1,100,18'
].join('\n'));
const duplicateGST = api.parseCSV('gstin,invoice_number,taxable_value,igst\n27AAAAA0000A1Z5,DUP-1,100,18');
result = api.reconcile(duplicateBooks,duplicateGST,'gstr2b');
assert.equal(result.summary.duplicates_in_books,2,'duplicate books rows must be flagged, not overwritten');
assert.equal(result.summary.matched,0,'duplicate keys must not be silently matched');

const componentBooks = api.parseCSV('gstin,invoice_number,taxable_value,igst,cgst,sgst\n27AAAAA0000A1Z5,TAX-1,100,18,0,0');
const componentGST = api.parseCSV('gstin,invoice_number,taxable_value,igst,cgst,sgst\n27AAAAA0000A1Z5,TAX-1,100,0,9,9');
result = api.reconcile(componentBooks,componentGST,'gstr2b');
assert.equal(result.summary.total_tax_difference,0,'equal total tax must remain equal');
assert.equal(result.summary.tax_component_mismatches,1,'different tax components must still be flagged');
assert.equal(result.summary.mismatches,1);

const blankComponentBooks = api.parseCSV('gstin,invoice_number,taxable_value,igst,cgst,sgst\n27AAAAA0000A1Z5,TAX-2,100,18,,,');
const blankComponentGST = api.parseCSV('gstin,invoice_number,taxable_value,igst,cgst,sgst\n27AAAAA0000A1Z5,TAX-2,100,,9,9');
result = api.reconcile(blankComponentBooks,blankComponentGST,'gstr2b');
assert.equal(result.summary.tax_component_mismatches,1,'blank cells in exported tax columns must be treated as zero, not ignored');

const noGSTINBooks = api.parseCSV('invoice_number,taxable_value,igst\nNO-GSTIN-1,50,9');
const noGSTINGST = api.parseCSV('invoice_number,taxable_value,igst\nNO-GSTIN-1,50,9');
result = api.reconcile(noGSTINBooks,noGSTINGST,'gstr2b');
assert.equal(result.summary.matched,1);
assert.equal(result.summary.matched_without_gstin,1);

const noInvoiceBooks = api.parseCSV('gstin,invoice_number,taxable_value,igst\n27AAAAA0000A1Z5,,50,9');
result = api.reconcile(noInvoiceBooks,api.parseCSV('gstin,invoice_number,taxable_value,igst\n27AAAAA0000A1Z5,OK-1,50,9'),'gstr2b');
assert.equal(result.summary.rows_without_invoice_number_books,1);

const quoted = api.parseCSV('invoice_number,taxable_value,description\nQ-1,100,"line one, with comma\nand a second line"');
assert.equal(quoted.rows[0].description,'line one, with comma\nand a second line','RFC4180 quoted commas and newlines must be preserved');

assert.throws(()=>api.parseCSV('invoice_number,taxable_value\n"unfinished,100'),/unfinished quoted field/);
assert.throws(()=>api.reconcile(api.parseCSV('invoice_number,description\nA-1,test'),api.parseCSV('invoice_number,description\nA-1,test'),'gstr2b'),/tax amount column/);
assert.throws(()=>api.reconcile(api.parseCSV('invoice_number,taxable_value\nA-1,not-a-number'),api.parseCSV('invoice_number,taxable_value\nA-1,100'),'gstr2b'),/Invalid taxable value/);

const toolSource = fs.readFileSync('assets/ils-tools.js','utf8');
const toolsHtml = fs.readFileSync('tools.html','utf8');
assert.ok(toolSource.includes('await logRun(reportSlug,r,r)'), 'account history must receive aggregate summary only');
assert.ok(!toolSource.includes('logRun(reportSlug,r,details)'), 'invoice-level reconciliation rows must not be saved to history');
assert.ok(toolsHtml.indexOf('ils-gst-reconciliation.js') < toolsHtml.indexOf('ils-tools.js'), 'GST engine must load before the tool UI');

console.log('PASS: RFC4180 CSV parsing, supplier-aware matching, duplicate detection, component-wise tax checks, missing keys/GSTIN, aggregate-only history and safe validation.');

const toolsSource = fs.readFileSync('assets/ils-tools.js','utf8');
const toolsHtml = fs.readFileSync('tools.html','utf8');
assert.ok(toolsSource.includes('api.reconcile(books,gst,mode)'), 'GST reconciliation UI must use the validated engine');
assert.ok(toolsSource.includes("exportCTA(reportSlug,r,details,title+' Report',{orderResult:r})"), 'Paid reconciliation reports must separate local detail rows from order metadata');
assert.ok(toolsSource.includes('results:job.orderResult??job.result'), 'Only the aggregate order result may be persisted for private reconciliation reports');
assert.ok(toolsSource.includes('detailed rows remain in this browser session'), 'Privacy notice must explain local-only detailed report output');
assert.ok(toolsSource.includes('Array.isArray(obj)'), 'Printable report export must render detail-row arrays');
assert.ok(toolsHtml.indexOf('ils-gst-reconciliation.js') < toolsHtml.indexOf('ils-tools.js'), 'Reconciliation engine must load before tool UI');
assert.ok(toolsHtml.indexOf('ils-gst-dates.js') < toolsHtml.indexOf('ils-tools.js'), 'GST date helper must load before tool UI');
assert.ok(toolsSource.includes('window.ILS_GST_DATES.getPlanningDueDate'), 'Due-date planner must use validated State/UT-aware date helper');
