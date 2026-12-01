'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const file = path.join(__dirname, '..', 'supabase', 'migrations',
  '20261201190000_gst_professional_tool_usage_reserve_settle.sql');
const sql = fs.readFileSync(file, 'utf8').toLowerCase();
const checks = [
  ['reservation ledger is private with RLS', /alter table public\.ils_professional_tool_reservations enable row level security/],
  ['per-user idempotency key is unique', /unique\s*\(user_id,\s*idempotency_key\)/],
  ['reservation has a finite expiry', /interval '20 minutes'/],
  ['reserve requires authenticated identity', /if uid is null then\s*raise exception 'auth_required'/],
  ['reserve validates canonical lowercase SHA-256 request fingerprint', sql.includes("coalesce(p_request_fingerprint, '') !~ '^[a-f0-9]{64}$'")],
  ['reserve serializes quota with row lock', /where user_id = uid\s+for update/],
  ['active reservations count against quota', /usage_row\.free_used \+ active_count >= usage_row\.free_limit/],
  ['idempotency key cannot change request', /idempotency_key_reused_with_different_request/],
  ['replayed reservation cannot execute again', /replayed', true, 'can_execute', false/],
  ['fresh reservation may execute once', /replayed', false, 'can_execute', true/],
  ['settlement is owner-bound', /reservation_user <> uid/],
  ['settlement rejects null outcomes', /p_outcome is null/],
  ['settlement consumes only on success', /if p_outcome = 'succeeded' then/],
  ['failed settlement does not increment quota', /if p_outcome = 'succeeded' then[\s\S]*?free_used = free_used \+ 1/],
  ['successful event is uniquely tied to reservation', /unique index if not exists ils_professional_tool_usage_events_reservation_uidx/],
  ['settlement retries are replay-safe', /reservation_row\.status = p_outcome/],
  ['expiry consumes no use', /status = 'expired'[\s\S]*?used', usage_row\.free_used/],
  ['RPCs are authenticated-only', /grant execute on function public\.ils_reserve_professional_tool_use\(text, uuid, text\) to authenticated/]
];
for (const [name, pattern] of checks) {
  if (pattern instanceof RegExp) assert.match(sql, pattern, name);
  else assert.equal(pattern, true, name);
}
console.log('GST reserve/settle SQL contract: ' + checks.length + '/' + checks.length + ' checks passed');
