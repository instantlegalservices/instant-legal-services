import assert from "node:assert/strict";
import { createStorageCleanupHandler } from "../supabase/functions/storage-cleanup-worker/handler.mjs";

const fixedNow = () => new Date("2026-12-22T00:00:00.000Z");
function makeAdmin(items, behavior = {}) {
  const updates = [];
  const removed = [];
  return {
    updates, removed,
    rpc: async () => ({ data: items, error: null }),
    storage: {
      from(bucket) {
        return {
          remove: async (paths) => {
            const path = paths[0];
            removed.push({ bucket, path });
            if (behavior.throwRemove?.has(path)) throw new Error("synthetic provider exception");
            if (behavior.returnRemoveError?.has(path)) return { error: new Error("synthetic provider failure") };
            return { error: null };
          }
        };
      }
    },
    from(table) {
      assert.equal(table, "ils_storage_cleanup_queue");
      return {
        update(payload) {
          return {
            eq: async (_column, id) => {
              updates.push({ id, payload });
              if (behavior.throwUpdate?.has(id)) throw new Error("synthetic queue update exception");
              return { error: null };
            }
          };
        }
      };
    }
  };
}
const request = () => new Request("https://local.test/cleanup", {
  method: "POST",
  headers: { authorization: "Bearer synthetic-worker-token" }
});
const items = [
  { id: "queue-throw", bucket_id: "client-matter-documents", object_path: "100/a.pdf", attempts: 1 },
  { id: "queue-next", bucket_id: "client-matter-documents", object_path: "100/b.pdf", attempts: 1 }
];

{
  const admin = makeAdmin(items, { throwRemove: new Set(["100/a.pdf"]) });
  const handler = createStorageCleanupHandler(admin, "synthetic-worker-token", fixedNow);
  const response = await handler(request());
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.claimed, 2);
  assert.deepEqual(body.results.map((item) => item.status), ["retry_scheduled", "completed"]);
  assert.equal(body.results[0].error, "STORAGE_REMOVE_FAILED");
  assert.equal(admin.updates[0].payload.status, "pending");
  assert.equal(admin.updates[0].payload.last_error, "STORAGE_REMOVE_FAILED");
  assert.equal(admin.updates[0].payload.next_attempt_at, "2026-12-22T00:02:00.000Z");
  assert.equal(admin.updates[1].payload.status, "completed");
  assert.equal(admin.removed.length, 2);
}

{
  const admin = makeAdmin(items, { throwUpdate: new Set(["queue-throw"]) });
  const handler = createStorageCleanupHandler(admin, "synthetic-worker-token", fixedNow);
  const response = await handler(request());
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.results.map((item) => item.status), ["processing", "completed"]);
  assert.equal(body.results[0].error, "WORKER_ITEM_FAILED");
  assert.equal(body.results[1].status, "completed");
  assert.equal(admin.removed.length, 2);
}



{
  const terminalItems = [
    { id: "queue-terminal", bucket_id: "client-matter-documents", object_path: "100/terminal.pdf", attempts: 8 }
  ];
  const admin = makeAdmin(terminalItems, { returnRemoveError: new Set(["100/terminal.pdf"]) });
  const handler = createStorageCleanupHandler(admin, "synthetic-worker-token", fixedNow);
  const response = await handler(request());
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.results[0].status, "needs_review");
  assert.equal(body.results[0].error, "STORAGE_REMOVE_FAILED");
  assert.equal(admin.updates[0].payload.status, "needs_review");
  assert.equal(admin.updates[0].payload.next_attempt_at, "2026-12-22T04:16:00.000Z");
}

{
  const unsafeItems = [
    { id: "queue-unsafe", bucket_id: "client-matter-documents", object_path: "100/../private.pdf", attempts: 1 },
    { id: "queue-safe-next", bucket_id: "client-matter-documents", object_path: "100/safe.pdf", attempts: 1 }
  ];
  const admin = makeAdmin(unsafeItems);
  const handler = createStorageCleanupHandler(admin, "synthetic-worker-token", fixedNow);
  const response = await handler(request());
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.results.map((item) => item.status), ["needs_review", "completed"]);
  assert.equal(body.results[0].error, "UNSAFE_STORAGE_PATH");
  assert.equal(admin.removed.length, 1);
  assert.equal(admin.removed[0].path, "100/safe.pdf");
}

console.log("STORAGE_CLEANUP_WORKER_ITEM_ISOLATION=PASS");
