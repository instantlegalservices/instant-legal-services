/* ILS first-touch acquisition attribution.
   Stores campaign tags, external referrer host and original landing path in sessionStorage.
   Does not store names, contact details, full referrer URLs or search query strings. */
(() => {
  "use strict";
  const KEY = "ils_acq_first_touch_v1";
  const cleanTag = value => String(value || "").trim().replace(/[^a-zA-Z0-9 _.-]/g, "").slice(0, 80);
  const cleanPath = value => String(value || "/").trim().replace(/[^a-zA-Z0-9/_.-]/g, "").slice(0, 180) || "/";
  const classify = source => {
    if (!source || source === "direct") return "direct";
    if (/google|bing|yahoo|duckduckgo|ecosia/i.test(source)) return "organic";
    if (/instagram|facebook|linkedin|youtube|tiktok|threads|x\.com|twitter/i.test(source)) return "social";
    return "referral";
  };

  let stored = null;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) stored = JSON.parse(raw);
  } catch (_) {}

  const params = new URLSearchParams(location.search);
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
    let host = "";
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      if (ref && ref.hostname && ref.hostname !== location.hostname) host = ref.hostname.replace(/^www\./, "");
    } catch (_) {}

    const source = cleanTag(params.get("utm_source")) || cleanTag(host) || "direct";
    stored = {
      source,
      medium: cleanTag(params.get("utm_medium")) || classify(source),
      campaign: cleanTag(params.get("utm_campaign")) || "none",
      content: cleanTag(params.get("utm_content")) || "none",
      referrer: cleanTag(host) || "none",
      landing: cleanPath(location.pathname)
    };
    try { sessionStorage.setItem(KEY, JSON.stringify(stored)); } catch (_) {}
  }

  const attribution = {
    utm_source: cleanTag(stored.source) || "direct",
    utm_medium: cleanTag(stored.medium) || "direct",
    utm_campaign: cleanTag(stored.campaign) || "none",
    utm_content: cleanTag(stored.content) || "none"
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

  // Decorate only same-origin, same-tab navigation. Leave static hrefs untouched.
  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
    // Preserve same-document anchor navigation before adding attribution tags.
    // decorateUrl() adds UTM parameters, so checking its result would miss a plain #fragment link.
    try {
      const targetUrl = new URL(anchor.href, location.href);
      if (targetUrl.origin === location.origin && targetUrl.pathname === location.pathname && targetUrl.search === location.search && targetUrl.hash) return;
    } catch (_) { return; }
    const url = decorateUrl(anchor.href);
    if (!url || url.href === anchor.href) return;
    event.preventDefault();
    location.assign(url.toString());
  });

  window.ILS_ACQUISITION = Object.freeze({
    ...attribution,
    landing: cleanPath(stored.landing),
    referrer: cleanTag(stored.referrer) || "none"
  });
})();
