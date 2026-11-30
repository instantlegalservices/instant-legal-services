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


const rowBooks = api.parseCSV('gstin,invoice_number,taxable_value,igst\n27AAAAA0000A1Z5,MISMATCH-1,100,18\n27AAAAA0000A1Z5,BOOKS-ONLY,50,9');
const rowGST = api.parseCSV('gstin,invoice_number,taxable_value,igst\n27AAAAA0000A1Z5,MISMATCH-1,101,18\n27AAAAA0000A1Z5,GST-ONLY,75,13');
result = api.reconcile(rowBooks,rowGST,'gstr2b');
const mismatchDetail = result.details.find(item => item.status === 'Mismatch');
const booksOnlyDetail = result.details.find(item => item.status === 'Missing in GST dataset');
const gstOnlyDetail = result.details.find(item => item.status === 'GST-only invoice');
assert.equal(mismatchDetail.books_row,2,'mismatch report must retain books physical CSV row');
assert.equal(mismatchDetail.gst_row,2,'mismatch report must retain GST physical CSV row');
assert.equal(booksOnlyDetail.books_row,3,'missing-in-GST report must retain books physical CSV row');
assert.equal(gstOnlyDetail.gst_row,3,'GST-only report must retain GST physical CSV row');

const noTaxBooks = api.parseCSV('gstin,invoice_number,taxable_value,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,NO-TAX-1,100,,,,');
const noTaxGST = api.parseCSV('gstin,invoice_number,taxable_value,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,NO-TAX-1,100,,,,');
result = api.reconcile(noTaxBooks,noTaxGST,'gstr2b');
assert.equal(result.summary.rows_without_tax_data_books,1,'all-blank tax columns must be disclosed as unavailable');
assert.equal(result.summary.rows_without_tax_data_gst,1,'all-blank tax columns must be disclosed as unavailable');
assert.equal(result.details.some(item => item.status === 'Mismatch'),false,'unknown tax values must not be reported as zero-tax matches');
assert.equal(result.details.filter(item => item.status === 'Tax data unavailable in books').length,1,'unknown books tax values must appear in exception report');
assert.equal(result.details.filter(item => item.status === 'Tax data unavailable in GST data').length,1,'unknown GST tax values must appear in exception report');


const officialExactBooks = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,EXACT-1,2026-04-01,100,18,18,0,0,0');
const officialExactGST = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,EXACT-1,2026-04-01,100,18,18,0,0,0');
result = api.reconcile(officialExactBooks,officialExactGST,'gstr2b');
assert.equal(result.summary.exact_matches,1,'all seven official parameters must classify as exact');
assert.equal(result.summary.partial_matches,0);
assert.equal(result.summary.multi_parameter_variances,0);
const officialPartialGST = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,EXACT-1,2026-04-01,101,18,18,0,0,0');
result = api.reconcile(officialExactBooks,officialPartialGST,'gstr2b');
assert.equal(result.summary.unmatched,1,'identity and date match with a tax-value variance must classify as GSTN Unmatched');
assert.equal(result.details.find(item=>item.status==='Unmatched').match_category,'Unmatched');
const dateOnlyGST = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,EXACT-1,2026-04-02,100,18,18,0,0,0');
result = api.reconcile(officialExactBooks,dateOnlyGST,'gstr2b');
assert.equal(result.summary.partial_matches,1,'a single document-date variance with otherwise complete equal data must classify as partial');
assert.equal(result.details.find(item=>item.status==='Mismatch').match_category,'Partial match');
result = api.reconcile(noGSTINBooks,noGSTINGST,'gstr2b');
assert.equal(result.summary.insufficient_data_matches,1,'missing GSTIN must never be labelled exact');


const noReportedTotalBooks = api.parseCSV(`gstin,document_type,invoice_number,document_date,taxable_value,igst,cgst,sgst,cess
27AAAAA0000A1Z5,INV,NO-TOTAL,2026-04-01,100,18,0,0,0`);
const noReportedTotalGST = api.parseCSV(`gstin,document_type,invoice_number,document_date,taxable_value,igst,cgst,sgst,cess
27AAAAA0000A1Z5,INV,NO-TOTAL,2026-04-01,100,18,0,0,0`);
result = api.reconcile(noReportedTotalBooks,noReportedTotalGST,'gstr2b');
assert.equal(result.summary.exact_matches,1,'GSTN total tax is the sum of IGST, CGST, SGST and cess; a separate total_tax column is not mandatory');
assert.equal(result.summary.insufficient_data_matches,0);
assert.equal(result.summary.unmatched,0);

const missingHeadBooks = api.parseCSV(`gstin,document_type,invoice_number,document_date,taxable_value,igst,cgst,sgst,cess
27AAAAA0000A1Z5,INV,MISSING-HEAD,2026-04-01,100,,,,`);
const missingHeadGST = api.parseCSV(`gstin,document_type,invoice_number,document_date,taxable_value,igst,cgst,sgst,cess
27AAAAA0000A1Z5,INV,MISSING-HEAD,2026-04-01,100,,,,`);
result = api.reconcile(missingHeadBooks,missingHeadGST,'gstr2b');
assert.equal(result.summary.exact_matches,0,'all tax-head values missing must not be inferred as zero');
assert.equal(result.summary.insufficient_data_matches,1,'missing tax-head evidence remains insufficient');

const toleranceBooks = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,TOL-1,2026-04-01,100,18,18,0,0,0');
const toleranceGST = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,TOL-1,2026-04-01,100,18,15,3,0,0');
result = api.reconcile(toleranceBooks,toleranceGST,'gstr2b',{taxHeadTolerance:{igst:0.01,cgst:0.01,sgst:0.01,cess:0.01}});
assert.equal(result.summary.mismatches,1,'tax-head differences beyond configured tolerance must be flagged');
result = api.reconcile(toleranceBooks,toleranceGST,'gstr2b',{taxHeadTolerance:{igst:3,cgst:3,sgst:3,cess:3}});
assert.equal(result.summary.mismatches,0,'tax-head differences within configured tolerance must be accepted');
assert.equal(JSON.stringify(result.summary.tax_head_tolerance),JSON.stringify({igst:3,cgst:3,sgst:3,cess:3}));
assert.throws(()=>api.reconcile(toleranceBooks,toleranceGST,'gstr2b',{taxHeadTolerance:{igst:10.01}}),/from 0 to 10/);
assert.throws(()=>api.reconcile(toleranceBooks,toleranceGST,'gstr2b',{taxHeadTolerance:{cgst:-1}}),/from 0 to 10/);
result = api.reconcile(toleranceBooks,toleranceGST,'gstr2b',{taxHeadTolerance:{igst:2,cgst:3,sgst:0,cess:0}});
assert.equal(result.summary.mismatches,1,'per-head tolerances must be applied independently to each tax component');
assert.equal(JSON.stringify(result.summary.tax_head_tolerance),JSON.stringify({igst:2,cgst:3,sgst:0,cess:0}));
const approximationBooks = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,INV/000123,2026-04-01,100,18,18,0,0,0\n27AAAAA0000A1Z5,INV,000456,2026-04-02,200,36,36,0,0,0\n27AAAAA0000A1Z5,INV,789000,2026-04-03,300,54,54,0,0,0');
const approximationGST = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,INV-000123,2026-04-01,100,18,18,0,0,0\n27AAAAA0000A1Z5,INV,456,2026-04-02,200,36,36,0,0,0\n27AAAAA0000A1Z5,INV,789,2026-04-03,300,54,54,0,0,0');
result = api.reconcile(approximationBooks,approximationGST,'gstr2b');
assert.equal(result.summary.matched,0,'document number approximation must remain disabled by default');
result = api.reconcile(approximationBooks,approximationGST,'gstr2b',{documentNumberApproximation:true});
assert.equal(result.summary.matched,3,'GSTN-style slash, hyphen, leading-zero and trailing-zero approximation should match when explicitly enabled');
assert.equal(result.summary.exact_matches,3,'approximation normalisation should not itself create a parameter mismatch');
assert.equal(result.summary.document_number_approximate_matches,3);
assert.equal(result.details.filter(item=>item.document_number_approximate_match).length,3,'approximation matches must be visible in detail output');
const ambiguousApproxBooks = api.parseCSV([
  'gstin,document_type,invoice_number,taxable_value,igst',
  '27AAAAA0000A1Z5,INV,INV/001,100,18',
  '27AAAAA0000A1Z5,INV,INV-001,100,18'
].join(String.fromCharCode(10)));
const ambiguousApproxGST = api.parseCSV([
  'gstin,document_type,invoice_number,taxable_value,igst',
  '27AAAAA0000A1Z5,INV,INV001,100,18'
].join(String.fromCharCode(10)));
result = api.reconcile(ambiguousApproxBooks,ambiguousApproxGST,'gstr2b',{documentNumberApproximation:true});
assert.equal(result.summary.matched,0,'multiple invoice candidates that collapse to one approximate key must never auto-pair');
assert.equal(result.summary.duplicates_in_books,2,'approximate-key collisions must be flagged for manual review');
const probableGSTINBooks = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,PROB-1,2026-04-01,100,18,18,0,0,0');
const probableGSTINGST = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n29BBBBB0000B1Z4,INV,PROB-1,2026-04-01,100,18,18,0,0,0');
result = api.reconcile(probableGSTINBooks,probableGSTINGST,'gstr2b');
assert.equal(result.summary.probable_matches,1,'unique GSTIN-only difference with all other parameters equal should be probable');
assert.equal(result.details.find(item=>item.status==='Probable match').reason,'GSTIN differs; other required comparison fields match');

const probableTypeBooks = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,PROB-2,2026-04-01,100,18,18,0,0,0');
const probableTypeGST = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,CRN,PROB-2,2026-04-01,100,18,18,0,0,0');
result = api.reconcile(probableTypeBooks,probableTypeGST,'gstr2b');
assert.equal(result.summary.probable_matches,1,'unique document-type-only difference with all other parameters equal should be probable');

const ambiguousProbableBooks = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n27AAAAA0000A1Z5,INV,AMB-1,2026-04-01,100,18,18,0,0,0\n29BBBBB0000B1Z4,INV,AMB-1,2026-04-01,100,18,18,0,0,0');
const ambiguousProbableGST = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,total_tax,igst,cgst,sgst,cess\n30CCCCC0000C1Z3,INV,AMB-1,2026-04-01,100,18,18,0,0,0');
result = api.reconcile(ambiguousProbableBooks,ambiguousProbableGST,'gstr2b');
assert.equal(result.summary.probable_matches,0,'ambiguous probable candidates must never be auto-paired');
assert.equal(result.summary.missing_from_gst,2);
assert.equal(result.summary.unmatched_gst,1);

const datedBooks = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,igst\n27AAAAA0000A1Z5,INV,DATE-1,01/04/2026,100,18');
const datedGST = api.parseCSV('gstin,document_type,invoice_number,document_date,taxable_value,igst\n27AAAAA0000A1Z5,INV,DATE-1,2026-04-02,100,18');
result = api.reconcile(datedBooks,datedGST,'gstr2b');
assert.equal(result.summary.matched,1,'same GSTIN, document type and number should pair for date comparison');
assert.equal(result.summary.document_date_mismatches,1,'different normalized document dates must be flagged');
assert.equal(result.summary.mismatches,1,'document date mismatch must not be treated as an exact match');
const dateDetail = result.details.find(item => item.status === 'Mismatch');
assert.equal(dateDetail.books_document_date,'2026-04-01');
assert.equal(dateDetail.gst_document_date,'2026-04-02');

const missingDateGST = api.parseCSV('gstin,document_type,invoice_number,taxable_value,igst\n27AAAAA0000A1Z5,INV,DATE-1,100,18');
result = api.reconcile(datedBooks,missingDateGST,'gstr2b');
assert.equal(result.summary.document_date_mismatches,1,'a date present on only one side must be disclosed');
assert.equal(result.summary.mismatches,1);
const typeBooks = api.parseCSV('gstin,document_type,invoice_number,taxable_value,igst\n27AAAAA0000A1Z5,INV,SAME-1,100,18');
const typeGST = api.parseCSV('gstin,document_type,invoice_number,taxable_value,igst\n27AAAAA0000A1Z5,CRN,SAME-1,100,18');
result = api.reconcile(typeBooks,typeGST,'gstr2b');
assert.equal(result.summary.matched,0,'invoice and credit note with same number must never be cross-matched');
assert.equal(result.summary.missing_from_gst,1);
assert.equal(result.summary.unmatched_gst,1);

const toolSource = fs.readFileSync('assets/ils-tools.js','utf8');
const toolsHtml = fs.readFileSync('tools.html','utf8');
assert.ok(toolSource.includes('await logRun(reportSlug,r,r)'), 'account history must receive aggregate summary only');
assert.ok(!toolSource.includes('logRun(reportSlug,r,details)'), 'invoice-level reconciliation rows must not be saved to history');
assert.ok(toolsHtml.indexOf('ils-gst-reconciliation.js') < toolsHtml.indexOf('ils-tools.js'), 'GST engine must load before the tool UI');

console.log('PASS: RFC4180 CSV parsing, supplier-aware matching, duplicate detection, component-wise tax checks, missing keys/GSTIN, aggregate-only history and safe validation.');
