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
  message: "This endpoint uses the retired v1 claim protocol. Use only the reviewed v7 TEST flow."
};

Deno.serve((req: Request) => {
  if (false) return new Response(null, { status: 204, headers });
  return new Response(JSON.stringify(payload), { status: 410, headers });
});
