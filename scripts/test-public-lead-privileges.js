"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");

const path = "supabase/migrations/20261117181527_restrict_anon_client_requirement_insert_columns.sql";
const sql = fs.readFileSync(path, "utf8");
const checkoutPath = "supabase/migrations/20261215100000_link_public_enquiry_to_checkout_intent.sql";
const checkoutSql = fs.readFileSync(checkoutPath, "utf8");
const core = fs.readFileSync("assets/ils-core.js", "utf8");
const submitStart = core.indexOf("async function submitRequirement(payload)");
const submitEnd = core.indexOf("/* =========================================================", submitStart + 1);
assert.ok(submitStart >= 0 && submitEnd > submitStart, "canonical submitRequirement implementation must exist");
const submitBody = core.slice(submitStart, submitEnd);
assert.match(submitBody, /checkout_intent_id/);
assert.match(submitBody, /slice\(0, 3000\)/, "public lead brief must satisfy the 3000-character CRM insert guard");
assert.match(submitBody, /error\.code === "23505"/);
assert.ok(submitBody.includes("client_requirements_checkout_intent_id_uidx"), "duplicate checkout intent must be idempotent only for its own unique index");
for (const protectedField of ["status:", "payment_status:", "priority:"]) {
  assert.ok(!submitBody.includes(protectedField), "public submitRequirement must not set protected CRM field: " + protectedField);
}
const normalized = sql.replace(/--[^\n]*/g, " ").replace(/\s+/g, " ").toLowerCase();

assert.match(normalized, /revoke all privileges on table public\.client_requirements from anon/);
assert.match(normalized, /grant insert \( client_name, legal_matter, brief_requirement, "souce", state, district_city, mobile \) on table public\.client_requirements to anon/);
assert.match(normalized, /revoke all privileges on sequence public\.client_requirements_id_seq from anon/);
assert.doesNotMatch(normalized, /grant insert on table public\.client_requirements to anon/);

for (const protectedColumn of [
  "status", "payment_status", "priority", "assigned_advocate",
  "assigned_advocate_id", "release_advocate_contact", "contact_released_at",
  "internal_notes", "client_access_token", "client_access_created_at",
  "client_access_expires_at"
]) {
  const grantClause = normalized.match(/grant insert \(([^)]*)\) on table public\.client_requirements to anon/);
  assert.ok(grantClause, "column-scoped anonymous INSERT grant must exist");
  assert.ok(!grantClause[1].split(",").map(x => x.trim()).includes(protectedColumn),
    "protected CRM field must not be writable by anon: " + protectedColumn);
}


const checkoutNormalized = checkoutSql.replace(/--[^\n]*/g, " ").replace(/\s+/g, " ").toLowerCase();
assert.match(checkoutNormalized, /add column if not exists checkout_intent_id uuid/);
assert.match(checkoutNormalized, /create unique index if not exists client_requirements_checkout_intent_id_uidx/);
const checkoutGrant = checkoutNormalized.match(/grant insert \(([^)]*)\) on table public\.client_requirements to anon/);
assert.ok(checkoutGrant, "anonymous checkout intent grant must be column-scoped");
assert.deepEqual(checkoutGrant[1].split(",").map(x => x.trim()), ["checkout_intent_id"]);
assert.match(checkoutNormalized, /ils_crm_checkout_intent_mismatch/);
assert.match(checkoutNormalized, /v_existing_name is distinct from v_name/);
assert.match(checkoutNormalized, /v_existing_mobile is distinct from v_mobile/);

console.log("PASS: anonymous lead INSERT is column-scoped; checkout intent is the only added field, duplicates are idempotent, and CRM/payment/assignment/private-access fields remain protected.");
