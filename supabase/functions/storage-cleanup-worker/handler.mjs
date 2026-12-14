export function createStorageCleanupHandler(admin, invocationToken, now = () => new Date()) {
  function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }

  return async (req) => {
    if (req.method !== "POST") return json({ ok: false, message: "POST required" }, 405);
    if (!admin || !invocationToken) return json({ ok: false, message: "Worker configuration unavailable." }, 500);
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token || token !== invocationToken) return json({ ok: false, message: "Worker invocation token required." }, 401);

    const { data: claimed, error: claimError } = await admin.rpc("ils_claim_storage_cleanup", { p_limit: 50 });
    if (claimError) return json({ ok: false, error: "QUEUE_CLAIM_FAILED" }, 500);

    const results = [];
    const allowedBuckets = new Set(["advocate-photo-pending", "payment-proofs", "client-matter-documents"]);
    for (const item of claimed || []) {
      if (!allowedBuckets.has(item.bucket_id) || !item.object_path || item.object_path.startsWith("/") ||
          item.object_path.endsWith("/") ||
          item.object_path.split("/").some((part) => !part || part === "." || part === "..")) {
        const update = await admin.from("ils_storage_cleanup_queue").update({
          status: "needs_review",
          last_error: "Rejected unsafe bucket or object path.",
          updated_at: now().toISOString()
        }).eq("id", item.id);
        results.push({
          id: item.id, ok: false,
          status: update.error ? "processing" : "needs_review",
          error: update.error ? "QUEUE_UPDATE_FAILED" : "UNSAFE_STORAGE_PATH"
        });
        continue;
      }

      const { error } = await admin.storage.from(item.bucket_id).remove([item.object_path]);
      if (!error) {
        const update = await admin.from("ils_storage_cleanup_queue").update({
          status: "completed",
          completed_at: now().toISOString(),
          last_error: null,
          updated_at: now().toISOString()
        }).eq("id", item.id);
        results.push({
          id: item.id, ok: !update.error,
          status: update.error ? "processing" : "completed",
          error: update.error ? "QUEUE_UPDATE_FAILED" : null
        });
      } else {
        const terminal = Number(item.attempts) >= 8;
        const delaySeconds = Math.min(86400, 60 * (2 ** Math.min(Number(item.attempts), 10)));
        const update = await admin.from("ils_storage_cleanup_queue").update({
          status: terminal ? "needs_review" : "pending",
          next_attempt_at: new Date(now().getTime() + delaySeconds * 1000).toISOString(),
          last_error: "STORAGE_REMOVE_FAILED",
          updated_at: now().toISOString()
        }).eq("id", item.id);
        results.push({
          id: item.id, ok: false,
          status: update.error ? "processing" : (terminal ? "needs_review" : "retry_scheduled"),
          error: update.error ? "QUEUE_UPDATE_FAILED" : "STORAGE_REMOVE_FAILED"
        });
      }
    }
    return json({ ok: true, claimed: (claimed || []).length, results });
  };
}
