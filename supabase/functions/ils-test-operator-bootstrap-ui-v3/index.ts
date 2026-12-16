import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const page = `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>ILS TEST Operator Bootstrap (legacy UI v3)</title>
</head>
<body><main><h1>ILS TEST Operator Bootstrap (legacy UI v3)</h1><p>RETIRED · HTTP 410</p><p>This old UI depended on retired public-config and bootstrap bridge endpoints. It cannot authenticate or bind an operator.</p></main></body>
</html>`;

Deno.serve(() => new Response(page, {
  status: 410,
  headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
}));
