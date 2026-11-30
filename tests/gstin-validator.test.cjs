'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadBrowserModule(relativePath, globalName) {
  const source = fs.readFileSync(relativePath, 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox, { timeout: 2000, filename: relativePath });
  assert.ok(sandbox.window[globalName], globalName + ' was not exported');
  return sandbox.window[globalName];
}

const gstin = loadBrowserModule('assets/ils-gstin-validator.js', 'ILS_GSTIN_VALIDATOR');
const csv = loadBrowserModule('assets/ils-gst-reconciliation.js', 'ILS_GST_RECONCILIATION');

test('known UI example passes structural and checksum validation', () => {
  const result = gstin.validateGSTIN('27AAACR5055K1Z7');
  assert.equal(result.valid, true);
  assert.equal(result.stateCode, '27');
  assert.equal(result.identifierType, 'PAN');
  assert.equal(result.checks.checksum, true);
});

test('normalises lower-case and whitespace before validating', () => {
  const result = gstin.validateGSTIN(' 27aaacr5055k1z7 ');
  assert.equal(result.valid, true);
  assert.equal(result.gstin, '27AAACR5055K1Z7');
});

test('rejects invalid length, state code, embedded identifier and checksum', () => {
  assert.equal(gstin.validateGSTIN('27AAACR5055K1Z').checks.length, false);
  assert.equal(gstin.validateGSTIN('00AAACR5055K1Z7').checks.stateCode, false);
  assert.equal(gstin.validateGSTIN('27ABCDE12345Z7').checks.embeddedIdentifier, false);
  assert.equal(gstin.validateGSTIN('27AAACR5055K1Z8').checks.checksum, false);
});

// Synthetic shape/checksum fixture only; this does not prove category-specific TDS/TCS GSTIN eligibility.
test('records the current engine behaviour for a TAN-shaped synthetic fixture (not an official category vector)', () => {
  const result = gstin.validateGSTIN('27ABCD12345A1ZH');
  assert.equal(result.valid, true);
  assert.equal(result.identifierType, 'TAN');
});

test('CSV parser handles BOM, CRLF, quoted commas and escaped quotes', () => {
  const parsed = csv.parseCSV('\uFEFFGSTIN,Notes\r\n27AAACR5055K1Z7,"vendor, north"\r\n27ABCD12345A1ZH,"said ""verified"""');
  assert.deepEqual(Array.from(parsed.headers), ['gstin', 'notes']);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].notes, 'vendor, north');
  assert.equal(parsed.rows[1].notes, 'said "verified"');
});

test('CSV validation returns aggregate counts and duplicate flags', () => {
  const source = 'GSTIN,Name\n27AAACR5055K1Z7,Vendor A\n27AAACR5055K1Z7,Vendor B\n27AAACR5055K1Z8,Vendor C';
  const result = gstin.validateCSV(csv, source);
  assert.equal(result.summary.total, 3);
  assert.equal(result.summary.valid, 2);
  assert.equal(result.summary.invalid, 1);
  assert.equal(result.summary.duplicates, 1);
  assert.equal(result.rows[1].duplicate, true);
});

test('rejects missing GSTIN column and unfinished quoted fields', () => {
  assert.throws(() => gstin.validateCSV(csv, 'Name\nVendor A'), /GSTIN column/);
  assert.throws(() => csv.parseCSV('GSTIN,Name\n27AAACR5055K1Z7,"unfinished'), /unfinished quoted field/);
});

test('enforces bulk row ceiling', () => {
  const rows = Array.from({ length: gstin.MAX_ROWS + 1 }, () => '27AAACR5055K1Z7').join('\n');
  const source = 'GSTIN\n' + rows;
  assert.throws(() => gstin.validateCSV(csv, source), /limited to 20,000 data rows/);
});

test('strict CSV parsing rejects malformed quote placement and accepts whitespace after a closing quote', () => {
  assert.throws(() => csv.parseCSV('GSTIN,Name\n27AAACR5055K1Z7,Vendor "A"'), /quote inside an unquoted field at line 2/);
  assert.throws(() => csv.parseCSV('GSTIN,Name\n27AAACR5055K1Z7,"Vendor"A'), /unexpected characters after a closing quote at line 2/);
  const parsed = csv.parseCSV('GSTIN,Name\n27AAACR5055K1Z7,"Vendor A"   ');
  assert.equal(parsed.rows[0].name, 'Vendor A');
});

test('GSTIN CSV row numbers preserve physical lines after blank and multiline quoted records', () => {
  const source = 'GSTIN,Notes\n27AAACR5055K1Z7,"first line\nsecond line"\n\n27AAACR5055K1Z7,second';
  const parsed = csv.parseCSV(source);
  assert.deepEqual(Array.from(parsed.rowNumbers), [2, 5]);
  const result = gstin.validateCSV(csv, source);
  assert.deepEqual(Array.from(result.rows, row => row.rowNumber), [2, 5]);
});

test('parser rejects duplicate headings and retains physical line numbers for CRLF', () => {
  assert.throws(() => csv.parseCSV('GSTIN,GSTIN\nA,B'), /duplicate column headings/);
  assert.throws(() => csv.parseCSV('GSTIN,Name\n27AAACR5055K1Z7'), /contains 1 columns; expected 2/);
  assert.throws(() => csv.parseCSV('GSTIN,Name\n27AAACR5055K1Z7,Vendor,Extra'), /contains 3 columns; expected 2/);
  const parsed = csv.parseCSV('GSTIN,Name\r\n27AAACR5055K1Z7,A\r\n\r\n27AAACR5055K1Z7,B');
  assert.deepEqual(Array.from(parsed.rowNumbers), [2, 4]);
});

test('GST reconciliation amount errors report the original physical CSV line', () => {
  const books = csv.parseCSV('invoice_number,taxable_value\nA-1,100\n\nA-2,not-a-number');
  const gstData = csv.parseCSV('invoice_number,taxable_value\nA-1,100\n\nA-2,100');
  assert.throws(() => csv.reconcile(books, gstData, 'gstr2b'), /Invalid taxable value at CSV data row 4/);
});
