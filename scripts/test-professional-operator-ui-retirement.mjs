import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("supabase/functions/ils-test-professional-operator-ui/index.ts", "utf8");
assert.match(source, /LEGACY_ENDPOINT_DEPRECATED/);
assert.match(source, /status:\s*410/);
assert.doesNotMatch(source, /createClient|SERVICE_ROLE_KEY|auth\.admin|\.rpc\(|fetch\(/);
assert.match(source, /current TEST professional operator console/);
console.log("PASS: obsolete professional operator UI is inert HTTP 410 with no auth, provisioning, RPC or network side effects.");
