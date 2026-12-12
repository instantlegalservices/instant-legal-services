"use strict";
const fs = require("fs");
const html = fs.readFileSync("government/echallan/index.html", "utf8");
const assistance = fs.readFileSync("assistance.html", "utf8");
const required = [
  'href="https://echallan.parivahan.nic.in/challan"',
  "Pay challan yourself",
  "Get ILS help for a court-referred or difficult challan",
  "Pay ₹299 Advance",
  "challan has already been sent to a court",
  "does not guarantee that a challan will be cancelled, reduced or disposed of",
  "mode=associate",
  "Traffic%20eChallan%20Court%20Referral%20and%20Disposal%20Assistance",
  "Never share OTPs, passwords, UPI PINs"
];
const forbidden = [
  "https://echallan.parivahan.nic.in/login",
  "https://echallan.parivahan.gov.in/",
  "Pay challan directly through ILS"
];
const assistanceRequired = [
  'challan:{url:"https://echallan.parivahan.nic.in/challan"',
  "Get an initial review for your court-referred or unpaid challan",
  "traffic_challan_initial_review_and_coordination",
  'const serviceSlug=isPaidMarketplaceTraffic?"ils-enquiry-fee-199"',
  "does not guarantee disposal"
];
const errors = [];
for (const value of required) if (!html.includes(value)) errors.push("Missing required eChallan content: " + value);
for (const value of forbidden) if (html.includes(value)) errors.push("Forbidden legacy/unsafe content remains: " + value);
for (const value of assistanceRequired) if (!assistance.includes(value)) errors.push("Missing paid court-challan workflow behavior: " + value);
if (errors.length) {
  console.error("ECHALLAN_PAYMENT_CHOICES=FAIL");
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("ECHALLAN_PAYMENT_CHOICES=PASS");
