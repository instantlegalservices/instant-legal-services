const assert = require("node:assert/strict");
const fs = require("node:fs");
const migration = fs.readFileSync("supabase/migrations/20261211130000_add_admin_storage_cleanup_retry_queue.sql", "utf8");
const worker = fs.readFileSync("supabase/functions/storage-cleanup-worker/index.ts", "utf8");
const deletion = fs.readFileSync("supabase/functions/admin-delete-data/index.ts", "utf8");

assert.match(migration, /create table if not exists public\\.ils_storage_cleanup_queue/);
assert.match(migration, /alter table public\\.ils_storage_cleanup_queue enable row level security/);
assert.match(migration, /for update skip locked/);
assert.match(migration, /ils_enqueue_storage_cleanup\\(v_storage,p_entity_type,p_entity_id,v_actor\\)/);
assert.match(migration, /on conflict\\(bucket_id,object_path\\) do update/);
assert.match(worker, /ils_claim_storage_cleanup/);
assert.match(worker, /status: terminal \\? "needs_review" : "pending"/);
assert.match(worker, /storage\\.from\\(item\\.bucket_id\\)\\.remove\\(\\[item\\.object_path\\]\\)/);
assert.match(deletion, /storage cleanup has been queued/);
assert.doesNotMatch(deletion, /storage\\.from\\(bucket\\)\\.remove/,
  "deletion handler must not perform a second non-durable cleanup attempt");
console.log("ADMIN_STORAGE_CLEANUP_RETRY_CONTRACT=PASS");
