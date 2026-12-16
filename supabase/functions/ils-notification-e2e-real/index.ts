import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const REF = "bgsbuepolooybdqrzmoa";
const SLUG = "ils-notification-e2e-real";
const VERSION = 3;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED", gate: "HOLD" }, 405);

  const authorization = req.headers.get("authorization") ?? "";
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!authorization || !url.includes(REF) || !serviceKey) {
    return json({ error: "AUTH_OR_CONFIG_REQUIRED", gate: "HOLD" }, 401);
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const token = authorization.replace(/^Bearer\s+/i, "");
  const { data: { user }, error } = await admin.auth.getUser(token);
  if (error || !user) return json({ error: "UNAUTHORIZED", gate: "HOLD" }, 401);

  const body = await req.json().catch(() => ({}));
  if (body.action !== "CAPTURE_REAL_NOTIFICATION_E2E_EVIDENCE") {
    return json({ error: "ACTION_REQUIRED", gate: "HOLD" }, 403);
  }

  // Fail closed: v2 selected a real complaint passport owned by the authenticated user
  // and inserted a trigger event against it, while labelling customer_data=false.
  // Until a dedicated synthetic notification source fixture is wired into ingress,
  // this harness must not write to real customer records or claim delivery evidence.
  return json({
    ok: false,
    gate: "HOLD",
    reason_code: "SYNTHETIC_NOTIFICATION_FIXTURE_REQUIRED",
    function_slug: SLUG,
    function_version: VERSION,
    authenticated: true,
    database_mutation: false,
    customer_data_touched: false,
    external_action: false,
    downstream_delivery_verified: false,
    next_requirement: "Provide a dedicated synthetic source fixture and a queue consumer test path before capturing notification E2E evidence.",
  }, 409);
});
