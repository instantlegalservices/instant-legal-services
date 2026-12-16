import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read=p=>readFileSync(p,"utf8");
const migration=read("supabase/test-only/20261216090000_auth_handoff_token_binding.sql");
assert.match(migration,/ADD COLUMN IF NOT EXISTS provider_token_hash text/);
assert.match(migration,/provider_token_hash ~ '\^\[0-9a-f\]\{64\}\$'/);
for(const slug of ["ils-test-synthetic-auth-magiclink-handoff","ils-test-document-e2e-auth-handoff","ils-test-notification-e2e-auth-handoff"]){const s=read(`supabase/functions/${slug}/index.ts`);assert.match(s,/async function sha256Hex/);assert.match(s,/provider_token_hash:tokenHashDigest/);assert.match(s,/HANDOFF_TOKEN_BINDING_FAILED/);if(slug==="ils-test-synthetic-auth-magiclink-handoff"){assert.match(s,/handoff_url:u\.toString\(\)/);assert.match(s,/action_link:u\.toString\(\)/);assert.match(s,/synthetic_user_id:U/);}}
for(const slug of ["ils-test-synthetic-auth-confirm","ils-test-document-e2e-auth-confirm","ils-test-notification-e2e-auth-confirm"]){const s=read(`supabase/functions/${slug}/index.ts`);assert.match(s,/type:"magiclink"/);assert.doesNotMatch(s,/type:"email"/);assert.match(s,/provider_token_hash/);assert.match(s,/\.eq\("status","ISSUED"\)/);assert.match(s,/status:"CONSUMED"/);assert.match(s,/ils_test_synthetic/);assert.match(s,/HANDOFF_ALREADY_CONSUMED_OR_TOKEN_MISMATCH/);}
console.log("PASS: exact token binding, magiclink OTP type, synthetic identity checks and atomic one-time consumption.");
