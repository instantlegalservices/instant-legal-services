import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const headers: Record<string,string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const payload = {
  ok: false,
  gate: "HOLD",
  error: "LEGACY_ENDPOINT_DEPRECATED",
  message: "This legacy preparation endpoint is retired. Use only the reviewed prep-v2 and v7 TEST flow."
};

Deno.serve((req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  return new Response(JSON.stringify(payload), { status: 410, headers });
});
