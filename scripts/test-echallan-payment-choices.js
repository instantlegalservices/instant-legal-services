"use strict";
const fs = require("fs");
const html = fs.readFileSync("government/echallan/index.html", "utf8");
const required = [
  'href="https://echallan.parivahan.nic.in/challan/challan-services"',
  "Option 1: Pay the challan yourself",
  "ILS convenience fee: ₹29",
  "not part of the government challan amount",
  "Option 2: Get ILS assistance for court / unpaid challans",
  "Pay ₹299 as an initial/part service fee",
  "mode=guided",
  "Traffic%20eChallan%20Court%20Disposal%20Assistance",
  "No guaranteed cancellation, waiver or disposal is promised",
  "Never share OTPs, passwords, UPI PINs"
];
const forbidden = [
  "https://echallan.parivahan.nic.in/login",
  "https://echallan.parivahan.gov.in/",
  "https://echallan.parivahan.gov.in/index/accused-challan",
  "Pay challan directly through ILS",
  "guaranteed challan cancellation"
];
const errors = [];
for (const value of required) if (!html.includes(value)) errors.push("Missing required eChallan content: " + value);
for (const value of forbidden) if (html.includes(value)) errors.push("Forbidden legacy/unsafe content remains: " + value);
if (errors.length) {
  console.error("ECHALLAN_PAYMENT_CHOICES=FAIL");
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("ECHALLAN_PAYMENT_CHOICES=PASS");
