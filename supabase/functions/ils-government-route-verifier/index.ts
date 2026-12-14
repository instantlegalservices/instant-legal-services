import { createClient } from "npm:@supabase/supabase-js@2";
import jurisdiction from "./jurisdiction.cjs";
const { evaluateGeography, hasAuthorityEvidence, hostMatchesDomain } = jurisdiction;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const ALLOWED_HOSTS = new Set([
  "gst.gov.in", "tutorial.gst.gov.in", "echallan.parivahan.nic.in",
  "crsorgi.gov.in", "edistrict.up.gov.in", "bareilly.nic.in"
]);
const HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST,OPTIONS",
  "access-control-allow-headers": "authorization,x-client-info,apikey,content-type",
  "cache-control": "no-store"
};
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { ...HEADERS, "content-type": "application/json" } });

function parseOfficialUrl(value: string, expectedDomain?: string): URL | null {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
    const host = u.hostname.toLowerCase();
    if (![...ALLOWED_HOSTS].some(allowed => hostMatchesDomain(host, allowed))) return null;
    if (expectedDomain && !hostMatchesDomain(host, expectedDomain)) return null;
    return u;
  } catch { return null; }
}

async function readBounded(response: Response, maxBytes = 512 * 1024): Promise<string> {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error("response_too_large");
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      total += item.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("response_too_large");
      }
      chunks.push(item.value);
    }
  } finally { try { reader.releaseLock(); } catch {} }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder("utf-8", { fatal: false }).decode(all);
}

async function fetchOfficialPage(start: URL) {
  let current = start;
  const chain: string[] = [];
  for (let hop = 0; hop <= 4; hop++) {
    if (current.hostname.toLowerCase() !== start.hostname.toLowerCase() ||
        !parseOfficialUrl(current.toString(), start.hostname)) throw new Error("redirect_host_not_allowed");
    const response = await fetch(current.toString(), {
      method: "GET", redirect: "manual", signal: AbortSignal.timeout(9000),
      headers: { "user-agent": "ILS-Government-Route-Verifier/2.0", "accept": "text/html,application/xhtml+xml" }
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || hop === 4) throw new Error("redirect_limit_or_missing_location");
      const next = new URL(location, current);
      if (next.hostname.toLowerCase() !== start.hostname.toLowerCase()) throw new Error("cross_host_redirect_blocked");
      chain.push(next.toString());
      current = next;
      continue;
    }
    const contentType = response.headers.get("content-type") || "";
    let html = "";
    if (/text\/html|application\/xhtml/i.test(contentType)) html = await readBounded(response);
    else await response.body?.cancel();
    return { status: response.status, finalUrl: current.toString(), chain, contentType, html };
  }
  throw new Error("redirect_limit");
}

function pageText(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " ").toLowerCase();
}
function pageTitle(html: string) {
  return (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "")
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240);
}
function identityTerms(routeCode: string): string[][] {
  const code = routeCode.toUpperCase();
  if (code.includes("GST_REGISTRATION")) return [["gst"], ["registration"]];
  if (code.includes("GST_REFUND")) return [["refund"]];
  if (code.includes("GST_NOTICE")) return [["demand", "notice"]];
  if (code.includes("GST_PAYMENT")) return [["challan", "payment"]];
  if (code.includes("GST_RETURN")) return [["return"]];
  if (code.includes("GST_ITC")) return [["itc", "input tax credit"]];
  if (code.includes("GST_GRIEVANCE")) return [["grievance"]];
  if (code.includes("ECHALLAN")) return [["challan"]];
  if (code.includes("BIRTH")) return [["birth"]];
  if (code.includes("DEATH")) return [["death"]];
  if (code.includes("CASTE")) return [["caste"]];
  if (code.includes("DOMICILE")) return [["domicile", "residence"]];
  if (code.includes("INCOME")) return [["income"]];
  if (code.includes("CERT-VERIFY")) return [["certificate"], ["verification", "verify"]];
  return [];
}
function hasServiceIdentity(routeCode: string, content: string) {
  const terms = identityTerms(routeCode);
  return terms.length > 0 && terms.every(group => group.some(term => content.includes(term)));
}
function relationOne(value: any) {
  return Array.isArray(value) ? (value[0] || null) : (value || null);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
  if (req.method !== "POST") return json({ ok: false, code: "METHOD_NOT_ALLOWED" }, 405);
  const bearer = req.headers.get("authorization") || "";
  const token = bearer.replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ ok: false, code: "AUTH_REQUIRED" }, 401);
  if (!SUPABASE_URL || !SERVICE_KEY || !ANON_KEY) return json({ ok: false, code: "SERVER_CONFIG_MISSING" }, 503);

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return json({ ok: false, code: "INVALID_SESSION" }, 401);
  const uid = authData.user.id;
  const { data: adminRow, error: adminError } = await admin.from("ils_admin_users")
    .select("user_id").eq("user_id", uid).maybeSingle();
  if (adminError || !adminRow) return json({ ok: false, code: "ADMIN_REQUIRED" }, 403);

  // Do not bypass the verifier role or write snapshots with the service role.
  const { data: verifier, error: verifierError } = await admin.from("gov_verifiers")
    .select("status").eq("user_id", uid).maybeSingle();
  if (verifierError) return json({ ok: false, code: "VERIFIER_LOOKUP_FAILED" }, 503);
  if (verifier?.status !== "ACTIVE") {
    return json({ ok: false, code: "VERIFIER_REQUIRED", message: "An ACTIVE Government Route Verifier assignment is required. No route was fetched or changed." }, 403);
  }

  let body: any = {};
  try { body = await req.json(); } catch { return json({ ok: false, code: "INVALID_JSON" }, 400); }
  const requested = Array.isArray(body.service_codes)
    ? [...new Set(body.service_codes.map((v: unknown) => String(v).trim()).filter(Boolean))].slice(0, 30)
    : [];
  let query = admin.from("gov_service_routes")
    .select("id,route_code,route_level,official_domain,official_service_url,official_source_url,state_id,district_id,authority_id,route_status,service:gov_service_passports!inner(service_code,service_name,state_id,district_id,tehsil_id,authority_id,state:gov_states(state_name),district:gov_districts(district_name),tehsil:gov_tehsils(tehsil_name),authority:gov_authorities(authority_name)),state:gov_states(state_name),district:gov_districts(district_name),authority:gov_authorities(authority_name)")
    .eq("route_status", "REVIEW").order("priority", { ascending: true });
  if (requested.length) query = query.in("route_code", requested);
  const { data: routes, error: routeError } = await query;
  if (routeError) return json({ ok: false, code: "ROUTE_QUERY_FAILED" }, 503);

  const authenticated = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const results: any[] = [];
  for (const route of routes || []) {
    const started = Date.now();
    const serviceUrl = parseOfficialUrl(route.official_service_url || "", route.official_domain || "");
    const sourceUrl = parseOfficialUrl(route.official_source_url || "");
    if (!serviceUrl || !sourceUrl) {
      results.push({ route_code: route.route_code, result: "HOLD", failure: "official_or_source_url_not_allowlisted" });
      continue;
    }
    try {
      const page = await fetchOfficialPage(serviceUrl);
      const source = await fetchOfficialPage(sourceUrl);
      const content = pageText(page.html);
      const title = pageTitle(page.html);
      const httpOk = page.status >= 200 && page.status < 300;
      const domainOk = hostMatchesDomain(new URL(page.finalUrl).hostname, route.official_domain);
      const httpsOk = new URL(page.finalUrl).protocol === "https:";
      const serviceIdentity = hasServiceIdentity(route.route_code, (title + " " + content).toLowerCase());
      const sourceContent = pageText(source.html);
      const sourceIdentity = hasServiceIdentity(route.route_code, (pageTitle(source.html) + " " + sourceContent).toLowerCase());
      const sourceOk = source.status >= 200 && source.status < 300 && sourceIdentity;
      const serviceMeta = relationOne(route.service);
      const stateMeta = relationOne(route.state);
      const districtMeta = relationOne(route.district);
      const authorityMeta = relationOne(route.authority);
      const serviceState = relationOne(serviceMeta?.state);
      const serviceDistrict = relationOne(serviceMeta?.district);
      const serviceTehsil = relationOne(serviceMeta?.tehsil);
      const stateName = stateMeta?.state_name || serviceState?.state_name || "";
      const districtName = districtMeta?.district_name || serviceDistrict?.district_name || "";
      const tehsilName = serviceTehsil?.tehsil_name || "";
      const authorityName = authorityMeta?.authority_name || relationOne(serviceMeta?.authority)?.authority_name || "";
      const geography = evaluateGeography(route.route_level, stateName, districtName, tehsilName, content + " " + sourceContent, authorityName);
      const geographyMatch = geography.match;
      const authorityRequired = route.route_level === "AUTHORITY" || Boolean(authorityName);
      const authorityMatch = authorityRequired ? hasAuthorityEvidence(authorityName, content, sourceContent) : true;
      const pass = httpOk && domainOk && httpsOk && serviceIdentity && sourceOk && geographyMatch && authorityMatch;
      const result = pass ? "PASS" : (httpOk ? "UNCERTAIN" : "FAIL");
      const sourceSnapshot = {
        verifier_version: "2.0",
        service_code: serviceMeta?.service_code || null,
        service_name: serviceMeta?.service_name || null,
        route_code: route.route_code,
        service_page: { url: page.finalUrl, title, content_type: page.contentType },
        official_source: { url: source.finalUrl, title: pageTitle(source.html), content_type: source.contentType, http_status: source.status },
        evidence_flags: { official_domain_match: domainOk, service_identity_match: serviceIdentity, official_source_identity_match: sourceOk, geography_match: geographyMatch, authority_match: authorityMatch, https_ok: httpsOk },
        jurisdiction: { route_level: route.route_level, geography_applicable: geography.applicable, geography_missing: geography.missing },
        missing_metadata: { state: !stateName, district: !districtName, tehsil: !tehsilName, authority: !authorityName },
        checked_at: new Date().toISOString()
      };
      const { data: snapshotId, error: recordError } = await authenticated.rpc("record_government_route_verification", {
        p_route_id: route.id,
        p_http_status: page.status,
        p_final_url: page.finalUrl,
        p_redirect_chain: page.chain,
        p_page_title: title || null,
        p_official_domain_match: domainOk,
        p_service_identity_match: serviceIdentity,
        p_geography_match: geographyMatch,
        p_authority_match: authorityMatch,
        p_https_ok: httpsOk,
        p_result: result,
        p_failure_reason: pass ? null : "One or more route identity, applicable geography, authority or HTTP checks remain unverified.",
        p_source_snapshot: sourceSnapshot
      });
      results.push({ route_code: route.route_code, result: recordError ? "HOLD" : result, snapshot_id: recordError ? null : snapshotId, http_status: page.status, service_identity_match: serviceIdentity, official_source_identity_match: sourceOk, geography_match: geographyMatch, authority_match: authorityMatch, duration_ms: Date.now() - started, failure: recordError?.message || null });
    } catch (error) {
      results.push({ route_code: route.route_code, result: "HOLD", failure: String((error as Error)?.message || error), duration_ms: Date.now() - started });
    }
  }
  return json({ ok: true, checked: results.length, activated: 0, results });
});
