const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { chromium } = require('playwright');

const root = process.cwd();
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const catalogSandbox = { window: {} };
vm.runInNewContext(read('assets/ils-tools-catalog.js'), catalogSandbox, { timeout: 2000 });
const catalog = catalogSandbox.window.ILS_TOOL_CATALOG;
if (!Array.isArray(catalog) || catalog.length !== 209) throw new Error('Expected the existing 209-tool catalogue.');
const gstTools = catalog.filter(tool => tool.category === 'gst');
if (gstTools.length !== 32) throw new Error('Expected 32 tools in the GST category; found ' + gstTools.length);

const page = read('gst-tools/index.html');
const toolsPage = read('tools.html');
const sitemap = read('sitemap.xml');
const links = [...new Set([...page.matchAll(/href="\/tools\.html\?tool=([a-z0-9-]+)#toolWorkspace"/g)].map(match => match[1]))];
const required = [
  'gst-calculator','gst-inclusive-exclusive-calculator','cgst-sgst-igst-calculator',
  'gst-interest-calculator','gst-late-fee-calculator','gst-composition-calculator',
  'itc-calculator','gst-payment-interest-calculator','gst-demand-calculator',
  'gst-refund-calculator','einvoice-checker','eway-validity-calculator',
  'gst-to-turnover-reconciliation','itc-reconciliation-tool','gstr-2b-reconciliation',
  'purchase-vs-2b-difference-finder','sales-vs-gstr-1-reconciliation',
  'gst-registration-eligibility','gst-registration-documents','gst-return-due-date',
  'gstr1-checklist','gstr3b-checklist','gstr9-checklist','gstr9c-checklist',
  'gst-notice-checklist','lut-checklist','gst-invoice-generator',
  'gst-credit-debit-note-generator','gst-hsn-sac-finder','gst-rate-finder',
  'gst-amendment-checklist','gst-cancellation-checklist','gstin-validator'
];
if (links.length !== required.length || required.some(slug => !links.includes(slug))) {
  throw new Error('GST landing-page tool links do not match the 33 verified catalogue routes: ' + JSON.stringify(links));
}
for (const slug of required) {
  if (!catalog.some(tool => tool.slug === slug)) throw new Error('Unknown catalogue slug: ' + slug);
}
if (!page.includes('rel="canonical" href="https://instantlegalservices.in/gst-tools/"')) throw new Error('GST landing page canonical missing.');
if (!page.includes('"@type":"FAQPage"') || !page.includes('"@type":"ItemList"')) throw new Error('GST landing page structured data missing.');
if (!sitemap.includes('<loc>https://instantlegalservices.in/gst-tools/</loc>')) throw new Error('GST landing page missing from sitemap.');
if (!/208 Legal, GST &amp; Business Tools/.test(toolsPage)) throw new Error('Tools hub SEO title not updated.');
const jsonStart = page.indexOf('<script type="application/ld+json">');
const jsonEnd = page.indexOf('</script>', jsonStart);
if (jsonStart < 0 || jsonEnd < 0) throw new Error('GST JSON-LD block missing.');
const jsonLd = JSON.parse(page.slice(jsonStart + '<script type="application/ld+json">'.length, jsonEnd).trim());
if (!Array.isArray(jsonLd) || !jsonLd.some(item => item['@type'] === 'ItemList' && item.numberOfItems === 33)) {
  throw new Error('GST ItemList JSON-LD is invalid or incomplete.');
}
const source = read('assets/ils-tools.js');
if (!source.includes('requestedToolSlug') || !source.includes('requestAnimationFrame(()=>open(requestedTool.slug))')) {
  throw new Error('Tool deep-link handler missing.');
}
console.log('PASS: 209-tool catalogue; 32 GST category tools; 33 valid GST deep links; canonical, ItemList, FAQ and sitemap contracts.');

(async () => {
  let browser;
  try {
    const base = process.env.BASE_URL || 'http://127.0.0.1:4173';
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.stack || error.message));
    await page.goto(base + '/tools.html?tool=gstr-2b-reconciliation#toolWorkspace', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => Array.isArray(window.ILS_TOOL_CATALOG) && window.ILS_TOOL_CATALOG.length === 209, null, { timeout: 30000 });
    await page.waitForFunction(() => {
      const heading = document.querySelector('#toolWorkspace h2');
      return heading && heading.textContent.includes('GSTR-2B Reconciliation');
    }, null, { timeout: 30000 });
    const activeCategory = await page.locator('.tool-category-card.active').textContent();
    if (!activeCategory.includes('GST')) throw new Error('Deep link did not activate the GST category.');
    await page.locator('#toolBack').click();
    await page.locator('#toolWorkspace .empty').waitFor({ state: 'visible', timeout: 10000 });
    await page.goto(base + '/tools.html?tool=gst-hsn-sac-finder#toolWorkspace', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const heading = document.querySelector('#toolWorkspace h2');
      return heading && heading.textContent.includes('GST HSN / SAC & Rate Finder');
    }, null, { timeout: 30000 });
    const hsnUI = await page.evaluate(() => ({
      officialButton: Boolean(document.querySelector('#gfOfficial')),
      copyButton: Boolean(document.querySelector('#gfCopy')),
      rateButton: Boolean(document.querySelector('#gfRates'))
    }));
    if (!hsnUI.officialButton || !hsnUI.copyButton || !hsnUI.rateButton) throw new Error('HSN/SAC official-source controls missing');
    await page.goto(base + '/tools.html?tool=gst-rate-finder#toolWorkspace', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => document.querySelector('#toolWorkspace h2')?.textContent.includes('GST Rate Finder'), null, { timeout: 30000 });
    const rateUI = await page.evaluate(() => ({
      code: Boolean(document.querySelector('#gfrCode')),
      supply: Boolean(document.querySelector('#gfrSupply')),
      date: Boolean(document.querySelector('#gfrDate')),
      search: Boolean(document.querySelector('#gfrSearch')),
      notificationLink: Boolean(document.querySelector('#gfrOfficial'))
    }));
    if (!Object.values(rateUI).every(Boolean)) throw new Error('GST Rate Finder controls missing.');
    await page.locator('#gfrSupply').selectOption('goods');
    await page.locator('#gfrCode').fill('1001');
    await page.locator('#gfrDate').fill('2026-11-30');
    await page.locator('#gfrSearch').click();
    await page.waitForFunction(() => document.querySelector('#gfrResult')?.textContent.includes('No verified notification-backed rate record'), null, { timeout: 10000 });
    if (!(await page.locator('#gfrResult').textContent()).includes('No rate has been inferred')) throw new Error('GST Rate Finder must not fabricate an unverified rate.');
    await page.goto(base + '/tools.html?tool=gstin-validator#toolWorkspace', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const heading = document.querySelector('#toolWorkspace h2');
      return heading && heading.textContent.includes('GSTIN Validator') && window.ILS_GSTIN_VALIDATOR;
    }, null, { timeout: 30000 });
    const validation = await page.evaluate(() => window.ILS_GSTIN_VALIDATOR.validateGSTIN('27AAACR5055K1Z7'));
    if (!validation.valid) throw new Error('GSTIN validator browser smoke test failed.');
    if (errors.length) throw new Error('Browser runtime errors: ' + errors.join(' | '));
    console.log('PASS: GSTR-2B and GSTIN direct links open; GSTIN checksum validates in browser on mobile viewport.');
  } finally {
    if (browser) await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });