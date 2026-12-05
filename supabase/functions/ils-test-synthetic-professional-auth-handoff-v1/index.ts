import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TEST_REF = "bgsbuepolooybdqrzmoa";
const PRODUCTION_REF = "odqebkdzkjfxzyzbrndt";
const SYNTHETIC_CODE = "TEST_PROFESSIONAL_A";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  },
});
const deny = (error: string, status = 403) => json({
  ok: false, gate: "HOLD", error, production_touch_detected: false,
}, status);

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return deny("METHOD_NOT_ALLOWED", 405);

  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  let projectRef = "";
  try { projectRef = new URL(url).hostname.split(".")[0]; } catch { /* fail closed */ }
  if (projectRef !== TEST_REF || projectRef === PRODUCTION_REF || !serviceKey) {
    return deny("TEST_PROJECT_REQUIRED", 500);
  }

  const authorization = req.headers.get("authorization") || "";
  if (!authorization.toLowerCase().startsWith("bearer ")) return deny("AUTH_REQUIRED", 401);

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data: authData, error: authError } = await admin.auth.getUser(authorization.slice(7).trim());
  if (authError || !authData.user) return deny("AUTH_REQUIRED", 401);

  const operatorUserId = authData.user.id;
  const { data: operator, error: operatorError } = await admin.rpc(
    "ils_test_get_provision_operator",
    { p_operator_user_id: operatorUserId },
  );
  const op = Array.isArray(operator) ? operator[0] : operator;
  if (operatorError || !op || op.role !== "TEST_PROVISION_OPERATOR" || op.active !== true) {
    return deny("TEST_PROVISION_OPERATOR_REQUIRED", 403);
  }

  const { data: mapping, error: mappingError } = await admin
    .from("ils_test_synthetic_professional_auth_provisioning")
    .select("id,auth_user_id,status")
    .eq("synthetic_code", SYNTHETIC_CODE)
    .maybeSingle();
  if (mappingError || !mapping || mapping.status !== "COMPLETED" || !mapping.auth_user_id) {
    return deny("PROFESSIONAL_AUTH_NOT_PROVISIONED", 409);
  }

  // Retire expired rows before checking the one-issued-per-mapping constraint.
  const { error: expireError } = await admin
    .from("ils_test_synthetic_professional_auth_handoffs")
    .update({ status: "EXPIRED" })
    .eq("professional_auth_provisioning_id", mapping.id)
    .eq("status", "ISSUED")
    .lte("expires_at", new Date().toISOString());
  if (expireError) return deny("EXPIRED_HANDOFF_RECONCILIATION_FAILED", 503);

  const { data: existing, error: existingError } = await admin
    .from("ils_test_synthetic_professional_auth_handoffs")
    .select("id,status,expires_at")
    .eq("professional_auth_provisioning_id", mapping.id)
    .eq("status", "ISSUED")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (existingError) return deny("ACTIVE_HANDOFF_LOOKUP_FAILED", 503);
  if (existing) {
    return json({
      ok: true, gate: "ALREADY_ISSUED", handoff_id: existing.id,
      status: "ISSUED", expires_at: existing.expires_at,
      production_touch_detected: false,
    }, 409);
  }

  const { data: authUser, error: userError } = await admin.auth.admin.getUserById(mapping.auth_user_id);
  if (userError || !authUser.user?.email) return deny("SYNTHETIC_USER_LOOKUP_FAILED", 503);

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: authUser.user.email,
  });
  const providerTokenHash = link?.properties?.hashed_token || "";
  if (linkError || !providerTokenHash) return deny("MAGICLINK_GENERATION_FAILED", 502);

  const handoffCode = crypto.randomUUID() + "." + crypto.randomUUID();
  const handoffCodeHash = await sha256Hex(handoffCode);
  const handoffId = crypto.randomUUID();
  const correlationId = crypto.randomUUID();
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + 5 * 60 * 1000);

  const { data: inserted, error: insertError } = await admin
    .from("ils_test_synthetic_professional_auth_handoffs")
    .insert({
      id: handoffId,
      professional_auth_provisioning_id: mapping.id,
      auth_user_id: mapping.auth_user_id,
      operator_user_id: operatorUserId,
      correlation_id: correlationId,
      status: "ISSUED",
      issued_at: issuedAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      handoff_code_hash: handoffCodeHash,
      provider_token_hash: providerTokenHash,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    return deny(insertError?.code === "23505" ? "ACTIVE_HANDOFF_ALREADY_EXISTS" : "HANDOFF_AUDIT_INSERT_FAILED", 409);
  }

  return json({
    ok: true,
    gate: "ISSUED",
    handoff_id: inserted.id,
    correlation_id: correlationId,
    expires_at: expiresAt.toISOString(),
    handoff_url:
      "https://" + TEST_REF +
      ".supabase.co/functions/v1/ils-test-synthetic-professional-auth-confirm-v1?handoff_id=" +
      encodeURIComponent(inserted.id) + "&code=" + encodeURIComponent(handoffCode),
    production_touch_detected: false,
  });
});
