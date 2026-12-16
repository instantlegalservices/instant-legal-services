import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const retiredJson = [
  "supabase/functions/ils-test-operator-bootstrap/index.ts",
  "supabase/functions/ils-test-synthetic-auth-provision-v4/index.ts",
  "supabase/functions/ils-test-synthetic-provision-prep-v1/index.ts",
  "supabase/functions/ils-test-synthetic-auth-provision/index.ts",
];

for (const path of retiredJson) {
  const source = read(path);
  assert.match(source, /status:\s*410/, `${path}: must return HTTP 410`);
  assert.match(source, /LEGACY_ENDPOINT_DEPRECATED/, `${path}: stable deprecation code required`);
  assert.match(source, /Cache-Control.*no-store/, `${path}: responses must not be cached`);
  assert.doesNotMatch(source, /createClient|\.rpc\s*\(|fetch\s*\(|auth\.admin|Deno\.env/, `${path}: retired endpoint must have no auth, DB, secret, or upstream side effects`);
}

const prep = read("supabase/functions/ils-test-synthetic-provision-prep-v1/index.ts");
assert.match(prep, /Access-Control-Allow-Origin/);
assert.match(prep, /req\.method === "OPTIONS"/);

for (const path of [
  "supabase/functions/ils-test-operator-bootstrap-ui-v3/index.ts",
  "supabase/functions/ils-test-operator-bootstrap-ui/index.ts",
]) {
  const source = read(path);
  assert.match(source, /status: 410/);
  assert.match(source, /noindex,nofollow/);
  assert.doesNotMatch(source, /<script|<form|supabase-js|signInWithPassword|fetch\s*\(/, `${path}: retired UI must be inert`);
}

const canonical = read("ils-test-synthetic-provision.html");
assert.match(canonical, /ils-test-synthetic-provision-prep-v2/);
assert.match(canonical, /ils-test-synthetic-auth-provision-v7/);
assert.doesNotMatch(canonical, /ils-test-synthetic-provision-prep-v1|ils-test-synthetic-auth-provision-v4|ils-test-synthetic-auth-provision[^-]/);

const prepV2 = read("supabase/functions/ils-test-synthetic-provision-prep-v2/index.ts");
const v7 = read("supabase/functions/ils-test-synthetic-auth-provision-v7/index.ts");
assert.match(prepV2, /PREPARE_SYNTHETIC_PROVISION/);
assert.match(v7, /ils_claim_synthetic_provision_v2/);
assert.match(v7, /ils_reconcile_synthetic_provision_claim_v2/);
assert.match(v7, /ils_finalize_synthetic_reconciliation_v1/);

console.log("PASS: second-wave legacy TEST provisioning endpoints are inert; canonical prep-v2/v7 flow is preserved.");
