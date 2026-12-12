const assert = require("node:assert/strict");
const fs = require("node:fs");
const migration = fs.readFileSync("supabase/migrations/20261211130000_add_admin_storage_cleanup_retry_queue.sql", "utf8");
const worker = fs.readFileSync("supabase/functions/storage-cleanup-worker/index.ts", "utf8");
const deletion = fs.readFileSync("supabase/functions/admin-delete-data/index.ts", "utf8");

assert.ok(migration.includes("create table if not exists public.ils_storage_cleanup_queue"));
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
assert.ok(worker.includes("const allowedBuckets = new Set"));
assert.ok(worker.includes('part === ".."'));
assert.ok(migration.includes("claimed_at < now() - interval '10 minutes'"),
  "abandoned processing leases must be recoverable");
assert.ok(worker.includes("ils_claim_storage_cleanup"));
assert.ok(worker.includes("Worker configuration unavailable."));
assert.ok(!worker.includes("claimError.message") && !worker.includes("error.message"),
  "worker must not expose raw provider/database errors or object metadata");
assert.ok(worker.includes('status: terminal ? "needs_review" : "pending"'));
assert.ok(worker.includes("Number(item.attempts) >= 8"),
  "the eighth failed attempt must enter manual review");
assert.ok(worker.includes("Math.min(86400, 60 * (2 ** Math.min(Number(item.attempts), 10)))"),
  "retry delay must use capped exponential backoff");
assert.ok(worker.includes("next_attempt_at: new Date(Date.now() + delaySeconds * 1000).toISOString()"),
  "retry must not be immediately re-claimed");
assert.ok(worker.includes("storage.from(item.bucket_id).remove([item.object_path])"));
assert.ok(deletion.includes("storage cleanup has been queued"));
assert.ok(!deletion.includes("storage.from(bucket).remove"),
  "deletion handler must not perform a second non-durable cleanup attempt");
console.log("ADMIN_STORAGE_CLEANUP_RETRY_CONTRACT=PASS");
