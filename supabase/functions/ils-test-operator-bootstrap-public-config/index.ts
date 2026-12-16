import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const payload = {
  ok: false,
  error: "LEGACY_ENDPOINT_DEPRECATED",
  message: "The one-time TEST bootstrap UI is retired. Public bootstrap configuration is no longer served."
};

Deno.serve(() => new Response(JSON.stringify(payload), {
  status: 410,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*"
  }
}));
