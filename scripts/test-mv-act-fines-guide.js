'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');

const file = 'government/echallan/mv-act-fines/index.html';
const html = fs.readFileSync(file, 'utf8');

function mustContain(fragment, label = fragment) {
  assert.ok(html.includes(fragment), `Missing required MV Act guide content: ${label}`);
}

assert.match(html, /<title>Motor Vehicles Act Fine List 2026/);
assert.equal((html.match(/rel="canonical"/g) || []).length, 1, 'The guide must have exactly one canonical link.');
mustContain('https://instantlegalservices.in/government/echallan/mv-act-fines/');
mustContain('https://echallan.parivahan.nic.in/challan/challan-services');

for (const section of [
  'Section 14(2)', 'Section 15(1)', 'Section 56', 'Section 62A',
  'Section 66(1)', 'Section 84', 'Section 86', 'Sections 113–115',
  'Section 114', 'Section 192A', 'Section 194(1)', 'Section 194(1A)',
  'Section 194(2)', 'Section 200', 'Section 207'
]) mustContain(section);

mustContain('30 days after its expiry under Section 14(2)');
mustContain('penalty ₹500–₹2,000');
mustContain('₹20,000 and an <strong>additional penalty</strong> of ₹2,000 per tonne');
mustContain('₹40,000');
mustContain('CMVR Rule 93');
mustContain('Rule 167(13)');
mustContain('G.S.R. 48(E)');
mustContain('G.S.R. 349(E)');
mustContain('G.S.R. 414(E)');
mustContain('Paramjit Bhasin');
mustContain('U.P. State Road Transport Corporation');
mustContain('S. Rajaseekaran');
mustContain('order dated 13 May 2026');
mustContain('/services/traffic-challan/');

assert.ok(!html.includes('some conduct may also attract imprisonment'), 'Obsolete Section 179(2) summary must not return.');
assert.ok(!html.includes('₹20,000 plus the applicable additional/off-loading charges'), 'Overload and projecting-load penalties must be distinguished.');
console.log('PASS: MV Act guide canonical, key sections, 2026 amendments, CMVR Rules, Supreme Court authorities and ILS conversion route.');
