"use strict";
const fs = require("fs");
const html = fs.readFileSync("government/echallan/index.html", "utf8");
const required = [
  'href="https://echallan.parivahan.nic.in/challan"',
  "Pay challan yourself",
  "Pay challan with an ILS assistant (Paid)",
  "Request Paid ILS Assistant",
  "mode=associate",
  "Never share OTPs, passwords, UPI PINs"
];
const forbidden = [
  "https://echallan.parivahan.nic.in/login",
  "https://echallan.parivahan.gov.in/",
  "Pay challan directly through ILS"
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
