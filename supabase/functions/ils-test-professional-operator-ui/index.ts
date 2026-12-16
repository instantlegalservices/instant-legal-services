import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const payload = {
  ok: false,
  error: "LEGACY_ENDPOINT_DEPRECATED",
  message: "This obsolete TEST professional operator UI depended on the retired public bootstrap configuration endpoint. Use the current TEST professional operator console instead."
};

Deno.serve((req: Request) => {
  if (req.method !== "GET") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
    });
  }
  return new Response(JSON.stringify(payload), {
    status: 410,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Access-Control-Allow-Origin": "*"
    }
  });
});
