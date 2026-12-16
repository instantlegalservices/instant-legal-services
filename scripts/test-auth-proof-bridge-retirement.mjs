import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const retired = [
  "ils-test-auth-proof-bridge-v2",
  "ils-test-auth-proof-bridge-v3",
  "ils-test-auth-proof-bridge-v4",
  "ils-test-auth-proof-bridge-v5",
  "ils-test-auth-proof-bridge-v6",
  "ils-test-auth-proof-bridge-v7",
];
for (const slug of retired) {
  const source = readFileSync(`supabase/functions/${slug}/index.ts`, "utf8");
  assert.match(source, /status:\s*410/);
  assert.match(source, /LEGACY_ENDPOINT_DEPRECATED/);
  assert.match(source, /Cache-Control.*no-store/);
  assert.doesNotMatch(source, /createClient|\.rpc\s*\(|auth\.admin|SUPABASE_SERVICE_ROLE_KEY|fetch\s*\(/);
}
assert.equal(retired.includes("ils-test-auth-proof-bridge"), false,
  "The original bridge remains outside this retirement wave.");
console.log("PASS: six duplicate auth-proof bridges are inert HTTP 410 handlers.");
