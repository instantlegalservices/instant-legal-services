import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const prep = readFileSync("supabase/functions/ils-test-synthetic-provision-prep-v2/index.ts", "utf8");
const provision = readFileSync("supabase/functions/ils-test-synthetic-auth-provision-v7/index.ts", "utf8");
const ui = readFileSync("ils-test-synthetic-provision.html", "utf8");

const mustContain = (source, patterns, label) => {
  for (const pattern of patterns) assert.ok(pattern.test(source), `${label}: missing required contract ${pattern}`);
};

mustContain(prep, [
  /PREPARE_SYNTHETIC_PROVISION/,
  /ils_test_active_operator_gate_v1/,
  /ils_prepare_synthetic_user_provision_request/,
  /ils_bind_synthetic_provision_approval/,
  /p_ttl_minutes:TTL/,
  /approval_nonce/,
  /request_snapshot_hash/,
  /identity_created:false/,
  /production_accessed:false/,
], "preparation endpoint");

mustContain(provision, [
  /admin\.auth\.getUser\(token\)/,
  /ils_test_active_operator_gate_v1/,
  /authorization_class/,
  /approval_status/,
  /expires_at/,
  /APPROVAL_EXPIRED/,
  /ils_claim_synthetic_provision_v2/,
  /ils_resolve_synthetic_auth_identity_readonly_v1/,
  /admin\.auth\.admin\.createUser/,
  /ils_commit_synthetic_provision_v1/,
  /ils_reconcile_synthetic_provision_claim_v2/,
  /ils_finalize_synthetic_reconciliation_v1/,
  /RECONCILIATION_NOT_CONFIRMED/,
  /RECONCILIATION_FINALIZATION_NOT_CONFIRMED/,
  /password_returned:false/,
  /jwt_issued:false/,
], "provision endpoint");

assert.ok(!/@test\.invalid/i.test(provision), "canonical v7 endpoint must not use the retired test.invalid email contract");
assert.ok(/@gmail/.test(provision), "canonical v7 endpoint must enforce the current synthetic email contract");
assert.ok(ui.includes("/functions/v1/ils-test-synthetic-provision-prep-v2"), "UI must call canonical preparation endpoint");
assert.ok(ui.includes("/functions/v1/ils-test-synthetic-auth-provision-v7"), "UI must call canonical v7 provisioning endpoint");
assert.ok(!/ils-test-synthetic-auth-provision-v5|ils-test-synthetic-auth-provision-v6/.test(ui), "UI must not call legacy v5/v6 endpoints");

for (const [label, source] of [["prep", prep], ["provision", provision]]) {
  assert.ok(!/sb_secret_[A-Za-z0-9_-]{12,}/.test(source), `${label}: publishable/secret key literal must not be embedded`);
  assert.ok(!/eyJ[A-Za-z0-9_-]{20,}/.test(source), `${label}: JWT literal must not be embedded`);
}

console.log("PASS: canonical TEST synthetic provisioning Edge Function source contracts verified.");
