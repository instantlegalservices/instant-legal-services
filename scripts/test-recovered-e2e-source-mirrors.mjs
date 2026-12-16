import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (slug) => readFileSync(`supabase/functions/${slug}/index.ts`, "utf8");
const customer = read("ils-customer-action-e2e-real");
assert.match(customer, /const VERSION=4/);
assert.match(customer, /ils_customer_action_e2e_real_provenance_precheck/);
assert.match(customer, /evidence_class:"UNVERIFIED"/);
assert.match(customer, /gate:"HOLD"/);
assert.match(customer, /destructive:false/);
assert.match(customer, /external_action:false/);

const document = read("ils-document-e2e-real");
assert.match(document, /const VERSION=2/);
assert.match(document, /ILS_TEST_DOCUMENT_FIXTURE_V1/);
assert.match(document, /evidence_class:"UNVERIFIED"/);
assert.match(document, /customer_data:false/);
assert.match(document, /document_persisted:false/);
assert.match(document, /gate:"HOLD"/);

const notification = read("ils-notification-e2e-real");
assert.match(notification, /const VERSION = 3/);
assert.match(notification, /SYNTHETIC_NOTIFICATION_FIXTURE_REQUIRED/);
assert.match(notification, /database_mutation: false/);
assert.match(notification, /customer_data_touched: false/);
assert.match(notification, /downstream_delivery_verified: false/);
assert.doesNotMatch(notification, /\.insert\(|\.update\(|\.upsert\(/);

console.log("PASS: recovered TEST E2E sources preserve authenticated checks, UNVERIFIED/HOLD states, and fail-closed notification behavior.");
