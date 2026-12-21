import assert from "node:assert/strict";

const apiUrl = process.env.API_URL;
const serviceRoleKey = process.env.SERVICE_ROLE_KEY;
const endpoint = process.env.DOCUMENT_FUNCTION_URL;
assert.ok(apiUrl && serviceRoleKey && endpoint, "local Supabase runtime environment is required");

const headers = { apikey: serviceRoleKey };
async function postJson(body) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  return { response, body: await response.json() };
}
async function expectDenied(body, label) {
  const { response, body: result } = await postJson(body);
  assert.equal(response.status, 403, label + " must be denied");
  assert.equal(result.ok, false, label + " must return a failure response");
}

const valid = { client_id: 91001, access_token: "synthetic-valid-token-one", mobile: "9000000001" };
await expectDenied({ ...valid, mobile: "9000000099", action: "list" }, "wrong mobile");
await expectDenied({ client_id: 91003, access_token: "synthetic-expired-token", mobile: "9000000003", action: "list" }, "expired token");
await expectDenied({ client_id: 91004, access_token: "synthetic-null-expiry-token", mobile: "9000000004", action: "list" }, "null expiry");

async function uploadFixture(filename, mimeType, bytes) {
  const fixture = new FormData();
  fixture.set("action", "upload");
  fixture.set("client_id", String(valid.client_id));
  fixture.set("access_token", valid.access_token);
  fixture.set("mobile", valid.mobile);
  fixture.set("file", new Blob([bytes], { type: mimeType }), filename);
  return fetch(endpoint, { method: "POST", headers, body: fixture });
}

const unsupportedType = await uploadFixture("synthetic.exe", "application/pdf", "%PDF-1.4\nnot an allowed extension");
assert.equal(unsupportedType.status, 415, "unsupported file extensions must be rejected");
const spoofedPdf = await uploadFixture("spoofed.pdf", "application/pdf", "this is not a PDF file");
assert.equal(spoofedPdf.status, 415, "PDF extension and MIME must not bypass signature validation");
const mismatchedMime = await uploadFixture("mismatched.pdf", "text/plain", "%PDF-1.4\nvalid-looking header");
assert.equal(mismatchedMime.status, 415, "a mismatched declared MIME type must be rejected");
const spoofedDocx = await uploadFixture("spoofed.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "PK\\u0003\\u0004 [Content_Types].xml word/document.xml");
assert.equal(spoofedDocx.status, 415, "DOCX name strings without a valid ZIP central directory must be rejected");

const form = new FormData();
form.set("action", "upload");
form.set("client_id", String(valid.client_id));
form.set("access_token", valid.access_token);
form.set("mobile", valid.mobile);
form.set("file", new Blob(["%PDF-1.4\\nSynthetic ILS E2E document\\n%%EOF"], { type: "application/pdf" }), "synthetic-e2e.pdf");
const uploadResponse = await fetch(endpoint, { method: "POST", headers, body: form });
const uploaded = await uploadResponse.json();
assert.equal(uploadResponse.status, 200, "synthetic client upload should succeed");
assert.equal(uploaded.ok, true, "synthetic client upload should be accepted");
assert.ok(uploaded.document_id, "upload should persist a document record");

const listed = await postJson({ ...valid, action: "list" });
assert.equal(listed.response.status, 200, "client list should succeed");
assert.equal(listed.body.ok, true);
const document = listed.body.documents.find((item) => item.id === uploaded.document_id);
assert.ok(document, "uploaded document should appear in the owning client's list");
assert.equal(document.client_visible, true);
assert.ok(document.signed_url, "listed document should have a short-lived signed URL");

const download = await postJson({ ...valid, action: "download", document_id: uploaded.document_id });
assert.equal(download.response.status, 200, "own-matter download should succeed");
assert.equal(download.body.ok, true);
// Supabase signs URLs with its internal Docker hostname (kong). The runner must
// fetch the identical path/query through the host-published local API endpoint.
const signedUrl = new URL(download.body.signed_url);
const localSignedUrl = new URL(signedUrl.pathname + signedUrl.search, apiUrl);
const fileResponse = await fetch(localSignedUrl);
assert.equal(fileResponse.status, 200, "signed Storage URL should return the object");
const bytes = new Uint8Array(await fileResponse.arrayBuffer());
assert.equal(new TextDecoder().decode(bytes.slice(0, 8)), "%PDF-1.4", "downloaded object should match the uploaded synthetic PDF");

await expectDenied({ ...valid, action: "download", document_id: 91999 }, "cross-matter document ID");

console.log("CLIENT_MATTER_DOCUMENTS_LOCAL_SUPABASE_E2E=PASS");
console.log("Synthetic checks: upload, list, signed download, wrong mobile, expired link, NULL expiry, cross-matter isolation.");
