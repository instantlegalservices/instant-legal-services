import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const headers: Record<string,string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": "https://instantlegalservices.in",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const payload = {
  ok: false,
  gate: "HOLD",
  error: "LEGACY_ENDPOINT_DEPRECATED",
  message: "The legacy bootstrap UI bridge is retired. No upstream bootstrap call is made."
};

Deno.serve((req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  return new Response(JSON.stringify(payload), { status: 410, headers });
});
