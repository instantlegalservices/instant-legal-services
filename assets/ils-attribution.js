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
  const decorate = root => {
    (root || document).querySelectorAll("a[href]").forEach(anchor => {
      try {
        const url = new URL(anchor.getAttribute("href"), location.href);
        if (url.origin !== location.origin || url.protocol !== "http:" && url.protocol !== "https:") return;
        for (const [key, value] of Object.entries(attribution)) {
          if (value && !url.searchParams.has(key)) url.searchParams.set(key, value);
        }
        anchor.href = url.toString();
      } catch (_) {}
    });
  };
  const start = () => {
    decorate(document);
    if (typeof MutationObserver !== "undefined" && document.body) {
      const observer = new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) {
          if (node && node.nodeType === 1) {
            if (node.matches && node.matches("a[href]")) decorate({ querySelectorAll: () => [node] });
            decorate(node);
          }
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
  window.ILS_ACQUISITION = Object.freeze({ ...attribution, landing: clean(stored.landing), referrer: clean(stored.referrer) });
})();
