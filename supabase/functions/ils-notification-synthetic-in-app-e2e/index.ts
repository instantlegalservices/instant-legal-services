import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const REF = "bgsbuepolooybdqrzmoa";
const SYNTHETIC_USER_ID = "82de1b27-5939-4f9e-bdce-313ed59ee7b1";
const SLUG = "ils-notification-synthetic-in-app-e2e";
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
  let projectHost = "";
  try { projectHost = new URL(url).hostname; } catch {}
  if (!authorization || !serviceKey || projectHost !== REF + ".supabase.co") {
    return json({ error: "EXACT_TEST_PROJECT_AND_AUTH_REQUIRED", gate: "HOLD" }, 401);
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const token = authorization.replace(/^Bearer\s+/i, "");
  const { data: { user }, error: authError } = await admin.auth.getUser(token);
  if (authError || !user) return json({ error: "UNAUTHORIZED", gate: "HOLD" }, 401);
  if (
    user.id !== SYNTHETIC_USER_ID ||
    user.user_metadata?.ils_test_synthetic !== true ||
    !user.email_confirmed_at
  ) {
    return json({ error: "DEDICATED_TEST_SYNTHETIC_USER_REQUIRED", gate: "HOLD" }, 403);
  }

  const body = await req.json().catch(() => ({}));
  if (body.action !== "VERIFY_SYNTHETIC_IN_APP_NOTIFICATION_E2E") {
    return json({ error: "ACTION_NOT_ALLOWED", gate: "HOLD" }, 403);
  }
  const correlation = typeof body.correlation_id === "string" ? body.correlation_id.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(correlation)) {
    return json({ error: "VALID_HANDOFF_CORRELATION_REQUIRED", gate: "HOLD" }, 400);
  }

  const { data: handoff, error: handoffError } = await admin
    .from("ils_test_synthetic_auth_handoffs")
    .select("id,status,correlation_id,issued_at,expires_at,consumed_at,provider_token_hash")
    .eq("synthetic_user_id", SYNTHETIC_USER_ID)
    .eq("correlation_id", correlation)
    .eq("status", "CONSUMED")
    .not("consumed_at", "is", null)
    .maybeSingle();
  if (
    handoffError || !handoff ||
    Date.parse(handoff.consumed_at) < Date.parse(handoff.issued_at) ||
    Date.parse(handoff.consumed_at) > Date.parse(handoff.expires_at) ||
    !/^[0-9a-f]{64}$/.test(handoff.provider_token_hash ?? "")
  ) {
    return json({ error: "CONSUMED_TOKEN_BOUND_TEST_HANDOFF_REQUIRED", gate: "HOLD" }, 403);
  }

  const { data: preflight, error: preflightError } = await admin
    .from("ils_notification_e2e_preflight")
    .select("status,synthetic_only,real_external_delivery_allowed,real_recipient_data_allowed,real_message_send_allowed,customer_data_allowed,external_provider_invocation_allowed")
    .eq("path_code", "NOTIFICATION_E2E")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (
    preflightError || !preflight || preflight.status !== "READY" ||
    preflight.synthetic_only !== true ||
    preflight.real_external_delivery_allowed !== false ||
    preflight.real_recipient_data_allowed !== false ||
    preflight.real_message_send_allowed !== false ||
    preflight.customer_data_allowed !== false ||
    preflight.external_provider_invocation_allowed !== false
  ) {
    return json({ error: "SYNTHETIC_ONLY_NOTIFICATION_PREFLIGHT_REQUIRED", gate: "HOLD" }, 503);
  }

  const { data: template, error: templateError } = await admin
    .from("ils_notification_templates")
    .select("template_code")
    .eq("event_code", "STATUS_REMINDER")
    .eq("channel", "IN_APP")
    .eq("active", true)
    .order("priority", { ascending: true })
    .order("template_code", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (templateError || !template) {
    return json({ error: "ACTIVE_SYNTHETIC_IN_APP_TEMPLATE_REQUIRED", gate: "HOLD" }, 503);
  }

  // The database ingress is restricted to the fixed TEST actor and synthetic source event.
  // It only creates an IN_APP projection; it never calls an external delivery provider.
  const idempotencyKey = "ils-test-notification-e2e-" + correlation;
  const { data: ingress, error: ingressError } = await admin.rpc(
    "ils_notification_synthetic_ingress_v1",
    { p_idempotency_key: idempotencyKey },
  );
  if (ingressError || !ingress) {
    return json({ error: "SYNTHETIC_NOTIFICATION_INGRESS_FAILED", gate: "HOLD" }, 500);
  }

  const consumer = ingress.consumer_result;
  const eventId = ingress.event_id;
  const projectionId = consumer?.projection_id;
  if (
    ingress.status !== "SYNTHETIC_CHAIN_PROCESSED" ||
    ingress.external_message_sent !== false ||
    ingress.real_recipient_data_used !== false ||
    ingress.genuine_release_evidence !== false ||
    consumer?.status !== "SYNTHETIC_READY" ||
    consumer?.synthetic_user_id !== SYNTHETIC_USER_ID ||
    consumer?.template_selected !== true ||
    consumer?.template_code !== template.template_code ||
    consumer?.external_message_sent !== false ||
    consumer?.real_recipient_data_used !== false ||
    consumer?.genuine_release_evidence !== false ||
    typeof eventId !== "string" || typeof projectionId !== "string"
  ) {
    return json({ error: "SYNTHETIC_NOTIFICATION_CONSUMER_RESULT_INVALID", gate: "HOLD" }, 500);
  }

  const [eventResult, projectionResult] = await Promise.all([
    admin.from("ils_notification_synthetic_event_log_v1")
      .select("event_id,event_code,source_type,recipient_user_id,idempotency_key,correlation_id,payload")
      .eq("event_id", eventId)
      .maybeSingle(),
    admin.from("ils_notification_customer_projection")
      .select("id,user_id,source_event_code,notification_event_code,channel,status,dedupe_key,delivered_at")
      .eq("id", projectionId)
      .eq("user_id", SYNTHETIC_USER_ID)
      .eq("channel", "IN_APP")
      .eq("status", "SYNTHETIC_READY")
      .eq("dedupe_key", "ils-test-notification-event-v1:" + eventId)
      .is("delivered_at", null)
      .maybeSingle(),
  ]);
  const event = eventResult.data;
  const projection = projectionResult.data;
  if (
    eventResult.error || projectionResult.error ||
    !event || !projection ||
    event.event_code !== "STATUS_REMINDER" ||
    event.source_type !== "TEST_SYNTHETIC_ONLY" ||
    event.recipient_user_id !== SYNTHETIC_USER_ID ||
    event.idempotency_key !== idempotencyKey ||
    event.payload?.synthetic !== true ||
    projection.source_event_code !== "TEST_SYNTHETIC_EVENT" ||
    projection.notification_event_code !== "STATUS_REMINDER"
  ) {
    return json({ error: "SYNTHETIC_IN_APP_PROJECTION_VERIFICATION_FAILED", gate: "HOLD" }, 500);
  }

  return json({
    ok: true,
    function_slug: SLUG,
    authenticated: true,
    handoff_correlation_id: correlation,
    synthetic_event_id: eventId,
    source_event_correlation_id: event.correlation_id,
    projection_id: projection.id,
    template_code: consumer.template_code,
    synthetic_in_app_projection_ready: true,
    projection_status: "SYNTHETIC_READY",
    in_app_delivery_verified: false,
    external_delivery_verified: false,
    external_message_sent: false,
    external_provider_invoked: false,
    customer_data_touched: false,
    synthetic_fixture_write: true,
    canonical_evidence_created: false,
    release_evidence: false,
    gate: "HOLD",
  });
});
