"use strict";
const fs = require("node:fs");
const migrationPath = "supabase/test-only/20261205183000_record_verified_upi_payment_ledger.sql";
const testPath = "supabase/test-only/tests/upi-payment-ledger-regression.test.sql";
const transactionTestPath = "supabase/test-only/tests/upi-payment-ledger-transaction.test.sql";
const uniquenessMigrationPath = "supabase/test-only/20261206133000_guard_one_paid_upi_payment_per_order.sql";
const migration = fs.readFileSync(migrationPath, "utf8").toLowerCase();
const staticTest = fs.readFileSync(testPath, "utf8").toLowerCase();
const transactionTest = fs.readFileSync(transactionTestPath, "utf8").toLowerCase();
const uniquenessMigration = fs.readFileSync(uniquenessMigrationPath, "utf8").toLowerCase();
const requiredMigration = [
  "test-only",
  "security definer",
  "set search_path to 'public', 'pg_temp'",
  "auth.uid()",
  "public.ils_is_admin()",
  "where id=p_proof_id",
  "for update",
  "v_order.user_id is distinct from v_proof.user_id",
  "abs(v_order.total-v_proof.amount)>0.01",
  "v_order.currency is distinct from v_proof.currency",
  "insert into public.payments",
  "'upi_manual'",
  "'paid'",
  "insert into public.payment_events(payment_id,event_type,data)",
  "'upi_payment_verified'",
  "insert into public.entitlements",
  "v_proof.status<>'pending'",
  "update public.orders set status='paid'",
  "update public.service_requests set status='paid'"
];
for (const marker of requiredMigration) {
  if (!migration.includes(marker)) throw new Error("UPI ledger migration is missing required guard/action: " + marker);
}
for (const marker of [
  "insert into public.payments",
  "insert into public.payment_events",
  "upi_payment_verified",
  "public.ils_is_admin()",
  "v_proof.status<>''pending''"
]) {
  if (!staticTest.includes(marker)) throw new Error("Static SQL regression test is missing marker: " + marker);
}
for (const marker of [
  "begin;",
  "rollback;",
  "ils_admin_verify_upi_payment_proof",
  "v_replay_blocked",
  "rejected_proof_created_ledger_event_or_entitlement",
  "v_payment_count",
  "event_count",
  "entitlement_count"
]) {
  if (!transactionTest.includes(marker)) throw new Error("Rollback-only transaction test is missing marker: " + marker);
}
if (transactionTest.indexOf("rollback;") < transactionTest.indexOf("do $$")) {
  throw new Error("Rollback must occur after the synthetic verification transaction.");
}
if (migration.includes("payment_events(payment_id,event_type,payload)")) {
  throw new Error("TEST-only migration must target TEST payment_events.data, not Production payload.");
}
console.log("UPI_PAYMENT_LEDGER_STATIC_CONTRACT_PASS");
console.log("TEST_ONLY_SCHEMA=data; production payload migration remains separate.");
console.log("ROLLBACK_ONLY_INTEGRATION_FIXTURE_PRESENT");
for (const marker of [
  "do $preflight$",
  "duplicate_paid_payments_per_order",
  "create unique index if not exists payments_one_paid_per_order_idx",
  "where status = 'paid' and order_id is not null"
]) {
  if (!uniquenessMigration.includes(marker)) {
    throw new Error("TEST paid-payment uniqueness migration is missing guard: " + marker);
  }
}
if (uniquenessMigration.includes("delete from public.payments") ||
    uniquenessMigration.includes("update public.payments")) {
  throw new Error("TEST uniqueness migration must not rewrite or delete payment history.");
}
console.log("TEST_PAID_PAYMENT_UNIQUENESS_MIGRATION_CONTRACT_PASS");
