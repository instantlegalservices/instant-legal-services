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

const additionalValidFixtures = [
  { name: "synthetic.jpg", mime: "image/jpeg", bytes: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3/9oADAMBAAIRAxEAPwDi6KKK+ZP3E//Z", "base64") },
  { name: "synthetic.png", mime: "image/png", bytes: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64") },
  { name: "synthetic.doc", mime: "application/msword", bytes: Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) },
  { name: "synthetic.docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: Buffer.from("UEsDBBQAAAAAAHmclV3y7KMrjAAAAIwAAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbDxUeXBlcyB4bWxucz0iaHR0cDovL3NjaGVtYXMub3BlbnhtbGZvcm1hdHMub3JnL3BhY2thZ2UvMjAwNi9jb250ZW50LXR5cGVzIj48RGVmYXVsdCBFeHRlbnNpb249InhtbCIgQ29udGVudFR5cGU9ImFwcGxpY2F0aW9uL3htbCIvPjwvVHlwZXM+UEsDBBQAAAAAAHmclV1M12HDaQAAAGkAAAARAAAAd29yZC9kb2N1bWVudC54bWw8dzpkb2N1bWVudCB4bWxuczp3PSJodHRwOi8vc2NoZW1hcy5vcGVueG1sZm9ybWF0cy5vcmcvd29yZHByb2Nlc3NpbmdtbC8yMDA2L21haW4iPjx3OmJvZHkvPjwvdzpkb2N1bWVudD5QSwECFAMUAAAAAAB5nJVd8uyjK4wAAACMAAAAEwAAAAAAAAAAAAAAgAEAAAAAW0NvbnRlbnRfVHlwZXNdLnhtbFBLAQIUAxQAAAAAAHmclV1M12HDaQAAAGkAAAARAAAAAAAAAAAAAACAAb0AAAB3b3JkL2RvY3VtZW50LnhtbFBLBQYAAAAAAgACAIAAAABVAQAAAAA=", "base64") }
];
const additionalUploaded = [];
for (const fixture of additionalValidFixtures) {
  const response = await uploadFixture(fixture.name, fixture.mime, fixture.bytes);
  const result = await response.json();
  assert.equal(response.status, 200, fixture.name + " should be accepted; response=" + JSON.stringify(result));
  assert.equal(result.ok, true, fixture.name + " should upload successfully");
  assert.ok(result.document_id, fixture.name + " should create a document record");
  additionalUploaded.push({ ...fixture, documentId: result.document_id });
}

const listed = await postJson({ ...valid, action: "list" });
assert.equal(listed.response.status, 200, "client list should succeed");
assert.equal(listed.body.ok, true);
const document = listed.body.documents.find((item) => item.id === uploaded.document_id);
assert.ok(document, "uploaded document should appear in the owning client's list");
assert.equal(document.client_visible, true);
assert.ok(document.signed_url, "listed document should have a short-lived signed URL");
for (const fixture of additionalUploaded) {
  const listedFixture = listed.body.documents.find((item) => item.id === fixture.documentId);
  assert.ok(listedFixture, fixture.name + " should appear in the owning client's list");
  assert.equal(listedFixture.mime_type, fixture.mime, fixture.name + " should store the canonical server-derived MIME type");
}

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
