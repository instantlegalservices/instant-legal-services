import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const retired = [
  "supabase/functions/ils-test-synthetic-auth-provision-v5/index.ts",
  "supabase/functions/ils-test-synthetic-auth-provision-v6/index.ts",
  "supabase/functions/ils-test-operator-bootstrap-v5/index.ts",
  "supabase/functions/ils-test-operator-bootstrap-ui-bridge/index.ts",
];

for (const path of retired) {
  const source = read(path);
  assert.match(source, /status:\s*410/, `${path}: must return HTTP 410`);
  assert.match(source, /LEGACY_ENDPOINT_DEPRECATED/, `${path}: must return stable deprecation code`);
  assert.match(source, /Cache-Control.*no-store/, `${path}: responses must not be cached`);
  assert.doesNotMatch(source, /createClient|\.rpc\(|fetch\(/, `${path}: retired endpoint must not call DB or upstream services`);
}

const bridge = read("supabase/functions/ils-test-operator-bootstrap-ui-bridge/index.ts");
assert.match(bridge, /Access-Control-Allow-Origin/);
assert.match(bridge, /req\.method === 'OPTIONS'/);

for (const path of [
  "supabase/functions/ils-test-operator-bootstrap-ui-v4/index.ts",
  "supabase/functions/ils-test-synthetic-provision-ui-v1/index.ts",
]) {
  const source = read(path);
  assert.match(source, /status:\s*410/, `${path}: must return HTTP 410`);
  assert.match(source, /noindex,nofollow/);
  assert.doesNotMatch(source, /createClient|fetch\(/, `${path}: retired UI must not authenticate or call endpoints`);
}

const page = read("ils-test-operator-bootstrap.html");
assert.match(page, /RETIRED/);
assert.match(page, /HTTP 410/);
assert.doesNotMatch(page, /signInWithPassword|functions\/v1\/ils-test-operator-bootstrap-ui-bridge/);

const canonical = read("ils-test-synthetic-provision.html");
assert.match(canonical, /ils-test-synthetic-provision-prep-v2/);
assert.match(canonical, /ils-test-synthetic-auth-provision-v7/);
assert.doesNotMatch(canonical, /ils-test-synthetic-auth-provision-v5|ils-test-synthetic-auth-provision-v6|ils-test-operator-bootstrap-ui-bridge/);

console.log("PASS: legacy TEST provisioning/bootstrap endpoints are fail-closed and canonical v7 UI remains isolated.");
