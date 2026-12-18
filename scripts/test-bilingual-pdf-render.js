"use strict";
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const base = process.env.BASE_URL || "http://127.0.0.1:4173/tools.html";
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.pdfjsLib?.getDocument, { timeout: 15000 });

    await page.setContent(`<!doctype html>
<html lang="hi"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600;700&display=swap" rel="stylesheet">
<style>
body{font-family:"Noto Sans","Noto Sans Devanagari",sans-serif;padding:32px;color:#111;line-height:1.65}
h1,h2,strong,th,td{font-family:"Noto Sans","Noto Sans Devanagari",sans-serif}
table{width:100%;border-collapse:collapse;margin:10px 0 18px}
td,th{border:1px solid #ccc;padding:8px;text-align:left}
@media print{body{padding:18px;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body>
<h1>Hindi Report / हिंदी रिपोर्ट</h1>
<p><strong>Order / ऑर्डर:</strong> ILS-E2E-1234</p>
<p><strong>Paid amount / भुगतान राशि:</strong> ₹1,234.50</p>
<h2>Inputs / इनपुट</h2><table><tr><th>Item / मद</th><th>Value / मान</th></tr><tr><td>Customer name / ग्राहक का नाम</td><td>राहुल कुमार</td></tr></table>
<h2>Calculated Results / गणना के परिणाम</h2><p>कुल राशि: ₹1,234.50 — English total: INR 1,234.50</p>
</body></html>`, { waitUntil: "domcontentloaded" });

    await page.evaluate(async () => {
      await Promise.race([document.fonts.load('16px "Noto Sans Devanagari"', "हिंदी रिपोर्ट"), new Promise(resolve => setTimeout(resolve, 15000))]);
      await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 15000))]);
    });
    const fontState = await page.evaluate(() => ({
      devanagari: document.fonts.check('16px "Noto Sans Devanagari"', "हिंदी रिपोर्ट"),
      latin: document.fonts.check('16px "Noto Sans"', "English Report")
    }));
    if (!fontState.devanagari || !fontState.latin) throw new Error("Required Hindi/English web fonts did not become available: " + JSON.stringify(fontState));

    const domText = await page.locator("body").innerText();
    for (const expected of ["Hindi Report", "हिंदी रिपोर्ट", "राहुल कुमार", "भुगतान राशि", "English total", "1,234.50"]) {
      if (!domText.includes(expected)) throw new Error("Bilingual print DOM missing: " + expected + " | got: " + domText);
    }

    const pdf = await page.pdf({ format: "A4", printBackground: true });
    if (pdf.subarray(0, 5).toString() !== "%PDF-" || pdf.length < 1500) throw new Error("Bilingual print output is not a valid PDF.");
    const text = await page.evaluate(async raw => {
      const task = window.pdfjsLib.getDocument({ data: new Uint8Array(raw), disableWorker: true });
      const doc = await task.promise;
      const pages = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const content = await (await doc.getPage(n)).getTextContent();
        pages.push(content.items.map(item => item.str).join(" "));
      }
      return pages.join(" ");
    }, Array.from(pdf));
    const cleanText = text.normalize("NFC").replace(/[\\s\\u0000-\\u001F\\u007F-\\u009F\\u200B-\\u200D\\uFEFF]/g, "");
    for (const expected of ["हिंदी रिपोर्ट", "राहुल कुमार", "भुगतान राशि", "इनपुट", "मद", "मान", "ग्राहक का नाम", "कुल राशि", "गणना के परिणाम"]) {
      const glyphs = Array.from(new Set(Array.from(expected.normalize("NFC")).filter(ch => !/\\s/u.test(ch) && !/\\p{M}/u.test(ch))));
      const missing = glyphs.filter(ch => !cleanText.includes(ch));
      if (missing.length) throw new Error("Bilingual PDF is missing Hindi glyphs " + missing.join("") + " for " + expected + " | extracted: " + text);
    }
    for (const expected of ["Hindi Report", "English total", "ILS-E2E-1234", "1,234.50"]) {
      const normalized = expected.replace(/\\s/g, "");
      if (!cleanText.includes(normalized)) throw new Error("Bilingual PDF text extraction missing: " + expected + " | got: " + text);
    }
    console.log("PASS: Noto Sans and Noto Sans Devanagari loaded in Chromium.");
    console.log("PASS: generated PDF retains Hindi and English headings, customer text, and exact currency values.");
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error("ILS_BILINGUAL_PDF_RENDER_FAILURE:", error.stack || error);
  process.exitCode = 1;
});
