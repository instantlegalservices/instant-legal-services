"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");

const admin = fs.readFileSync("admin.html", "utf8");
const migration = fs.readFileSync(
  "supabase/migrations/20261215140719_admin_advocate_stats_count_rpc.sql",
  "utf8"
);

assert.ok(
  admin.includes('sb.rpc("ils_admin_count_advocate_registrations")'),
  "Admin dashboard must use the protected count RPC"
);
assert.ok(
  !/countTable\(["']advocate_registrations["']\)/.test(admin),
  "Admin dashboard must not SELECT * from the protected registrations table"
);
assert.ok(migration.includes("RETURNS bigint"));
assert.ok(migration.includes("SECURITY DEFINER"));
assert.ok(migration.includes("SET search_path = public, pg_temp"));
assert.ok(migration.includes("WHERE public.ils_is_admin()"));
assert.ok(migration.includes("REVOKE ALL ON FUNCTION public.ils_admin_count_advocate_registrations() FROM PUBLIC, anon"));
assert.ok(migration.includes("GRANT EXECUTE ON FUNCTION public.ils_admin_count_advocate_registrations() TO authenticated"));
assert.ok(migration.includes("has_function_privilege('anon'"));
assert.ok(migration.includes("prosecdef = true"));

console.log("PASS: Admin advocate statistics use a private-field-safe, admin-guarded count RPC.");
