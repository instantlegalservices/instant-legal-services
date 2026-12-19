const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("supabase/functions/register-professional/index.ts", "utf8");
const start = source.indexOf("const MAX_REGISTRATION_BODY_BYTES = 3 * 1024 * 1024;");
const end = source.indexOf("function getAdminKey()", start);
assert.ok(start >= 0 && end > start, "body-limit helper must be present before admin-key resolution");
const helper = source.slice(start, end).replace("const chunks: Uint8Array[] = [];", "const chunks = [];");
const context = {
  TextDecoder,
  JSON,
  Uint8Array,
  atob,
  json: (body, status = 200) => ({ body, status })
};
vm.createContext(context);
vm.runInContext(helper + "\nthis.readJsonBodyLimited = readJsonBodyLimited;", context);

const limit = 3 * 1024 * 1024;
async function request(body, headers = {}) {
  return new Request("https://example.invalid/register-professional", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body
  });
}

(async () => {
  const under = await context.readJsonBodyLimited(await request(JSON.stringify({ data: "x".repeat(limit - 256) })));
  assert.equal(under.ok, true, "body below limit must parse");

  const exactPayload = JSON.stringify({ data: "x".repeat(limit - Buffer.byteLength(JSON.stringify({ data: "" })) ) });
  const exact = await context.readJsonBodyLimited(await request(exactPayload, { "content-length": String(Buffer.byteLength(exactPayload)) }));
  assert.equal(exact.ok, true, "body exactly at the byte limit must parse");

  const overPayload = JSON.stringify({ data: "x".repeat(limit + 128) });
  const over = await context.readJsonBodyLimited(await request(overPayload));
  assert.equal(over.ok, false, "streamed body above limit must be rejected");
  assert.equal(over.response.status, 413);
  assert.equal(over.response.body.code, "REQUEST_TOO_LARGE");

  const declaredOver = await context.readJsonBodyLimited(await request("{}", { "content-length": String(limit + 1) }));
  assert.equal(declaredOver.ok, false, "declared oversized body must be rejected before parsing");
  assert.equal(declaredOver.response.status, 413);

  const malformed = await context.readJsonBodyLimited(await request("{"));
  assert.equal(malformed.ok, false, "malformed JSON must be rejected");
  assert.equal(malformed.response.status, 400);
  assert.equal(malformed.response.body.code, "INVALID_BODY");

  const empty = await context.readJsonBodyLimited(new Request("https://example.invalid/register-professional", { method: "POST" }));
  assert.equal(empty.ok, false, "missing body must be rejected");
  assert.equal(empty.response.status, 400);

  console.log("PROFESSIONAL_REGISTRATION_BODY_LIMIT_RUNTIME=PASS");
})().catch(error => { console.error(error); process.exitCode = 1; });
