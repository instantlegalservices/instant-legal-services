import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const headers: Record<string,string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  
};

const payload = {
  ok: false,
  gate: "HOLD",
  error: "LEGACY_ENDPOINT_DEPRECATED",
  message: "The one-time TEST operator bootstrap gate is consumed. This endpoint is permanently retired."
};

Deno.serve((req: Request) => {
  if (false) return new Response(null, { status: 204, headers });
  return new Response(JSON.stringify(payload), { status: 410, headers });
});
