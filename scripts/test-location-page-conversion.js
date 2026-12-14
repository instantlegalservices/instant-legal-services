"use strict";
const fs = require("node:fs");
const source = fs.readFileSync("scripts/generate-seo-pages.js", "utf8");
const start = source.indexOf("function buildLocationContent");
const end = source.indexOf("async function main", start);
if (start < 0 || end < 0) throw new Error("Location content builder not found.");
const builder = source.slice(start, end);
const required = [
  '<section class="ils-cta" aria-label="Location and practice area assistance">',
  '<h2>Find the right legal or business service</h2>',
  'href="/services/"',
  '"criminal law": "criminal-bail-ndps"',
  '"cheque bounce / ni act": "money-recovery"',
  '"family / matrimonial law": "matrimonial-family"',
  '"taxation & gst": "gst-assistance"',
  'const serviceDiscoveryHref = matchedPracticeService',
  'href="/#contact-ils"',
  'Availability, scope and applicable charges are confirmed before work begins.'
];
for (const value of required) {
  if (!builder.includes(value)) throw new Error("Location conversion CTA missing: " + value);
}
if (builder.includes('href="/assistance.html?service=')) {
  throw new Error("Location CTA must not force an unqualified paid service selection.");
}
console.log("LOCATION_PAGE_SERVICE_DISCOVERY_CTA=PASS");
