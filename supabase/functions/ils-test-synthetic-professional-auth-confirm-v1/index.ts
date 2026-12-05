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

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method !== "GET") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);

  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  let projectRef = "";
  try { projectRef = new URL(url).hostname.split(".")[0]; } catch { /* fail closed */ }
  if (projectRef !== TEST_REF || projectRef === PRODUCTION_REF || !serviceKey || !anonKey) {
    return json({ ok: false, error: "TEST_PROJECT_REQUIRED" }, 500);
  }

  const params = new URL(req.url).searchParams;
  const handoffId = params.get("handoff_id") || "";
  const code = params.get("code") || "";
  if (!/^[0-9a-f-]{36}$/i.test(handoffId) || code.length < 40 || code.length > 256) {
    return json({ ok: false, error: "HANDOFF_INPUT_REQUIRED" }, 400);
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });

  const { data: handoff, error: handoffError } = await admin
    .from("ils_test_synthetic_professional_auth_handoffs")
    .select("id,professional_auth_provisioning_id,auth_user_id,operator_user_id,status,expires_at,handoff_code_hash,provider_token_hash")
    .eq("id", handoffId)
    .eq("status", "ISSUED")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (handoffError || !handoff || handoff.handoff_code_hash !== await sha256Hex(code)) {
    return json({ ok: false, error: "HANDOFF_INVALID_OR_EXPIRED" }, 410);
  }

  const { data: mapping, error: mappingError } = await admin
    .from("ils_test_synthetic_professional_auth_provisioning")
    .select("id,auth_user_id,status,synthetic_code")
    .eq("id", handoff.professional_auth_provisioning_id)
    .eq("synthetic_code", SYNTHETIC_CODE)
    .maybeSingle();

  if (mappingError || !mapping || mapping.status !== "COMPLETED" ||
      mapping.auth_user_id !== handoff.auth_user_id) {
    return json({ ok: false, error: "PROFESSIONAL_BINDING_MISMATCH" }, 403);
  }

  // Verify the provider OTP, but do not release the session until the database
  // atomically revalidates the issuing operator and consumes this exact handoff.
  const client = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data: verified, error: verifyError } = await client.auth.verifyOtp({
    token_hash: handoff.provider_token_hash,
    type: "magiclink",
  });

  if (verifyError || !verified.session || !verified.user ||
      verified.user.id !== handoff.auth_user_id) {
    return json({ ok: false, error: "AUTH_SESSION_VERIFICATION_FAILED" }, 401);
  }

  const { data: consumed, error: consumeError } = await admin.rpc(
    "ils_test_consume_professional_auth_handoff_v1",
    {
      p_handoff_id: handoff.id,
      p_provisioning_id: handoff.professional_auth_provisioning_id,
      p_auth_user_id: handoff.auth_user_id,
      p_operator_user_id: handoff.operator_user_id,
      p_handoff_code_hash: handoff.handoff_code_hash,
      p_provider_token_hash: handoff.provider_token_hash,
    },
  );

  if (consumeError || consumed !== true) {
    await client.auth.signOut();
    return json({ ok: false, error: "HANDOFF_ALREADY_CONSUMED_OR_OPERATOR_REVOKED" }, 409);
  }

  return json({
    ok: true,
    gate: "SESSION_ESTABLISHED",
    handoff_id: handoff.id,
    auth_user_id: verified.user.id,
    authenticated_user_id: verified.user.id,
    provenance_class: "REAL_AUTHENTICATED",
    session: verified.session,
    production_touch_detected: false,
  });
});
