const assert = require("node:assert/strict");
const fs = require("node:fs");
const migration = fs.readFileSync("supabase/migrations/20261211130000_add_admin_storage_cleanup_retry_queue.sql", "utf8");
const worker = fs.readFileSync("supabase/functions/storage-cleanup-worker/index.ts", "utf8");
const workerHandler = fs.readFileSync("supabase/functions/storage-cleanup-worker/handler.mjs", "utf8");
const deletion = fs.readFileSync("supabase/functions/admin-delete-data/index.ts", "utf8");

assert.ok(migration.includes("create table if not exists public.ils_storage_cleanup_queue"));
assert.ok(migration.includes("security definer\nset search_path = ''\nas $function$"),
  "admin deletion SECURITY DEFINER function must use an empty search_path");
assert.ok(migration.includes("alter table public.ils_storage_cleanup_queue enable row level security"));
assert.ok(migration.includes("for update skip locked"));
assert.ok(migration.includes("ils_enqueue_storage_cleanup(v_storage,p_entity_type,p_entity_id,v_actor)"));
assert.ok(migration.includes("where sr.client_requirement_id=v_id;"), "client deletion must remain limited to selected matter service requests");
assert.ok(migration.includes("where o.service_request_id=any(v_req_ids);"), "client deletion must remain limited to orders linked to selected matter");
assert.ok(!migration.includes("or (v_user is not null and sr.user_id=v_user)"), "must not delete other matters for same user");
assert.ok(!migration.includes("delete from public.entitlements where user_id=v_user"), "must not delete user-wide entitlements");
assert.equal((migration.match(/ils_enqueue_storage_cleanup\(v_storage/g) || []).length, 4,
  "all four admin deletion entity branches must enqueue before returning");
assert.ok(migration.includes("drop constraint if exists ils_storage_cleanup_queue_bucket_id_object_path_key"));
assert.ok(migration.includes("create unique index if not exists ils_storage_cleanup_queue_active_path_uidx"));
assert.ok(migration.includes("where status <> 'completed';"), "only active cleanup rows may hold a path");
assert.ok(migration.includes("on conflict (bucket_id, object_path) where status <> 'completed' do nothing"),
  "duplicate active or needs_review paths must not be silently reset or requeued");
assert.ok(migration.includes("get diagnostics inserted = row_count"),
  "enqueue count must reflect only newly inserted cleanup lifecycles");
assert.ok(!/unique\s*\(bucket_id\s*,\s*object_path\)/i.test(migration),
  "a table-level unique constraint would block completed-path reuse");
assert.ok(migration.includes("'advocate-photo-pending','payment-proofs','client-matter-documents'"));
assert.ok(worker.includes("./handler.mjs"), "Edge Function must serve the tested handler");
assert.ok(workerHandler.includes("const allowedBuckets = new Set"));
assert.ok(workerHandler.includes('part === ".."'));
assert.ok(migration.includes("claimed_at < now() - interval '10 minutes'"),
  "abandoned processing leases must be recoverable");
assert.ok(workerHandler.includes("ils_claim_storage_cleanup"));
assert.ok(workerHandler.includes("Worker configuration unavailable."));
assert.ok(!workerHandler.includes("claimError.message") && !workerHandler.includes("error.message"),
  "worker must not expose raw provider/database errors or object metadata");
assert.ok(workerHandler.includes('status: terminal ? "needs_review" : "pending"'));
assert.ok(workerHandler.includes("Number(item.attempts) >= 8"),
  "the eighth failed attempt must enter manual review");
assert.ok(workerHandler.includes("Math.min(86400, 60 * (2 ** Math.min(Number(item.attempts), 10)))"),
  "retry delay must use capped exponential backoff");
assert.ok(workerHandler.includes("next_attempt_at: new Date(now().getTime() + delaySeconds * 1000).toISOString()"),
  "retry must not be immediately re-claimed");
assert.ok(workerHandler.includes("storage.from(item.bucket_id).remove([item.object_path])"));
assert.ok(deletion.includes("storage cleanup has been queued"));
assert.ok(!deletion.includes("storage.from(bucket).remove"),
  "deletion handler must not perform a second non-durable cleanup attempt");
const advocateRegistration = fs.readFileSync("supabase/functions/register-advocate/index.ts", "utf8");
const professionalRegistration = fs.readFileSync("supabase/functions/register-professional/index.ts", "utf8");
for (const [name, source] of [["register-advocate", advocateRegistration], ["register-professional", professionalRegistration]]) {
  assert.ok(source.includes("validImageSignature"), name + " must verify image file signatures");
  assert.ok(source.includes("ils_enqueue_storage_cleanup"), name + " must use the existing durable cleanup queue");
  assert.ok(source.includes("registrationSucceeded") && source.includes("finally"), name + " must enqueue failed photo lifecycle cleanup");
}
assert.ok(advocateRegistration.includes("photo_data_base64"), "advocate registration must receive the photo payload for server-side upload");
assert.ok(advocateRegistration.indexOf("uploadedPhotoPath = photoPath") > advocateRegistration.indexOf("if (photoUploadError)"), "photo cleanup must only be queued after successful Storage upload");
assert.ok(advocateRegistration.includes("decodeBase64Photo"), "advocate registration must safely decode the photo payload");
assert.ok(advocateRegistration.includes("maxEncodedLength = 4 * Math.ceil(MAX_PROFILE_PHOTO_BYTES / 3)"), "advocate registration must reject oversized base64 payloads before allocating decoded bytes");
assert.ok(advocateRegistration.includes("readJsonBodyLimited") && advocateRegistration.includes("MAX_REGISTRATION_BODY_BYTES"), "advocate registration must cap streamed request bytes before JSON parsing");
assert.ok(advocateRegistration.includes('admin.storage\n      .from("advocate-photo-pending")\n      .upload'), "advocate registration must upload the validated photo with the service role");
assert.ok(!advocateRegistration.includes("PHOTO_NOT_FOUND"), "advocate registration must not depend on a prior browser Storage upload");
assert.ok(advocateRegistration.includes("MAX_PROFILE_PHOTO_BYTES"), "advocate registration must enforce the photo size limit");
const advocatePage = fs.readFileSync("advocate-register.html", "utf8");
assert.ok(advocatePage.includes("photo_data_base64"), "advocate form must send the selected photo to the registration function");
assert.ok(!/client\s*\.storage\s*\.from\(["']advocate-photo-pending["']\)/.test(advocatePage), "advocate form must not upload directly from the browser");
assert.ok(professionalRegistration.includes("INVALID_PHOTO_SIGNATURE"), "professional registration must reject mismatched image bytes");
assert.ok(professionalRegistration.includes("expectedExtension"), "professional registration must enforce extension/MIME consistency");
console.log("REGISTRATION_PHOTO_HARDENING_CONTRACT=PASS");

