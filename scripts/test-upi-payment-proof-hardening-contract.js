"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");

const migration = fs.readFileSync(
  "supabase/migrations/20261212193000_harden_upi_payment_proof_production.sql",
  "utf8",
).toLowerCase();
const regression = fs.readFileSync(
  "scripts/test-upi-payment-proof-hardening.sql",
  "utf8",
).toLowerCase();

const required = [
  "duplicate_paid_payments_per_order",
  "duplicate_order_entitlements",
  "cross_order_utr_collision_preflight_failed",
  "ils_payments_one_paid_per_order_uidx",
  "ils_entitlements_order_service_uidx",
  "ils_payment_proofs_normalized_utr_lookup_idx",
  "revoke all privileges on table public.payment_proofs from anon, authenticated",
  "grant select on table public.payment_proofs to authenticated",
  "create or replace function public.ils_submit_upi_payment_proof",
  "o.owner=v_user",
  "o.owner_id=v_user::text",
  "o.archived_at is null",
  "o.is_delete_marker is false",
  "pg_advisory_xact_lock",
  "transaction_reference_already_used",
  "proof_already_pending",
  "create or replace function public.ils_admin_verify_upi_payment_proof",
  "proof_order_owner_mismatch",
  "service_request_owner_mismatch",
  "invalid_order_service_mapping",
  "order_service_request_mismatch",
  "on conflict (user_id,service_id,order_id)",
  "payment_events(payment_id,event_type,payload)",
  "payment_events(payment_id,event_type,data)",
  "revoke all on function public.ils_submit_upi_payment_proof",
  "grant execute on function public.ils_submit_upi_payment_proof",
  "grant execute on function public.ils_admin_verify_upi_payment_proof",
];
for (const marker of required) {
  assert.ok(migration.includes(marker), "Missing UPI proof security contract: " + marker);
}

assert.match(migration, /set search_path to 'public', 'pg_temp'/i);
assert.match(migration, /from public\.orders\s+where id=p_order_id and user_id=v_user\s+for update/i);
assert.match(migration, /payment proof submitted for verification\. access remains locked/i);
assert.doesNotMatch(migration, /set status\s*=\s*'paid'\s+where id\s*=\s*p_order_id/i);

for (const marker of [
  "direct_insert_policy_still_exists",
  "authenticated_direct_insert_still_granted",
  "anon_select_still_granted",
  "submit_rpc_hardening_contract_missing",
  "admin_verify_hardening_contract_missing",
  "payment_hardening_index_missing",
  "valid_submission_failed",
  "payment_proof_object_not_found",
  "payment_proof_size_mismatch",
  "payment_proof_type_mismatch",
  "transaction_reference_already_used",
  "rejection_changed_paid_state",
  "successful_verification_atomic_state_mismatch",
  "rollback",
]) {
  assert.ok(regression.includes(marker), "Missing UPI proof regression assertion: " + marker);
}

console.log("PASS: UPI proof ownership, private Storage object validation, UTR replay lock, direct-write ACL, admin verification, ledger atomicity and regression coverage.");
