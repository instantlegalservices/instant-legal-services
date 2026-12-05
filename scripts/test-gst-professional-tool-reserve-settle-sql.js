'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migrations = path.join(__dirname, '..', 'supabase', 'migrations');
const sql = fs.readFileSync(path.join(migrations,
  '20261201190000_gst_professional_tool_usage_reserve_settle.sql'), 'utf8').toLowerCase();
const hardening = fs.readFileSync(path.join(migrations,
  '20261205080000_harden_gst_professional_quota_rpc_search_path.sql'), 'utf8').toLowerCase();
const checks = [
  ['reservation ledger is private with RLS', /alter table public\.ils_professional_tool_reservations enable row level security/.test(sql)],
  ['per-user idempotency key is unique', /unique\s*\(user_id,\s*idempotency_key\)/.test(sql)],
  ['reservation has a finite expiry', /interval '20 minutes'/.test(sql)],
  ['reserve requires authenticated identity', /if uid is null then\s*raise exception 'auth_required'/.test(sql)],
  ['reserve validates SHA-256-shaped request fingerprint', sql.includes("coalesce(p_request_fingerprint, '') !~ '^[a-f0-9]{64}$'")],
  ['reserve serializes quota with row lock', /where user_id = uid\s+for update/.test(sql)],
  ['active reservations count against quota', /usage_row\.free_used \+ active_count >= usage_row\.free_limit/.test(sql)],
  ['idempotency key cannot change request', /idempotency_key_reused_with_different_request/.test(sql)],
  ['replayed reservation cannot execute again', /replayed', true, 'can_execute', false/.test(sql)],
  ['fresh reservation may execute once', /replayed', false, 'can_execute', true/.test(sql)],
  ['settlement is owner-bound', /reservation_user <> uid/.test(sql)],
  ['settlement rejects null outcomes', /p_outcome is null/.test(sql)],
  ['settlement consumes only on success', /if p_outcome = 'succeeded' then/.test(sql)],
  ['failed settlement does not increment quota', /if p_outcome = 'succeeded' then[\s\S]*?free_used = free_used \+ 1/.test(sql)],
  ['successful event is uniquely tied to reservation', /unique index if not exists ils_professional_tool_usage_events_reservation_uidx/.test(sql)],
  ['settlement retries are replay-safe', /reservation_row\.status = p_outcome/.test(sql)],
  ['expiry consumes no use', /status = 'expired'[\s\S]*?used', usage_row\.free_used/.test(sql)],
  ['reserve RPC execute grant is authenticated-only', /grant execute on function public\.ils_reserve_professional_tool_use\(text, uuid, text\) to authenticated/.test(sql)],
  ['all three SECURITY DEFINER RPCs receive empty search_path', (hardening.match(/set search_path = ''/g) || []).length === 3],
  ['hardening migration revokes PUBLIC and anon execution', (hardening.match(/revoke all on function public\./g) || []).length === 3],
  ['hardening migration preserves authenticated and service_role execution', (hardening.match(/to authenticated, service_role/g) || []).length === 3],
  ['hardening migration does not replace function bodies', !/create or replace function/.test(hardening)]
];
for (const [name, passed] of checks) assert.equal(passed, true, name);
console.log('GST reserve/settle SQL contract: ' + checks.length + '/' + checks.length + ' checks passed');
