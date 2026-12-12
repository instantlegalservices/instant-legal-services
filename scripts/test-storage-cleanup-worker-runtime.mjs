import test from "node:test";
import assert from "node:assert/strict";
import { createStorageCleanupHandler } from "../supabase/functions/storage-cleanup-worker/handler.mjs";

const TOKEN = "test-service-role-only";
const fixedNow = new Date("2026-12-12T12:00:00.000Z");

function setup({ items = [], removeError = null, claimError = null, updateError = null } = {}) {
  const state = { updates: [], removes: [] };
  const admin = {
    rpc: async (name, args) => {
      assert.equal(name, "ils_claim_storage_cleanup");
      assert.deepEqual(args, { p_limit: 50 });
      return { data: items, error: claimError };
    },
    from: (table) => ({
      update: (payload) => ({
        eq: async (column, id) => {
          assert.equal(table, "ils_storage_cleanup_queue");
          assert.equal(column, "id");
          state.updates.push({ id, payload });
          return { error: updateError };
        }
      })
    }),
    storage: {
      from: (bucket) => ({
        remove: async (paths) => {
          state.removes.push({ bucket, paths });
          return { error: removeError };
        }
      })
    }
  };
  const handler = createStorageCleanupHandler(admin, TOKEN, () => new Date(fixedNow));
  return { handler, state };
}

async function invoke(handler, { method = "POST", token = TOKEN } = {}) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  return handler(new Request("https://worker.test/run", { method, headers }));
}

test("rejects non-POST and non-service-role invocation before claiming", async () => {
  const { handler } = setup();
  assert.equal((await invoke(handler, { method: "GET" })).status, 405);
  assert.equal((await invoke(handler, { token: "wrong-token" })).status, 401);
  assert.equal((await invoke(handler, { token: "" })).status, 401);
});

test("successful Storage removal marks the queue item completed", async () => {
  const { handler, state } = setup({ items: [{ id: "q1", bucket_id: "payment-proofs", object_path: "synthetic/test.pdf", attempts: 1 }] });
  const response = await invoke(handler);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.results[0].status, "completed");
  assert.deepEqual(state.removes, [{ bucket: "payment-proofs", paths: ["synthetic/test.pdf"] }]);
  assert.equal(state.updates[0].payload.status, "completed");
  assert.equal(state.updates[0].payload.completed_at, fixedNow.toISOString());
});

test("Storage failure schedules capped exponential retry without leaking provider errors", async () => {
  const { handler, state } = setup({
    items: [{ id: "q2", bucket_id: "client-matter-documents", object_path: "synthetic/doc.pdf", attempts: 1 }],
    removeError: { message: "private provider detail" }
  });
  const body = await (await invoke(handler)).json();
  assert.equal(body.results[0].status, "retry_scheduled");
  assert.equal(body.results[0].error, "STORAGE_REMOVE_FAILED");
  assert.equal(JSON.stringify(body).includes("private provider detail"), false);
  assert.equal(state.updates[0].payload.status, "pending");
  assert.equal(state.updates[0].payload.next_attempt_at, "2026-12-12T12:02:00.000Z");
});

test("eighth failed attempt is quarantined for manual review", async () => {
  const { handler, state } = setup({
    items: [{ id: "q3", bucket_id: "advocate-photo-pending", object_path: "synthetic/photo.png", attempts: 8 }],
    removeError: { message: "provider failure" }
  });
  const body = await (await invoke(handler)).json();
  assert.equal(body.results[0].status, "needs_review");
  assert.equal(state.updates[0].payload.status, "needs_review");
  assert.equal(state.updates[0].payload.next_attempt_at, "2026-12-12T12:16:00.000Z");
});

test("unsafe bucket and traversal paths never call Storage remove", async () => {
  const { handler, state } = setup({
    items: [
      { id: "q4", bucket_id: "unknown-bucket", object_path: "safe/file", attempts: 1 },
      { id: "q5", bucket_id: "payment-proofs", object_path: "safe/../private", attempts: 1 },
      { id: "q6", bucket_id: "payment-proofs", object_path: "/absolute/file", attempts: 1 }
    ]
  });
  const body = await (await invoke(handler)).json();
  assert.equal(body.results.length, 3);
  assert.ok(body.results.every((result) => result.status === "needs_review"));
  assert.equal(state.removes.length, 0);
  assert.equal(state.updates.length, 3);
});

test("claim errors return a sanitized failure", async () => {
  const { handler } = setup({ claimError: { message: "sensitive database detail" } });
  const response = await invoke(handler);
  const body = await response.json();
  assert.equal(response.status, 500);
  assert.equal(body.error, "QUEUE_CLAIM_FAILED");
  assert.equal(JSON.stringify(body).includes("sensitive database detail"), false);
});

test("queue update failure leaves the item processing for lease recovery", async () => {
  const { handler } = setup({
    items: [{ id: "q7", bucket_id: "payment-proofs", object_path: "synthetic/file", attempts: 1 }],
    updateError: { message: "db unavailable" }
  });
  const body = await (await invoke(handler)).json();
  assert.equal(body.results[0].status, "processing");
  assert.equal(body.results[0].error, "QUEUE_UPDATE_FAILED");
});
