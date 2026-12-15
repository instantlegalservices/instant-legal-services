"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");

const sql = fs.readFileSync(
  "supabase/migrations/20261210180000_secure_public_professional_directory_invoker.sql",
  "utf8"
).toLowerCase();
const reconciliation = fs.readFileSync(
  "supabase/migrations/20261215110000_reconcile_public_professional_directory_security.sql",
  "utf8"
).toLowerCase();
const admin = fs.readFileSync("admin.html", "utf8");
const compatibility = fs.readFileSync(
  "supabase/migrations/20261210181500_restore_advocate_admin_crm_columns.sql",
  "utf8"
).toLowerCase();
for (const column of ["admin_notes", "profile_photo_path", "photo_storage_path", "enrollment_year"]) {
  assert.ok(compatibility.includes("add column if not exists " + column), "missing additive advocate CRM column: " + column);
}

for (const token of [
  "security_invoker = true",
  "ils_public_directory_select_approved",
  "ils_admin_advocate_registrations_all",
  "ils_admin_professional_join_requests_all",
  "public.ils_is_admin()",
  "to anon, authenticated",
  "professional_type in ('ca', 'cs')",
  "grant select on table",
  "revoke select on table public.%i from authenticated",
  "revoke select (%i) on table public.%i from authenticated",
  "ils_admin_list_advocate_registrations",
  "ils_admin_list_professional_join_requests",
  "security definer",
  "revoke all privileges on table public.%i from anon, public",
  "has_table_privilege('anon', 'public.advocate_registrations', 'select')",
  "has_table_privilege('anon', 'public.professional_join_requests', 'select')",
  "has_table_privilege('authenticated', 'public.advocate_registrations', 'select')",
  "has_column_privilege('authenticated', 'public.professional_join_requests', 'mobile', 'select')",
  "aadhaar_hash",
  "aadhaar_last4",
  "certificate_of_practice",
  "firm_or_organization",
  "extra_skills",
  "profile_photo_path",
  "photo_storage_path",
  "enrollment_year",
  "undertaking_accepted",
  "undertaking_signed_name",
  "undertaking_signed_at",
  "admin_notes",
  "create or replace view public.ils_public_advocate_directory",
  "union all"
]) {
  assert.ok(sql.includes(token), "missing security contract: " + token);
}

assert.doesNotMatch(sql, /grant\s+(insert|update|delete|truncate)\s+on\s+table\s+public\.(approved_advocates_public|public_advocate_directory|ils_public_advocate_directory)/);
assert.ok(sql.includes("create or replace function public.ils_admin_list_advocate_registrations()"));
assert.ok(sql.includes("create or replace function public.ils_admin_list_professional_join_requests("));
assert.ok(sql.includes("security definer"));
assert.ok(admin.includes('sb.rpc("ils_admin_list_advocate_registrations")'));
assert.ok(admin.includes('sb.rpc("ils_admin_list_professional_join_requests"'));
assert.ok(!admin.includes('.from("advocate_registrations")\n    .select("*")'));
assert.ok(!admin.includes('.from("professional_join_requests").select("*")'));
assert.doesNotMatch(sql, /disable\s+row\s+level\s+security|drop\s+table|delete\s+from/);
assert.ok(sql.includes("public_profile"));
assert.ok(sql.includes("verification_status"));
assert.ok(reconciliation.includes("security_invoker = true"), "Production reconciliation must replay the invoker-view hardening");
for (const token of ["ils_admin_list_advocate_registrations", "ils_admin_list_professional_join_requests", "ils_public_advocate_directory", "revoke select on table public.%i from authenticated"]) {
  assert.ok(reconciliation.includes(token), "reconciliation migration missing security contract: " + token);
}
assert.doesNotMatch(reconciliation, /drop\s+table|delete\s+from/);
console.log("PASS: public professional directory migration preserves the view API while enforcing invoker mode, opt-in approval RLS, column-scoped source grants, and read-only public views.");
