'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(path.join(__dirname,
  'workload-credential-replay-revocation-reference.sql'), 'utf8').toLowerCase();
const smoke = fs.readFileSync(path.join(__dirname,
  'workload-credential-replay-revocation-smoke.sql'), 'utf8');

test('JTI ledger is unique per issuer and stores only credential digest metadata', () => {
  assert.match(sql, /primary key\s*\(issuer_id, jti\)/);
  assert.match(sql, /credential_sha256 bytea not null check \(octet_length\(credential_sha256\) = 32\)/);
  assert.doesNotMatch(sql, /bearer_token|raw_credential|signature_bytes/);
});

test('credential consumption locks the current key row before validating and consuming JTI', () => {
  const lock = sql.indexOf('for update');
  const status = sql.indexOf("v_key.status <> 'active'");
  const insert = sql.indexOf('insert into ils_aes_identity.workload_credential_jti');
  assert.ok(lock >= 0 && status > lock && insert > status);
  assert.match(sql, /on conflict \(issuer_id, jti\) do nothing/);
  assert.match(sql, /'deny_replay'/);
  assert.match(sql, /'deny_jti_collision'/);
});

test('key revocation uses the same row lock and increments generation monotonically', () => {
  const fn = sql.slice(sql.indexOf('create function ils_aes_identity.revoke_workload_key'));
  assert.match(fn, /for update/);
  assert.match(fn, /key_generation = key_generation \+ 1/);
  assert.match(fn, /status = 'revoked'/);
  assert.match(fn, /'stale_or_already_revoked'/);
});

test('terminal key lifecycle cannot reactivate and consumed JTI ledger is append-only', () => {
  assert.match(sql, /create trigger workload_keys_lifecycle_guard/);
  assert.match(sql, /workload_key_terminal_state_immutable/);
  assert.match(sql, /create trigger workload_credential_jti_no_update_delete/);
  assert.match(sql, /create trigger workload_credential_jti_no_truncate/);
  assert.match(sql, /workload_jti_ledger_append_only/);
  for (const expected of [
    'TERMINAL_KEY_REACTIVATION_WAS_NOT_BLOCKED',
    'JTI_UPDATE_WAS_NOT_BLOCKED',
    'JTI_DELETE_WAS_NOT_BLOCKED',
    'JTI_TRUNCATE_WAS_NOT_BLOCKED'
  ]) assert.ok(smoke.includes(expected), 'missing append-only assertion: ' + expected);
});

test('schema and functions remain default-deny with no public grants', () => {
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on schema ils_aes_identity from public/);
  assert.match(sql, /revoke all on all tables in schema ils_aes_identity from public/);
  assert.match(sql, /revoke all on all functions in schema ils_aes_identity from public/);
  assert.doesNotMatch(sql, /grant\s+execute\s+on/);
  assert.doesNotMatch(sql, /security\s+definer/);
});

test('disposable SQL smoke covers consume, replay, JTI collision and revocation', () => {
  for (const expected of [
    'CONSUMED', 'DENY_REPLAY', 'DENY_JTI_COLLISION',
    'REVOKED', 'DENY_KEY_STALE_OR_INACTIVE', 'STALE_OR_ALREADY_REVOKED'
  ]) assert.ok(smoke.includes(expected), 'missing smoke assertion: ' + expected);
});

test('credential freshness clock is sampled after the key-row serialization lock', () => {
  const consume = sql.slice(sql.indexOf('create function ils_aes_identity.consume_workload_credential_jti'));
  const lock = consume.indexOf('for update');
  const clock = consume.indexOf('v_now := clock_timestamp()');
  const status = consume.indexOf("v_key.status <> 'active'");
  assert.ok(lock >= 0 && clock > lock && status > clock,
    'freshness time must be sampled after lock acquisition and before status/expiry checks');
});
