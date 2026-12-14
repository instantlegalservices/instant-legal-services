import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const invocationToken = process.env.ILS_STORAGE_CLEANUP_WORKER_TOKEN;
const workerUrl = process.env.STORAGE_WORKER_URL;
const databaseUrl = process.env.DATABASE_URL;
for (const [name, value] of Object.entries({ SUPABASE_URL:url, SUPABASE_SERVICE_ROLE_KEY:key, ILS_STORAGE_CLEANUP_WORKER_TOKEN:invocationToken, STORAGE_WORKER_URL:workerUrl, DATABASE_URL:databaseUrl })) {
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
}

function sql(query) {
  const result = spawnSync("psql", [databaseUrl, "-v", "ON_ERROR_STOP=1", "-X", "-tA", "-c", query], { encoding:"utf8" });
  if (result.status !== 0) throw new Error(`psql failed: ${result.stderr || result.stdout}`);
  return result.stdout.trim();
}
async function api(path, options = {}) {
  return fetch(`${url}${path}`, {
    ...options,
    headers: {
      apikey:key,
      authorization:`Bearer ${key}`,
      ...(options.body && typeof options.body === "string" ? { "content-type":"application/json" } : {}),
      ...(options.headers || {})
    }
  });
}
async function enqueue(bucket, path, attempts = 0) {
  const id = sql(`insert into public.ils_storage_cleanup_queue(bucket_id,object_path,entity_type,entity_id,attempts)
    values ('${bucket}','${path}','order','synthetic-runtime',${attempts}) returning id;`);
  assert.ok(id, "queue fixture insert must return an id");
  return id;
}
async function invokeWorker(expectedStatus) {
  console.log(`WORKER_INVOKE_START expected=${expectedStatus}`);
  const response = await fetch(workerUrl, {
    method:"POST",
    headers:{ authorization:`Bearer ${invocationToken}`, apikey:key, "content-type":"application/json" },
    body:"{}"
  });
  const rawBody = await response.text();
  let body;
  try { body = JSON.parse(rawBody); } catch { throw new Error(`worker returned non-JSON HTTP ${response.status}: ${rawBody.slice(0,2000)}`); }
  console.log(`WORKER_INVOKE_RESPONSE status=${response.status} body=${JSON.stringify(body)}`);
  assert.equal(response.status, 200, "worker invocation must return HTTP 200");
  assert.ok(body.results.some(item => item.status === expectedStatus), `worker result must include ${expectedStatus}: ${JSON.stringify(body)}`);
  return body;
}

try {
  // The SQL fixture file has already exercised migration and queue lifecycle semantics.
  // Clear only synthetic rows in this disposable local database before API-level tests.
  console.log("RUNTIME_STAGE=clear_fixture_queue");
  sql("delete from public.ils_storage_cleanup_queue;");

  console.log("RUNTIME_STAGE=create_private_bucket");
  const bucketCreate = await api("/storage/v1/bucket", {
    method:"POST",
    body:JSON.stringify({ id:"payment-proofs", name:"payment-proofs", public:false })
  });
  assert.ok(bucketCreate.ok, `create synthetic private bucket failed: ${bucketCreate.status} ${await bucketCreate.text()}`);

  console.log("RUNTIME_STAGE=upload_synthetic_object");
  const objectPath = "synthetic/runtime-worker/success.txt";
  const upload = await api(`/storage/v1/object/payment-proofs/${objectPath}`, {
    method:"POST",
    headers:{ "content-type":"text/plain", "x-upsert":"true" },
    body:"ILS synthetic storage cleanup runtime test"
  });
  assert.ok(upload.ok, `upload synthetic object failed: ${upload.status} ${await upload.text()}`);

  console.log("RUNTIME_STAGE=enqueue_success_cleanup");
  await enqueue("payment-proofs", objectPath);
  await invokeWorker("completed");

  console.log("RUNTIME_STAGE=verify_object_removed");
  const listing = await api("/storage/v1/object/list/payment-proofs", {
    method:"POST",
    body:JSON.stringify({ prefix:"synthetic/runtime-worker", limit:100, offset:0, sortBy:{ column:"name", order:"asc" } })
  });
  if (!listing.ok) throw new Error(`list Storage objects failed: ${listing.status} ${await listing.text()}`);
  const remainingObjects = await listing.json();
  assert.ok(!remainingObjects.some(item => item.name === "success.txt"), "success path must delete the real Storage object through Storage API");

  console.log("RUNTIME_STAGE=verify_retry_backoff");
  const retryPath = "synthetic/runtime-worker/forced-storage-failure.txt";
  await enqueue("client-matter-documents", retryPath);
  await invokeWorker("retry_scheduled");
  const retryRow = JSON.parse(sql(`select row_to_json(q)::text from public.ils_storage_cleanup_queue q where object_path='${retryPath}';`));
  assert.equal(retryRow.status, "pending");
  assert.equal(retryRow.attempts, 1);
  assert.ok(new Date(retryRow.next_attempt_at).getTime() > Date.now(), "retry must be scheduled in the future");

  console.log("RUNTIME_STAGE=verify_eighth_attempt_quarantine");
  // Force the same synthetic missing-bucket failure at attempt eight.
  sql(`update public.ils_storage_cleanup_queue set attempts=7,next_attempt_at=now() where object_path='${retryPath}';`);
  await invokeWorker("needs_review");
  const reviewRow = JSON.parse(sql(`select row_to_json(q)::text from public.ils_storage_cleanup_queue q where object_path='${retryPath}';`));
  assert.equal(reviewRow.status, "needs_review");
  assert.equal(reviewRow.attempts, 8);

  console.log("SUPABASE_STORAGE_WORKER_RUNTIME=PASS");
  console.log("Verified real Storage API deletion, real API failure retry/backoff, and eighth-attempt needs_review quarantine.");
} finally {
  // Best-effort cleanup of the synthetic bucket only; the entire Supabase stack is disposable.
  await api("/storage/v1/bucket/payment-proofs", { method:"DELETE" }).catch(() => {});
}
