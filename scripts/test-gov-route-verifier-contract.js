const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const fn = fs.readFileSync(path.join(root, "supabase/functions/ils-government-route-verifier/index.ts"), "utf8");
const admin = fs.readFileSync(path.join(root, "admin.html"), "utf8");
const { evaluateGeography, hasAuthorityEvidence, hostMatchesDomain } = require("../supabase/functions/ils-government-route-verifier/jurisdiction.cjs");
function must(condition, message) { if (!condition) throw new Error(message); }
for (const token of [
  'from("gov_service_routes")',
  'from("gov_verifiers")',
  'verifier?.status !== "ACTIVE"',
  'record_government_route_verification',
  'p_result: result',
  'official_source_identity_match',
  'const pass = httpOk && domainOk && httpsOk && serviceIdentity && sourceOk && geographyMatch && authorityMatch',
  'evaluateGeography(route.route_level, stateName, districtName, tehsilName, content + " " + sourceContent, authorityName)',
  'hostMatchesDomain(new URL(page.finalUrl).hostname, route.official_domain)',
  'const authorityRequired = route.route_level === "AUTHORITY" || Boolean(authorityName)',
  'const authorityMatch = authorityRequired ? hasAuthorityEvidence(authorityName, content, sourceContent) : true',
  'cross_host_redirect_blocked',
  'AbortSignal.timeout(9000)',
  'readBounded(response)',
  'activated: 0',
  'new Set([',
]) must(fn.includes(token), "Government route verifier contract missing: " + token);

must(evaluateGeography("NATIONAL", "", "", "", "central government portal").match === true, "National route must not require state/district evidence");
must(evaluateGeography("NATIONAL", "", "", "", "central government portal").applicable === false, "National geography must be recorded as not applicable");
must(evaluateGeography("STATE", "Uttar Pradesh", "", "", "Uttar Pradesh eDistrict").match === true, "State route should require and accept state evidence");
must(evaluateGeography("STATE", "", "", "", "eDistrict").match === false, "State route must fail closed when state metadata is missing");
must(evaluateGeography("DISTRICT", "Uttar Pradesh", "Bareilly", "", "Uttar Pradesh Bareilly").match === true, "District route should require both state and district evidence");
must(evaluateGeography("DISTRICT", "Uttar Pradesh", "", "", "Uttar Pradesh").match === false, "District route must fail closed when district metadata is missing");
must(evaluateGeography("TEHSIL", "Uttar Pradesh", "Bareilly", "Aonla", "Uttar Pradesh Bareilly Aonla").match === true, "Tehsil route should require state, district and tehsil evidence");
must(evaluateGeography("TEHSIL", "Uttar Pradesh", "Bareilly", "", "Uttar Pradesh Bareilly").match === false, "Tehsil route must fail closed when tehsil metadata is missing");
must(evaluateGeography("AUTHORITY", "", "", "", "Ministry of Road Transport portal", "Ministry of Road Transport").match === true, "Authority route should require authority metadata and evidence");
must(evaluateGeography("AUTHORITY", "", "", "", "Government portal", "Ministry of Road Transport").match === false, "Authority route must fail closed without authority evidence");
must(evaluateGeography("AUTHORITY", "Uttar Pradesh", "", "", "Ministry of Road Transport portal", "Ministry of Road Transport").match === false, "Authority route with state metadata must also require state evidence");
must(evaluateGeography("UNKNOWN", "", "", "", "anything").match === false, "Unknown route levels must fail closed");
must(hostMatchesDomain("www.gst.gov.in", "gst.gov.in"), "Official www subdomains must match their registered root domain");
must(hostMatchesDomain("gst.gov.in", "gst.gov.in"), "Official root domains must match themselves");
must(!hostMatchesDomain("evil-gst.gov.in", "gst.gov.in"), "Lookalike suffix domains must not match");
must(!hostMatchesDomain("gst.gov.in.attacker.example", "gst.gov.in"), "Nested attacker domains must not match");
must(hasAuthorityEvidence("Ministry of Road Transport", "portal home", "Ministry of Road Transport and Highways"), "Authority evidence may be established by the official source page");
must(hasAuthorityEvidence("GST Council", "GST portal", "GST Council guidance"), "Authority evidence should match case-insensitively across evidence pages");
must(hasAuthorityEvidence("", "any source") === false, "Missing authority metadata must fail closed");

must(!fn.includes("ils_government_route_catalog"), "Obsolete government route catalog must not be referenced");
must(!fn.includes(".from(\"gov_route_verification_snapshots\").insert"), "Snapshot writes must go through the authenticated RPC");
must(admin.includes('action:"dashboard"'), "Admin route view must use the admin-only dashboard endpoint");
must(admin.includes('action:"dashboard"'), "Admin route view must use the admin-only dashboard endpoint");
must(!admin.includes('from("gov_route_verification_snapshots")'), "Admin browser client must not directly query private verification snapshots");
must(!admin.includes('from("gov_service_routes")'), "Admin browser client must not directly query government route registry");
must(!admin.includes('from("ils_government_route_catalog")'), "Admin must not query obsolete route catalog");

const assignmentEndpoint = fs.readFileSync(path.join(root, "supabase/functions/ils-admin-gov-verifier-assignments/index.ts"), "utf8");
const assignmentMigration = fs.readFileSync(path.join(root, "supabase/migrations/20261209150000_add_gov_verifier_assignment_audit.sql"), "utf8");
for (const token of [
  'from("ils_admin_users")',
  'db.auth.getUser(token)',
  'body.action==="search_users"',
  'body.action==="set_status"',
  'body.action==="dashboard"',
  'from("gov_service_routes")',
  'from("gov_route_verification_snapshots")',
  'SNAPSHOT_LIST_FAILED',
  'ils_admin_set_gov_verifier_status',
  'p_actor_user_id:actor',
  'p_target_user_id:userId',
]) must(assignmentEndpoint.includes(token), "Verifier assignment endpoint missing security contract: " + token);
for (const token of [
  'CREATE TABLE IF NOT EXISTS public.gov_verifier_assignment_audit',
  'SECURITY DEFINER',
  "SET search_path = ''",
  'public.ils_admin_users',
  'REVOKE ALL ON FUNCTION public.ils_admin_set_gov_verifier_status',
  'GRANT EXECUTE ON FUNCTION public.ils_admin_set_gov_verifier_status(uuid,uuid,text) TO service_role',
]) must(assignmentMigration.includes(token), "Verifier assignment migration missing contract: " + token);
must(admin.includes('id="govVerifierEmailSearch"') && admin.includes('id="govVerifierSelectedUser"'), "Admin verifier assignment UI must require a selected registered auth user");
must(admin.includes('ACTIVE status permits route verification'), "Admin must explicitly confirm activation");

console.log("PASS government route verifier — current schema, ACTIVE verifier gate, bounded HTTPS fetch, authenticated RPC evidence, no auto-activation");
console.log("PASS admin government route workspace — route and snapshot data served through admin-authenticated endpoint");
