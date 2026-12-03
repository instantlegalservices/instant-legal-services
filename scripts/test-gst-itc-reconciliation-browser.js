import { chromium } from "playwright";
import assert from "node:assert/strict";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
const outboundBodies = [];
page.on("pageerror", error => errors.push(error.message));
page.on("request", request => {
  const body = request.postData() || "";
  if (body) outboundBodies.push(body);
});

await page.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);
await page.route("https://cdnjs.cloudflare.com/**", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);
await page.route("https://cdn.jsdelivr.net/**", route =>
  route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
);

const booksCsv = [
  "supplier_gstin,document_type,invoice_number,document_date,taxable_value,igst,cgst,sgst,cess",
  "27ABCDE1234F1Z5,Invoice,INV-001,2026-11-01,1000,180,0,0,0",
  "29ABCDE1234F1Z3,Invoice,INV-002,2026-11-02,500,0,45,45,0",
  "07ABCDE1234F1Z9,Invoice,INV-003,2026-11-03,250,45,0,0,0"
].join("\n");
const gstCsv = [
  "supplier_gstin,document_type,invoice_number,document_date,taxable_value,igst,cgst,sgst,cess",
  "27ABCDE1234F1Z5,Invoice,INV-001,2026-11-01,1000,180,0,0,0",
  "29ABCDE1234F1Z3,Invoice,INV-002,2026-11-02,500,0,40,40,0",
  "06ABCDE1234F1Z2,Invoice,INV-004,2026-11-04,700,126,0,0,0"
].join("\n");

try {
  await page.goto(new URL("tools.html?tool=itc-reconciliation-tool", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  await page.locator("#grA").waitFor({ state: "visible" });
  await page.locator("#grRun").click();
  await page.locator("#toolWorkspace").getByText("Upload both CSV files.").waitFor();

  await page.locator("#grA").setInputFiles({ name: "books.csv", mimeType: "text/csv", buffer: Buffer.from(booksCsv) });
  await page.locator("#grB").setInputFiles({ name: "gst.csv", mimeType: "text/csv", buffer: Buffer.from(gstCsv) });
  await page.locator("#grRun").click();
  await page.locator("#grResult").waitFor({ state: "visible" });
  const result = await page.locator("#grResult").innerText();

  assert.match(result, /Books rows: 3/);
  assert.match(result, /GST rows: 3/);
  assert.match(result, /Matched: 2/);
  assert.match(result, /Exact: 1/);
  assert.match(result, /Mismatched: 1/);
  assert.match(result, /Missing in GST: 1/);
  assert.match(result, /GST-only: 1/);
  assert.match(result, /Tax difference: ₹10/);
  // Privacy is asserted from observed network traffic below, not an assumed UI disclaimer.
  assert.equal(outboundBodies.some(body => body.includes("27ABCDE1234F1Z5") || body.includes("INV-001")), false,
    "CSV contents and invoice-level identifiers must not be sent in network request bodies");
  assert.deepEqual(errors, [], "GST reconciliation page must not emit JavaScript errors");

  console.log("PASS: real ITC reconciliation UI handles exact, mismatch, missing and GST-only records; blocks empty submission; keeps CSV invoice data local.");
} finally {
  await browser.close();
}
