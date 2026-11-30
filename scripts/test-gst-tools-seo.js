const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { chromium } = require('playwright');

const root = process.cwd();
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const catalogSandbox = { window: {} };
vm.runInNewContext(read('assets/ils-tools-catalog.js'), catalogSandbox, { timeout: 2000 });
const catalog = catalogSandbox.window.ILS_TOOL_CATALOG;
if (!Array.isArray(catalog) || catalog.length !== 208) throw new Error('Expected the existing 208-tool catalogue.');
const gstTools = catalog.filter(tool => tool.category === 'gst');
if (gstTools.length !== 31) throw new Error('Expected 31 tools in the GST category; found ' + gstTools.length);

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
  'gst-amendment-checklist','gst-cancellation-checklist'
];
if (links.length !== required.length || required.some(slug => !links.includes(slug))) {
  throw new Error('GST landing-page tool links do not match the 32 verified catalogue routes: ' + JSON.stringify(links));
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
if (!Array.isArray(jsonLd) || !jsonLd.some(item => item['@type'] === 'ItemList' && item.numberOfItems === 32)) {
  throw new Error('GST ItemList JSON-LD is invalid or incomplete.');
}
const source = read('assets/ils-tools.js');
if (!source.includes('requestedToolSlug') || !source.includes('requestAnimationFrame(()=>open(requestedTool.slug))') || !source.includes('Array.isArray(window.ILS_TOOL_CATALOG)')) {
  throw new Error('Safe tool deep-link handler or missing-catalogue guard missing.');
}
console.log('PASS: 208-tool catalogue unchanged; 31 GST category tools; 32 valid GST deep links; canonical, ItemList, FAQ and sitemap contracts.');

(async () => {
  let browser;
  try {
    const base = process.env.BASE_URL || 'http://127.0.0.1:4173';
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/tools.html?tool=gstr-2b-reconciliation#toolWorkspace', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => Array.isArray(window.ILS_TOOL_CATALOG) && window.ILS_TOOL_CATALOG.length === 208, null, { timeout: 30000 });
    try {
      await page.waitForFunction(() => {
        const heading = document.querySelector('#toolWorkspace h2');
        return heading && heading.textContent.includes('GSTR-2B Reconciliation');
      }, null, { timeout: 15000 });
    } catch (error) {
      const diagnostic = await page.evaluate(() => ({
        heading: document.querySelector('#toolWorkspace h2')?.textContent || null,
        workspace: document.querySelector('#toolWorkspace')?.textContent?.slice(0,500) || null,
        catalogCount: window.ILS_TOOL_CATALOG?.length || null,
        reconciliationModule: Boolean(window.ILS_GST_RECONCILIATION),
        dateModule: Boolean(window.ILS_GST_DATES),
        toolModule: Boolean(window.ILS_TOOLS)
      }));
      throw new Error('GSTR-2B deep link did not open: ' + JSON.stringify(diagnostic) + '; page errors: ' + errors.join(' | ') + '; ' + error.message);
    }
    const activeCategory = await page.locator('.tool-category-card.active').textContent();
    if (!activeCategory.includes('GST')) throw new Error('Deep link did not activate the GST category.');
    const hasHardenedReconciler = await page.evaluate(() => Boolean(window.ILS_GST_RECONCILIATION));
    if (hasHardenedReconciler) {
      const booksCsv = 'supplier_gstin,invoice_number,taxable_value,igst,cgst,sgst\n27AAAAA0000A1Z5,INV-TEST-001,100,18,0,0';
      const gstCsv = 'gstin_of_supplier,document_number,taxable_value,igst,cgst,sgst\n27AAAAA0000A1Z5,INV-TEST-001,100,18,0,0';
      await page.locator('#grA').setInputFiles({ name: 'books.csv', mimeType: 'text/csv', buffer: Buffer.from(booksCsv) });
      await page.locator('#grB').setInputFiles({ name: 'gstr2b.csv', mimeType: 'text/csv', buffer: Buffer.from(gstCsv) });
      await page.locator('#grRun').click();
      await page.waitForFunction(() => {
        const result = document.querySelector('#grResult');
        return result && result.style.display !== 'none' && result.textContent.includes('Matched: 1');
      }, null, { timeout: 15000 });
      const reconciliationText = await page.locator('#grResult').textContent();
      if (!reconciliationText.includes('Mismatched: 0') || !reconciliationText.includes('Duplicate rows (books / GST): 0 / 0')) {
        throw new Error('GST reconciliation browser fixture returned an unexpected result: ' + reconciliationText);
      }
    }
    const hasDateHelpers = await page.evaluate(() => Boolean(window.ILS_GST_DATES));
    if (hasDateHelpers) {
      await page.goto(base + '/tools.html?tool=gst-return-due-date#toolWorkspace', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelector('#toolWorkspace h2')?.textContent.includes('GST Return Due-Date Planner'), null, { timeout: 15000 });
      await page.locator('#gdReturn').selectOption('gstr3b');
      await page.locator('#gdPattern').selectOption('quarterly');
      await page.locator('#gdState').selectOption('Uttar Pradesh');
      await page.locator('#gdMonth').fill('9');
      await page.locator('#gdYear').fill('2026');
      await page.locator('#gdCalc').click();
      await page.waitForFunction(() => document.querySelector('#gdResult')?.textContent.includes('2026-10-24'), null, { timeout: 10000 });
      if (!(await page.locator('#gdResult').textContent()).includes('24th')) throw new Error('Quarterly GSTR-3B did not apply the UP 24th QRMP group.');
      await page.goto(base + '/tools.html?tool=einvoice-checker#toolWorkspace', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelector('#toolWorkspace h2')?.textContent.includes('E-Invoice Calculator'), null, { timeout: 15000 });
      await page.locator('#eiDate').fill('2026-03-31');
      await page.locator('#eiAato').selectOption('unknown');
      await page.locator('#eiCheck').click();
      await page.waitForFunction(() => document.querySelector('#eiOut')?.textContent.includes('2026-04-30'), null, { timeout: 10000 });
      if (!(await page.locator('#eiOut').textContent()).includes('AATO applicability is unknown')) throw new Error('E-invoice reference date was not qualified by AATO applicability.');
    }
    await page.locator('#toolBack').click();
    await page.locator('#toolWorkspace .empty').waitFor({ state: 'visible', timeout: 10000 });
    if (errors.length) throw new Error('Browser runtime errors: ' + errors.join(' | '));
    console.log('PASS: GSTR-2B deep link opens the existing tool and Back to Tools works on mobile viewport.');
  } finally {
    if (browser) await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });