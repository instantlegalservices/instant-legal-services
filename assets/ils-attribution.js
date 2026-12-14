/* ILS first-touch acquisition attribution.
   Stores only campaign tags, external referrer host and landing path in sessionStorage.
   No names, contact details, full referrer URLs or query strings are stored. */
(() => {
  "use strict";
  const KEY = "ils_acq_first_touch_v1";
  const KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content"];
  const clean = value => String(value || "").trim().replace(/[^a-zA-Z0-9 _.-]/g, "").slice(0, 80);
  const classify = host => {
    if (!host) return "direct";
    if (/google|bing|yahoo|duckduckgo|ecosia/i.test(host)) return "organic";
    if (/instagram|facebook|linkedin|youtube|tiktok|threads|x\.com|twitter/i.test(host)) return "social";
    return "referral";
  };
  let stored = null;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) stored = JSON.parse(raw);
  } catch (_) {}
  const params = new URLSearchParams(location.search);
  const hasCampaign = KEYS.some(key => clean(params.get(key)));
  if (!stored || typeof stored !== "object") {
    let host = "";
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      if (ref && ref.hostname && ref.hostname !== location.hostname) host = ref.hostname.replace(/^www\./, "");
    } catch (_) {}
    const source = clean(params.get("utm_source")) || clean(host) || "direct";
    stored = {
      source,
      medium: clean(params.get("utm_medium")) || classify(host),
      campaign: clean(params.get("utm_campaign")) || "none",
      content: clean(params.get("utm_content")) || "none",
      referrer: clean(host) || "none",
      landing: clean(location.pathname) || "/"
    };
    try { sessionStorage.setItem(KEY, JSON.stringify(stored)); } catch (_) {}
  } else if (!hasCampaign && stored.landing) {
    // First touch remains authoritative across internal navigation.
  }
  const attribution = {
    utm_source: clean(stored.source) || "direct",
    utm_medium: clean(stored.medium) || "direct",
    utm_campaign: clean(stored.campaign) || "none",
    utm_content: clean(stored.content) || "none"
  };
  const decorateUrl = value => {
    try {
      const url = new URL(value, location.href);
      if (url.origin !== location.origin || (url.protocol !== "http:" && url.protocol !== "https:")) return null;
      for (const [key, tag] of Object.entries(attribution)) {
        if (tag) url.searchParams.set(key, tag);
      }
      return url;
    } catch (_) { return null; }
  };
  // Add tags only at navigation time. Do not rewrite anchor href attributes:
  // static SEO links and accessibility/test contracts remain stable.
  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
    const url = decorateUrl(anchor.href);
    if (!url || url.href === anchor.href) return;
    event.preventDefault();
    location.assign(url.toString());
  });
  window.ILS_ACQUISITION = Object.freeze({ ...attribution, landing: clean(stored.landing), referrer: clean(stored.referrer) });
})();
