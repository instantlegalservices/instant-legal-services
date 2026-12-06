const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const fn = fs.readFileSync(path.join(root, "supabase/functions/ils-government-route-verifier/index.ts"), "utf8");
const admin = fs.readFileSync(path.join(root, "admin.html"), "utf8");
function must(condition, message) { if (!condition) throw new Error(message); }
for (const token of [
  'from("gov_service_routes")',
  'from("gov_verifiers")',
  'verifier?.status !== "ACTIVE"',
  'record_government_route_verification',
  'p_result: result',
  'official_source_identity_match',
  'const pass = httpOk && domainOk && httpsOk && serviceIdentity && sourceOk && geographyMatch && authorityMatch',
  'cross_host_redirect_blocked',
  'AbortSignal.timeout(9000)',
  'readBounded(response)',
  'activated: 0',
  'new Set([',
]) must(fn.includes(token), "Government route verifier contract missing: " + token);
must(!fn.includes("ils_government_route_catalog"), "Obsolete government route catalog must not be referenced");
must(!fn.includes(".from(\"gov_route_verification_snapshots\").insert"), "Snapshot writes must go through the authenticated RPC");
must(admin.includes('from("gov_service_routes")'), "Admin route view must use current route registry");
must(admin.includes('from("gov_route_verification_snapshots")'), "Admin route view must show persisted verification evidence");
must(!admin.includes('from("ils_government_route_catalog")'), "Admin must not query obsolete route catalog");
console.log("PASS government route verifier — current schema, ACTIVE verifier gate, bounded HTTPS fetch, authenticated RPC evidence, no auto-activation");
console.log("PASS admin government route workspace — current route registry and verification snapshots");
