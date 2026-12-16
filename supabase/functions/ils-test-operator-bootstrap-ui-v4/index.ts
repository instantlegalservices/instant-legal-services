import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const html = `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ILS TEST Operator Bootstrap</title></head><body><main><h1>ILS TEST Operator Bootstrap</h1><p>Retired — HTTP 410. This diagnostic page cannot authenticate users or perform operator bootstrap.</p></main></body></html>`;
Deno.serve(() => new Response(html, { status: 410, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }));
