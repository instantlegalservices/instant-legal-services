"use strict";
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
    reducedMotion: "reduce"
  });
  const page = await context.newPage();
  const failures = [];
  const aiRequests = [];
  await page.route("**/functions/v1/ils-ai-assistant", async route => {
    const request = route.request();
    let payload = {};
    try { payload = request.postDataJSON() || {}; } catch {}
    aiRequests.push(payload);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        verified: false,
        answer: "Mock verified-source AI explanation for homepage search.",
        sources: []
      })
    });
  });
  page.on("pageerror", e => failures.push("pageerror: " + e.message));
  page.on("console", m => {
    if (m.type() === "error" && !m.text().includes("ILS Service Worker Error")) {
      failures.push("console: " + m.text());
    }
  });

  try {
    await page.goto(process.env.BASE_URL || "http://127.0.0.1:4173/", { waitUntil: "networkidle" });
    const language = page.locator("#language");
    if (await language.count()) await language.selectOption("en-IN");

    const cases = [
      { query: "Chalan bharwana hai", expected: "Traffic / eChallan", expectAI: false, officialEchallan: true },
      { query: "challan payment", expected: "Traffic / eChallan", expectAI: false, officialEchallan: true },
      { query: "e-chalan status", expected: "Traffic / eChallan", expectAI: false, officialEchallan: true },
      { query: "How do I check my challan?", expected: "Traffic / eChallan", expectAI: false, officialEchallan: true },
      { query: "Can I check my challan?", expected: "Traffic / eChallan", expectAI: false, officialEchallan: true },
      { query: "How do I login to GST portal?", expected: "GST / Tax Portal Issue", expectAI: false },
      { query: "GST mismatch: how can I reconcile GSTR-2B and verify eligible ITC?", expected: "GST / Tax Portal Issue", expectAI: true, relatedTool: "GSTR-2B Reconciliation" },
      { query: "मेरा GST mismatch कैसे ठीक करूं?", expected: "GST / Tax Portal Issue", expectAI: true, relatedTool: "GSTR-2B Reconciliation" },
      { query: "GST portal login", expected: "GST / Tax Portal Issue", expectAI: false },
      { query: "My consumer complaint was rejected, what legal remedy can I consider?", expected: "Consumer Grievance", expectAI: true, legalInfo: true }
    ];

    for (const item of cases) {
      await page.locator("#problem").fill(item.query);
      const clickDiagnostics = await page.locator("#understand").evaluate(button => {
        const describe = node => {
          const rect = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return {
            id: node.id || "",
            className: typeof node.className === "string" ? node.className : "",
            width: rect.width,
            height: rect.height,
            display: style.display,
            visibility: style.visibility,
            pointerEvents: style.pointerEvents,
            disabled: node.disabled === true,
            gridTemplateColumns: style.gridTemplateColumns,
            flex: style.flex,
            minWidth: style.minWidth,
            widthStyle: style.width
          };
        };
        const rect = button.getBoundingClientRect();
        const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return {
          button: describe(button),
          parent: describe(button.parentElement),
          intake: describe(button.closest(".intake")),
          heroGrid: describe(button.closest(".hero-grid")),
          hitTargetIsButton: !!target && (target === button || button.contains(target)),
          hitTarget: target && (target.id || target.className || target.tagName)
        };
      });
      if (
        clickDiagnostics.button.width < 100 ||
        clickDiagnostics.button.height < 36 ||
        clickDiagnostics.button.pointerEvents === "none" ||
        clickDiagnostics.button.visibility !== "visible" ||
        clickDiagnostics.button.display === "none" ||
        clickDiagnostics.button.disabled ||
        !clickDiagnostics.hitTargetIsButton
      ) {
        throw new Error(
          'Search button is not safely clickable on mobile for "' + item.query + '". Geometry: ' +
          JSON.stringify(clickDiagnostics)
        );
      }
      await page.locator("#understand").click();
      await page.locator("#modal").waitFor({ state: "visible" });
      const result = await page.locator("#result").innerText();
      if (!result.includes(item.expected)) {
        throw new Error('Query "' + item.query + '" expected route "' + item.expected + '"; actual result: ' + result.slice(0, 800));
      }
      if (item.expectAI) {
        await page.locator(".homepage-ai-panel").waitFor({ state: "visible" });
        await page.getByText("Mock verified-source AI explanation for homepage search.").waitFor({ state: "visible" });
        const aiPanel = await page.locator(".homepage-ai-panel").innerText();
        if (!aiPanel.includes("not independently source-verified")) {
          throw new Error("AI verification disclosure missing for query " + item.query);
        }
        if (!aiRequests.some(payload => payload.question === item.query && payload.mode === "public")) {
          throw new Error('Homepage search did not send the substantive query to the public AI function: "' + item.query + '"');
        }
      } else {
        if (await page.locator(".homepage-ai-panel").count()) {
          throw new Error("Navigation-only query unexpectedly invoked AI: " + item.query);
        }
        if (aiRequests.some(payload => payload.question === item.query)) {
          throw new Error("Navigation-only query incurred an AI request: " + item.query);
        }
      }
      if (item.relatedTool) {
        const related = page.locator('a[href*="profession=gst"]');
        const relatedHref = await related.getAttribute("href");
        const relatedUrl = new URL(relatedHref, process.env.BASE_URL || "http://127.0.0.1:4173/");
        if (await related.count() !== 1 || relatedUrl.searchParams.get("profession") !== "gst" || relatedUrl.searchParams.get("search") !== item.relatedTool) {
          throw new Error("GST search did not deep-link to the matching self-service tool: " + item.relatedTool + " (" + relatedHref + ")");
        }
      }
      if (item.legalInfo) {
        if (await page.locator('#result a[href="law-guide.html"]').count() !== 1) {
          throw new Error("Legal-information route must show the neutral Law Guide link.");
        }
        if (await page.locator("#rGuided, #rAssociate").count()) {
          throw new Error("Legal issue route must not display paid advocate/associate solicitation CTAs.");
        }
      }
      if (item.officialEchallan) {
        const officialLink = page.locator("#result a[href=\"https://echallan.parivahan.nic.in/challan/challan-services\"]");
        if (await officialLink.count() < 1) {
          throw new Error('Official eChallan link missing for query "' + item.query + '"');
        }
      }
      await page.locator("#close").click();
      await page.locator("#modal").waitFor({ state: "hidden" });
    }

    await page.goto((process.env.BASE_URL || "http://127.0.0.1:4173/") + "tools.html?profession=gst&search=GST%20HSN%2FSAC%20Finder", { waitUntil: "domcontentloaded" });
    await page.locator(".tool-card:not([hidden])").first().waitFor({ state: "visible" });
    if (await page.locator("#toolSearch").inputValue() !== "GST HSN/SAC Finder") {
      throw new Error("GST self-service deep link did not prefill the tool search.");
    }
    if (await page.locator("#toolCount").innerText() !== "1 tools") {
      throw new Error("GST HSN/SAC deep link did not filter to the intended tool.");
    }
    if (!(await page.locator(".tool-card:not([hidden])").first().innerText()).includes("GST HSN/SAC Verification Prep")) {
      throw new Error("Legacy GST HSN/SAC Finder link did not resolve to the renamed GST HSN/SAC Verification Prep tool.");
    }
    if (failures.length) throw new Error("Browser errors: " + failures.join(" | "));
    console.log("HOME_SEARCH_ROUTING_E2E=PASS (" + cases.length + " cases; AI gated; ethical routes; GST tool deep-link)");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
