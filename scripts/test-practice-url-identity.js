"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const SITE = "https://instantlegalservices.in";
const ROUTES = [
  "cyber-crime",
  "cyber-crime-law",
  "legal-drafting",
  "legal-drafting-and-documentation",
  "family-matrimonial-law",
  "matrimonial-family-law",
  "ni-act-cheque-bounce",
  "cheque-bounce-ni-act",
  "civil-law",
  "civil-property-law"
];

function read(file) {
  return fs.readFileSync(path.join(ROOT, file), "utf8");
}

function fail(message) {
  console.error("PRACTICE_URL_IDENTITY=FAIL");
  console.error(message);
  process.exit(1);
}

const sitemap = read("sitemap.xml");
const errors = [];
const rows = [];

for (const route of ROUTES) {
  const file = `practice/${route}/index.html`;
  if (!fs.existsSync(path.join(ROOT, file))) {
    errors.push(`Missing route file: ${file}`);
    continue;
  }

  const html = read(file);
  const canonicalMatches = [...html.matchAll(/<link\\b[^>]*rel=["']canonical["'][^>]*>/gi)];
  const canonicalTag = canonicalMatches[0]?.[0] || "";
  const canonicalHref = canonicalTag.match(/href=["']([^"']+)["']/i)?.[1] || "";
  const expectedCanonical = `${SITE}/practice/${route}/`;
  const profileCount = (html.match(/href=["']\\/advocate\\//g) || []).length;
  const sitemapHasRoute = sitemap.includes(`<loc>${expectedCanonical}</loc>`);

  if (canonicalMatches.length !== 1) errors.push(`${route}: expected exactly one canonical tag, found ${canonicalMatches.length}`);
  if (canonicalHref !== expectedCanonical) errors.push(`${route}: canonical mismatch (${canonicalHref || "missing"})`);
  if (!sitemapHasRoute) errors.push(`${route}: self-canonical URL missing from sitemap`);
  if (profileCount === 0) errors.push(`${route}: no linked public advocate profile found`);

  rows.push({ route, profileCount, canonicalHref, sitemapHasRoute });
}

// These route pairs have materially different approved-profile sets today.
// Do not canonicalize them together or remove one from the sitemap without a
// separately reviewed content-equivalence and traffic-evidence decision.
const pairs = [
  ["cyber-crime", "cyber-crime-law"],
  ["legal-drafting", "legal-drafting-and-documentation"],
  ["family-matrimonial-law", "matrimonial-family-law"],
  ["ni-act-cheque-bounce", "cheque-bounce-ni-act"],
  ["civil-law", "civil-property-law"]
];

for (const [left, right] of pairs) {
  const a = rows.find(row => row.route === left);
  const b = rows.find(row => row.route === right);
  if (a && b && a.profileCount === b.profileCount) {
    errors.push(`${left} / ${right}: profile counts unexpectedly equal; review the route identity fixture`);
  }
}

if (errors.length) fail(errors.join("\\n"));

console.log("PRACTICE_URL_IDENTITY=PASS");
console.log("Distinct routes checked: " + rows.length);
console.log(rows.map(row => `${row.route}: ${row.profileCount} linked profiles`).join("\\n"));
