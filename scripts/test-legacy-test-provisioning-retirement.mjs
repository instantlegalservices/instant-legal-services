import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const canonical = read("ils-test-synthetic-provision.html");
assert.match(canonical, /ils-test-synthetic-auth-provision-v7/);
assert.doesNotMatch(canonical, /ils-test-synthetic-auth-provision-v[56]/);
assert.match(canonical, /ils-test-synthetic-provision-prep-v2/);

const retiredPage = read("ils-test-operator-bootstrap.html");
assert.match(retiredPage, /RETIRED/);
assert.match(retiredPage, /HTTP 410/);
assert.doesNotMatch(retiredPage, /<form|type=["']password|signInWithPassword|operator-bootstrap-ui-bridge/i);

const legacy = [
  "supabase/functions/ils-test-synthetic-auth-provision-v5/index.ts",
  "supabase/functions/ils-test-synthetic-auth-provision-v6/index.ts",
  "supabase/functions/ils-test-operator-bootstrap-v5/index.ts",
  "supabase/functions/ils-test-operator-bootstrap-ui-bridge/index.ts",
  "supabase/functions/ils-test-operator-bootstrap-public-config/index.ts",
];
for (const path of legacy) {
  const source = read(path);
  assert.match(source, /status:\s*410/);
  assert.match(source, /LEGACY_ENDPOINT_DEPRECATED/);
  assert.doesNotMatch(source, /fetch\s*\(|\.rpc\s*\(|auth\.admin|createUser/);
}

for (const path of [
  "supabase/functions/ils-test-operator-bootstrap-ui-v4/index.ts",
  "supabase/functions/ils-test-synthetic-provision-ui-v1/index.ts",
]) {
  const source = read(path);
  assert.match(source, /status:\s*410/);
  assert.match(source, /Retired/);
  assert.doesNotMatch(source, /<script|fetch\s*\(|signInWithPassword/);
}

console.log("Legacy TEST provisioning retirement contract: PASS");
console.log("Canonical v7 route preserved; legacy endpoints are inert 410 responses.");
