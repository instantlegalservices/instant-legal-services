"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync("supabase/functions/client-matter-documents/index.ts", "utf8");
const customerPortal = fs.readFileSync("customer-portal.html", "utf8");
const professionalPortal = fs.readFileSync("portal.html", "utf8");

assert.match(source, /const expiresAt = data\.client_access_expires_at \? Date\.parse\(data\.client_access_expires_at\) : Number\.NaN;[\s\S]*?if \(!Number\.isFinite\(expiresAt\) \|\| expiresAt <= Date\.now\(\)\) return null;/,
  "private document access must reject missing, invalid, and expired access-link expiry values");
assert.ok(professionalPortal.includes('!/^\\d{10}$/.test(authBody.mobile||"")'),
  "client document mobile guard must accept exactly ten numeric digits");
assert.match(professionalPortal, /async function loadMatterDocuments\(targetId,clientMode,clientAuth=null\)[\s\S]*?access_token:clientAuth\?\.access_token[\s\S]*?mobile:clientAuth\?\.mobile[\s\S]*?action:"list"/,
  "token-only client document listing must forward access credentials in the POST body");
assert.ok(professionalPortal.includes('action:"download",client_id:Number(targetId),document_id:Number(b.dataset.docId),...(clientMode?{access_token:clientAuth?.access_token,mobile:clientAuth?.mobile}:{})'),
  "token-only client document downloads must forward access credentials in the POST body");
assert.match(professionalPortal, /await loadMatterDocuments\(data\.client\?\.id,true,\{access_token:token,mobile\}\)/,
  "client portal must pass its in-memory verified access context to document operations");
assert.ok(source.includes("const ALLOWED_DOCUMENT_TYPES:") && ["pdf:", "jpg:", "jpeg:", "png:", "doc:", "docx:"].every((key) => source.includes(key)),
  "server-side document allowlist must match supported PDF, image and Office document types");
assert.ok(source.includes("async function validateDocumentFile(file: File): Promise<string | null>") && source.includes("file.type") && source.includes("signatureValid") && source.includes("return signatureValid ? expected.mime : null;"),
  "uploads must validate declared MIME and actual file signatures before storage");
assert.ok(source.includes("const validatedMimeType = await validateDocumentFile(file);") && source.includes("if (!validatedMimeType)") && source.includes("contentType: validatedMimeType") && source.includes("mime_type: validatedMimeType"),
  "accepted files must use server-derived MIME and invalid files must be rejected");

assert.ok(source.includes("function hasDocxPackage(bytes: Uint8Array): boolean"),
  "DOCX validation must inspect the ZIP package structure");
assert.ok(source.includes("0x06054b50") && source.includes("0x02014b50") && source.includes("0x04034b50") && source.includes('"word/document.xml"'),
  "DOCX validation must check ZIP end record, central directory and required Word document entries");
assert.match(source, /async function isAdmin\(user: any\)[\s\S]*?if \(!user\?\.id\) return false[\s\S]*?from\("ils_admin_users"\)[\s\S]*?\.eq\("user_id", user\.id\)[\s\S]*?return !error && !!data/,
  "admin document access must be bound to an explicitly configured auth user ID");
assert.doesNotMatch(source, /user\?\.email\s*===\s*["']fahat29@gmail\.com["']/,
  "admin access must not rely on an email-only hardcoded identity");
assert.ok(source.includes("function escapeLikePattern(value: string) {"),
  "legacy email fallback must use a literal LIKE-pattern escaper");
assert.ok(source.includes('return value.replace(/[\\\\%_]/g, "\\\\$&");'),
  "LIKE metacharacters must be escaped before querying");
assert.ok(source.includes('.ilike("email", escapeLikePattern(String(user.email).trim()))'),
  "legacy email lookup must compare the supplied email literally");
assert.match(source, /async function getAssignedAdvocate\(user: any, clientId: number\)/,
  "document authorization must resolve the authenticated advocate server-side");
assert.match(source, /\.eq\("auth_user_id", user\.id\)[\s\S]*?if \(advocate\) \{[\s\S]*?advocate\.status[\s\S]*?advocate\.verification_status[\s\S]*?if \(!approved\) return null/,
  "linked identity must be checked first and an unapproved linked profile must fail closed");
assert.match(source, /else if \(user\.email\) \{[\s\S]*?\.is\("auth_user_id", null\)[\s\S]*?\.ilike\("email", escapeLikePattern\(String\(user\.email\)\.trim\(\)\)\)[\s\S]*?\.ilike\("status", "Approved"\)[\s\S]*?\.ilike\("verification_status", "Approved"\)/,
  "email fallback must be restricted to unlinked legacy registrations and require both approvals");
assert.match(source, /\.eq\("lead_id", clientId\)[\s\S]*?\.eq\("advocate_id", advocate\.id\)[\s\S]*?\.in\("status", \["Assigned", "Active"\]\)/,
  "document access must require an active assignment for the resolved advocate");
assert.match(source, /if \(advocateError\) return null[\s\S]*?if \(legacy\.error\) return null[\s\S]*?if \(assignmentError \|\| !assignment\) return null/,
  "authorization lookup errors must fail closed");
assert.match(source, /const assignedAdvocate = await getAssignedAdvocate\(user, targetClient\.id\)/,
  "request authorization must use the strict identity resolver");
assert.match(source, /uploaderName = assignedAdvocate\?\.advocate_name \|\| "Assigned Advocate"/,
  "uploader attribution must use the already-authorized advocate identity");
const escapeLikePattern = value => value.replace(/[\\%_]/g, "\\$&");
assert.equal(escapeLikePattern("user_name@example.com"), "user\\_name@example.com");
assert.equal(escapeLikePattern("user%name@example.com"), "user\\%name@example.com");
assert.equal(escapeLikePattern("user\\\\name@example.com"), "user\\\\\\\\name@example.com");

assert.match(source, /async function isClientOwner\(userId: string, clientId: number\)[\s\S]*?customer_profiles[\s\S]*?\.eq\("user_id", userId\)[\s\S]*?\.eq\("client_requirement_id", clientId\)[\s\S]*?\.eq\("status", "active"\)[\s\S]*?service_requests[\s\S]*?\.eq\("user_id", userId\)[\s\S]*?\.eq\("client_requirement_id", clientId\)/,
  "authenticated customer document access must be bound to an active owned profile or service request");
assert.match(source, /authenticatedClientAccess = !!\(user\?\.id && await isClientOwner\(user\.id, targetClient\.id\)\)/,
  "authenticated customer identity must be checked against the target matter");
assert.match(source, /clientAccess \|\| authenticatedClientAccess[\s\S]*?client_visible === true/,
  "customer list access must return only client-visible documents");
assert.match(source, /clientAccess \|\| authenticatedClientAccess\) && document\.client_visible !== true/,
  "customer download must reject documents not marked client-visible");
assert.match(source, /document\.lead_id !== targetClient\.id/,
  "download must reject cross-matter document IDs");
assert.match(source, /const \{ error: cleanupError \} = await supabaseAdmin\.storage\.from\(BUCKET\)\.remove\(\[storagePath\]\)/,
  "failed database inserts must inspect the Storage cleanup result");
assert.match(source, /if \(cleanupErrorMessage\) \{[\s\S]*?console\.error\([\s\S]*?temporary file cleanup could not be confirmed/,
  "failed Storage cleanup must be logged server-side and reported without exposing the storage path");
assert.match(source, /catch \(cleanupError\) \{[\s\S]*?cleanupErrorMessage = cleanupError instanceof Error/,
  "unexpected Storage cleanup exceptions must also be captured");


assert.match(customerPortal, /sb\.functions\.invoke\("client-matter-documents",\{body:\{action:"download",client_id:Number\(d\.requirement_id\),document_id:Number\(d\.id\)\}\}\)/,
  "customer portal must request downloads through the authenticated document Edge Function using the RPC-provided matter ID");
assert.match(customerPortal, /popup\.location\.href=data\.signed_url/,
  "customer portal must open only the short-lived signed URL returned by the authorized Edge Function");

console.log("CLIENT_MATTER_DOCUMENT_OWNERSHIP_CONTRACT=PASS");
