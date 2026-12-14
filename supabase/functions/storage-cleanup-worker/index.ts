import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createStorageCleanupHandler } from "./handler.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const INVOCATION_TOKEN = Deno.env.get("ILS_STORAGE_CLEANUP_WORKER_TOKEN") || "";
const admin = SUPABASE_URL && SERVICE_ROLE
  ? createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

Deno.serve(createStorageCleanupHandler(admin, INVOCATION_TOKEN));
