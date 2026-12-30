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
const minimalReconciliation = fs.readFileSync(
  "supabase/migrations/20261231120000_set_public_directory_views_security_invoker.sql",
  "utf8"
).toLowerCase();
const admin = fs.readFileSync("admin.html", "utf8");
const extension = fs.readFileSync("supabase/migrations/20261219190000_extend_public_professional_profiles_and_photo_access.sql", "utf8").toLowerCase();
const aclMigration = fs.readFileSync("supabase/migrations/20261219200000_restore_public_directory_column_grants.sql", "utf8").toLowerCase();
const registration = fs.readFileSync("advocate-register.html", "utf8");
const districtAsset = fs.readFileSync("assets/india-state-districts.js", "utf8");
const professionalFunction = fs.readFileSync("supabase/functions/register-professional/index.ts", "utf8");
const directoryCore = fs.readFileSync("assets/ils-core.js", "utf8");
const directoryPage = fs.readFileSync("advocates.html", "utf8");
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
for (const view of ["approved_advocates_public", "public_advocate_directory", "ils_public_advocate_directory"]) {
  assert.ok(
    reconciliation.includes("create or replace view public." + view + "\nwith (security_invoker = true)"),
    "Production reconciliation must set SECURITY INVOKER on " + view
  );
}

for (const token of ["ils_admin_list_advocate_registrations", "ils_admin_list_professional_join_requests", "ils_public_advocate_directory", "revoke select on table public.%i from authenticated"]) {
  assert.ok(reconciliation.includes(token), "reconciliation migration missing security contract: " + token);
}
assert.doesNotMatch(reconciliation, /drop\s+table|delete\s+from/);

for (const view of ["approved_advocates_public", "public_advocate_directory"]) {
  assert.ok(minimalReconciliation.includes("alter view public." + view), "minimal Production migration must alter " + view);
}
assert.ok(minimalReconciliation.includes("security_invoker = true"));
assert.doesNotMatch(minimalReconciliation, /create\s+or\s+replace\s+view|drop\s+view|grant\s|revoke\s/);
assert.ok(minimalReconciliation.includes("ils_public_advocate_directory"), "migration must verify the already-secure unified directory");

for (const token of [
  "professional_type in ('ca','cs','hr','gst_practitioner')",
  "ils_guard_professional_public_profile",
  "trg_ils_guard_professional_public_profile",
  "photo_storage_path",
  "ils_is_public_profile_photo",
  "ils_public_approved_profile_photo_read",
  "create or replace view public.ils_public_advocate_directory",
  "security_invoker = true"
]) {
  assert.ok(extension.includes(token), "missing professional visibility/photo contract: " + token);
}
const districtJson = JSON.parse(districtAsset.match(/window\.ILS_STATE_DISTRICTS = (.*);/s)[1]);
assert.equal(Object.keys(districtJson).length, 36, "district asset must cover all 36 States/UTs");
assert.ok(Object.values(districtJson).reduce((n, items) => n + items.length, 0) >= 700, "district asset must contain broad district coverage");
const stateBlock = registration.match(/const stateNames = \[([\s\S]*?)\];/)[1];
for (const match of stateBlock.matchAll(/"([^"]+)"/g)) {
  assert.ok(districtJson[match[1]], "missing district mapping for state/UT " + match[1]);
}
assert.ok(registration.includes("assets/india-state-districts.js"));
assert.ok(registration.includes("Please add your profile photo before submitting"));
assert.ok(professionalFunction.includes('photoRequired = ["ca","cs","hr","gst_practitioner"].includes(professionalType)'));
assert.ok(professionalFunction.includes("MAX_REGISTRATION_BODY_BYTES"));
assert.ok(professionalFunction.includes("validImageSignature"), "professional photo must be signature-validated like Advocate photo");
assert.ok(professionalFunction.includes('.from("advocate-photo-pending")'));
assert.ok(directoryCore.includes('client.rpc(\n      "ils_public_profile_photo_paths"'));
assert.ok(directoryCore.includes('"advocate-photo"'));
assert.ok(directoryCore.includes('"advocate-photo-pending"'));
assert.ok(directoryPage.includes("assets/india-state-districts.js"));
assert.ok(directoryPage.includes("Object.keys(window.ILS_STATE_DISTRICTS"));
assert.ok(directoryPage.includes("Verified HR Professional"));
assert.ok(directoryPage.includes("Verified GST Practitioner"));


for (const token of [
  "revoke all privileges on table",
  "revoke select on table",
  "grant select (",
  "mobile",
  "photo_storage_path",
  "ils_admin_list_professional_join_requests"
]) {
  assert.ok(aclMigration.includes(token), "missing public directory ACL hardening contract: " + token);
}

console.log("PASS: public directory ACL, privacy, HR/GST visibility, approved-only photo access, all-state district mapping, and professional photo requirements.");
