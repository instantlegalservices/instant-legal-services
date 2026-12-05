'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migrationPath = path.join(__dirname, '..', 'supabase', 'migrations',
  '20261201180000_require_approved_verified_professional_for_free_quota.sql');
const sql = fs.readFileSync(migrationPath, 'utf8').toLowerCase();

const checks = [
  ['binds identity to auth.uid()', /auth_user_id\s*=\s*uid/],
  ['requires approved registration status', /lower\(trim\(coalesce\(p\.status, ''\)\)\)\s*=\s*'approved'/],
  ['requires approved verification status', /lower\(trim\(coalesce\(p\.verification_status, ''\)\)\)\s*=\s*'approved'/],
  ['requires accepted undertaking', /undertaking_accepted\s+is\s+true/],
  ['supports only the approved professional categories', /'ca',\s*'cs',\s*'hr',\s*'gst_practitioner',\s*'assistant_associate'/],
  ['checks advocate registration independently', /from public\.advocate_registrations ar/],
  ['does not use email as identity fallback', !/p\.email\s*=|ar\.email\s*=/.test(sql)],
  ['does not trust JWT profession metadata', !/auth\.jwt\(\).*profession|app_metadata/.test(sql)],
  ['removes permissive rejected/cancelled-only eligibility', !/not in\s*\('rejected',\s*'cancelled'\)/.test(sql)],
  ['keeps RPC execution authenticated-only', /grant execute on function public\.ils_professional_member_context\(\) to authenticated/.test(sql)]
];

for (const [name, pattern] of checks) {
  if (pattern instanceof RegExp) assert.match(sql, pattern, name);
  else assert.equal(pattern, true, name);
}
console.log('GST strict professional quota SQL contract: ' + checks.length + '/' + checks.length + ' checks passed');
