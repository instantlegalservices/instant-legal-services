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
  message: "This legacy v4 endpoint uses the retired v1 claim protocol and @test.invalid identity contract. Use only the reviewed v7 TEST flow."
};

Deno.serve((req: Request) => {
  
  return new Response(JSON.stringify(payload), { status: 410, headers });
});
