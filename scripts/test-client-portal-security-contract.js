const fs = require("node:fs");
const path = require("node:path");
const migrationPaths = [
  path.join(__dirname, "..", "supabase", "migrations", "20261209180000_harden_private_client_portal_rpcs.sql"),
  path.join(__dirname, "..", "supabase", "migrations", "20261215130000_reconcile_private_client_portal_rpc_security.sql")
];
const migrations = migrationPaths.map(file => fs.readFileSync(file, "utf8"));
const portalHtml = fs.readFileSync(path.join(__dirname, "..", "portal.html"), "utf8");
const adminHtml = fs.readFileSync(path.join(__dirname, "..", "admin.html"), "utf8");

const required = [
  ["private token must have an expiry", /client_access_expires_at IS NOT NULL/],
  ["expired access must be rejected", /client_access_expires_at > now\(\)/],
  ["advocate contact requires per-assignment release", /aa\.client_can_see_contact/],
  ["primary advocate must be verified", /COALESCE\(ar\.verification_status, ar\.status, 'Pending'\) = 'Approved'/],
  ["client messages are capped", /length\(v_message\) > 3000/],
  ["client messages are rate limited", /v_recent_count >= 5/],
  ["rate limit window is five minutes", /interval '5 minutes'/],
  ["row lock protects concurrent rate checks", /LIMIT 1\s+FOR UPDATE/],
  ["security definer search path includes pg_temp", /SET search_path TO 'public', 'pg_temp'/]
];

for (const [index, sql] of migrations.entries()) {
  for (const [label, pattern] of required) {
    if (!pattern.test(sql)) throw new Error("Migration " + migrationPaths[index] + " is missing control: " + label);
  }
  for (const fn of ["get_client_assigned_advocate", "get_client_portal", "send_client_portal_message"]) {
    if (!sql.includes("FUNCTION public." + fn + "(")) throw new Error("Migration " + migrationPaths[index] + " is missing protected RPC replacement: " + fn);
  }
}
if (!migrations[1].endsWith(migrations[0])) {
  throw new Error("Production reconciliation migration must end with an exact replay of the reviewed private portal hardening migration.");
}
if (!adminHtml.includes("globalThis.crypto?.randomUUID")) {
  throw new Error("Client portal tokens must require the browser cryptographic UUID generator");
}
if (!adminHtml.includes("Secure token generation is unavailable")) {
  throw new Error("Client token generation must fail closed when secure randomness is unavailable");
}
if (/Date\.now\(\)\.toString\(36\).*Math\.random\(\)/s.test(adminHtml)) {
  throw new Error("Insecure timestamp/Math.random client token fallback must not be present");
}
if (!portalHtml.includes('id="clientChatInput" rows="3" maxlength="3000"')) {
  throw new Error("Client portal chat textarea must enforce the 3000 character limit");
}
if (!portalHtml.includes("if(msg.length>3000)")) {
  throw new Error("Client portal chat handler must reject messages above 3000 characters before RPC");
}
if (!portalHtml.includes("r.data?.message")) {
  throw new Error("Client portal must surface RPC validation and rate-limit messages");
}
console.log("PASS: original and production reconciliation migrations match; client portal token expiry, advocate disclosure, message size, rate limit and search_path controls are verified.");
