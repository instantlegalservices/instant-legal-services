"use strict";
const fs = require("node:fs");
const html = fs.readFileSync("government/echallan/index.html", "utf8");

const required = [
  'href="https://echallan.parivahan.nic.in/challan/challan-services"',
  "Option 1: Pay the challan yourself",
  "Option 2: Get ILS assistance for court / unpaid challans",
  "forwarded to Virtual Court or a regular court",
  "payment failed or is blocked",
  "you cannot pay",
  "vehicle, RC or driving licence is detained or blocked",
  "https://vcourts.gov.in/virtualcourt/",
  "https://services.ecourts.gov.in/ecourtindia_v6/",
  "https://pay.ecourts.gov.in/epay/",
  "service=traffic-challan&amp;option=",
  "₹299 initial enquiry and coordination fee",
  "credited against eligible ILS assistance fees for the same matter",
  "not part of the government challan amount",
  "No guaranteed cancellation, waiver, reduction or disposal is promised",
  "Never share OTPs, passwords, PINs or payment credentials",
  "/government/echallan/mv-act-fines/",
  "/services/traffic-challan/"
];
const forbidden = [
  "https://echallan.parivahan.nic.in/login",
  "https://echallan.parivahan.gov.in/",
  "https://echallan.parivahan.gov.in/index/accused-challan",
  "ILS convenience fee: ₹29",
  "mode=guided",
  "Pay challan directly through ILS",
  "guaranteed challan cancellation",
  "📝 Paid Guidance",
  "🧑‍💼 Paid Assistant"
];
const errors = [];
for (const value of required) if (!html.includes(value)) errors.push("Missing required eChallan content: " + value);
for (const value of forbidden) if (html.includes(value)) errors.push("Forbidden legacy/unsafe content remains: " + value);

const canonicalCount = (html.match(/rel="canonical"/g) || []).length;
if (canonicalCount !== 1 || !html.includes('href="https://instantlegalservices.in/government/echallan/"')) {
  errors.push("The eChallan page must retain one canonical URL.");
}
const schemas = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
try {
  if (schemas.length !== 1) throw new Error("Expected exactly one JSON-LD block.");
  const data = JSON.parse(schemas[0][1]);
  if (!Array.isArray(data) || !data.some(x => x["@type"] === "Service") || !data.some(x => x["@type"] === "FAQPage")) {
    throw new Error("Service and FAQPage structured data are required.");
  }
} catch (error) {
  errors.push("Invalid eChallan structured data: " + error.message);
}

if (errors.length) {
  console.error("ECHALLAN_PAYMENT_CHOICES=FAIL");
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("ECHALLAN_PAYMENT_CHOICES=PASS");
