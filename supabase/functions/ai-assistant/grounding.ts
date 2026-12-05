export const ILS_OFFICIAL_DOMAINS = [
  "sci.gov.in",
  "supremecourt.gov.in",
  "indiacode.nic.in",
  "legislative.gov.in",
  "doj.gov.in",
  "ecourts.gov.in",
  "allahabadhighcourt.in",
  "hcservices.ecourts.gov.in",
  "cbic-gst.gov.in",
  "gstcouncil.gov.in",
  "gst.gov.in",
  "tutorial.gst.gov.in",
  "taxinformation.cbic.gov.in",
  "mca.gov.in",
  "incometax.gov.in",
  "epfindia.gov.in",
  "labour.gov.in",
  "up.gov.in",
  "jansunwai.up.nic.in",
] as const;

function isAllowedOfficialUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    const host = url.hostname.toLowerCase().replace(/\\.$/, "");
    return ILS_OFFICIAL_DOMAINS.some((domain) => host === domain || host.endsWith("." + domain));
  } catch {
    return false;
  }
}

export function extractOfficialSources(response: unknown): Array<{ title: string; url: string }> {
  const root = response as any;
  const annotations = root?.choices?.[0]?.message?.annotations;
  if (!Array.isArray(annotations)) return [];
  const sources: Array<{ title: string; url: string }> = [];
  const seen = new Set<string>();
  for (const annotation of annotations) {
    if (annotation?.type !== "url_citation") continue;
    const citation = annotation?.url_citation;
    const url = citation?.url;
    if (!isAllowedOfficialUrl(url) || seen.has(url)) continue;
    seen.add(url);
    const title = typeof citation?.title === "string" && citation.title.trim()
      ? citation.title.trim().slice(0, 180)
      : new URL(url).hostname;
    sources.push({ title, url });
    if (sources.length === 8) break;
  }
  return sources;
}
