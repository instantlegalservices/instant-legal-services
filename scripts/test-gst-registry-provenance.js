import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const registry = JSON.parse(await readFile("docs/security/gst-professional-tool-execution-registry.json", "utf8"));
const catalog = await readFile("assets/ils-tools-catalog.js");
const handlers = await readFile("assets/ils-tools.js");

function gitBlobSha(bytes) {
  return createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes])).digest("hex");
}

const actualCatalogSha = gitBlobSha(catalog);
const actualHandlerSha = gitBlobSha(handlers);
assert.equal(actualCatalogSha, registry.source_snapshot.catalog_blob_sha,
  "GST registry catalogue source hash is stale; regenerate registry snapshot before updating this guard.");
assert.equal(actualHandlerSha, registry.source_snapshot.handler_blob_sha,
  "GST registry handler source hash is stale; regenerate registry snapshot before updating this guard.");

const catalogText = catalog.toString("utf8");
const namesMatch = catalogText.match(/const names=(\[[\s\S]*?\]);const free=/);
assert.ok(namesMatch, "Could not parse tool names array from catalogue source.");
const names = JSON.parse(namesMatch[1]);
assert.equal(names.length, registry.summary.catalog_entries, "Registry catalogue entry count drift.");
assert.equal(registry.items.length, registry.summary.catalog_entries, "Registry item count drift.");
assert.equal(new Set(registry.items.map(item => item.slug)).size, registry.summary.unique_slugs,
  "Registry unique slug count drift.");
assert.equal(new Set(registry.items.map(item => item.name)).size, names.length,
  "Registry must contain a one-to-one name inventory for source catalogue.");

const gstActions = registry.items.filter(item =>
  item.category === "gst" || item.slug === "gst-to-turnover-reconciliation" ||
  item.slug === "ai-gst-notice-analyzer" || item.slug === "gst-due-date-calendar" ||
  item.slug === "gst-tds-combined-calculator" || item.slug === "invoice-gst-calculator"
);
assert.equal(gstActions.length, registry.summary.gst_related_actions, "GST-related action inventory changed; review the execution matrix and update deliberately.");
assert.equal(registry.summary.gst_related_actions, 36, "Review the GST action inventory baseline deliberately.");
assert.ok(gstActions.every(item => item.action_boundary_status === "NOT_YET_VERIFIED"),
  "Do not mark GST action boundaries verified without runtime evidence.");
assert.equal(registry.summary.quota_wiring_enabled, false, "Quota wiring must remain blocked pending authenticated TEST E2E.");
assert.equal(registry.policy.free_allowance, 50, "Professional free allowance must remain 50.");
assert.equal(registry.policy.opening_tool_never_consumes_use, true, "Tool opening must not consume quota.");
assert.match(registry.policy.eligible_users, /authenticated ILS professionals/i);
assert.match(registry.policy.public_users, /Existing public access and paid policy unchanged/i);
assert.match(registry.policy.payments, /Existing UPI checkout/i);

console.log(`PASS: GST registry provenance locked. ${names.length} catalogue entries, ${gstActions.length} GST-related actions; quota wiring remains blocked.`);
