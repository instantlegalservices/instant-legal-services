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
    page.on('pageerror', error => errors.push(error.message));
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
    await page.goto(base + '/tools.html?tool=eway-validity-calculator#toolWorkspace', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const heading = document.querySelector('#toolWorkspace h2');
      return heading && heading.textContent.includes('E-Way Bill Validity & Extension Planner');
    }, null, { timeout: 30000 });
    const ewControls = await page.evaluate(() => ({
      distance: Boolean(document.querySelector('#ewKm')),
      transportMode: Boolean(document.querySelector('#ewTransportMode')),
      mode: Boolean(document.querySelector('#ewMode')),
      partB: Boolean(document.querySelector('#ewStart')),
      extension: Boolean(document.querySelector('#ewExtensionCheck')),
      faq: document.querySelector('#toolWorkspace a[href="https://docs.ewaybillgst.gov.in/html/faq_new.html"]') !== null,
      metroAdvisory: document.querySelector('#toolWorkspace a[href="https://docs.ewaybillgst.gov.in/Documents/ewb_metrorail_advisory.pdf"]') !== null
    }));
    if (!ewControls.distance || !ewControls.transportMode || !ewControls.mode || !ewControls.partB || !ewControls.extension || !ewControls.faq || !ewControls.metroAdvisory) throw new Error('E-Way Bill validity / extension controls or official source missing');
    await page.locator('#ewTransportMode').selectOption('metroRail');
    if (!(await page.locator('#ewMetroNote').isVisible()) || !(await page.locator('#ewMetroDocWrap').isVisible())) throw new Error('Metro Rail advisory and mandatory document-number field did not appear');
    await page.locator('#ewKm').fill('200');
    await page.locator('#ewStart').fill('2026-11-30T10:00');
    await page.locator('#ewCalc').click();
    if (await page.locator('#ewOut').isVisible()) throw new Error('Metro Rail calculation must not proceed without a transport document number');
    await page.locator('#ewTransportDocNo').fill('MR-2026-001');
    await page.locator('#ewCalc').click();
    await page.locator('#ewOut').waitFor({ state: 'visible', timeout: 5000 });
    let metroText = await page.locator('#ewOut').innerText();
    if (!metroText.includes('Metro Rail') || !metroText.includes('MR-2026-001')) throw new Error('Metro Rail transport document number was not captured in the validity report');
    let ewText;
    await page.locator('#ewTransportMode').selectOption('rail');
    await page.locator('#ewTransportDocNo').fill('');
    await page.locator('#ewCalc').click();
    if (await page.locator('#ewOut').isVisible()) throw new Error('Rail mode must require a transport document number');
    await page.locator('#ewTransportDocNo').fill('RAIL-2026-001');
    await page.locator('#ewCalc').click();
    ewText = await page.locator('#ewOut').innerText();
    if (!ewText.includes('Railway') || !ewText.includes('RAIL-2026-001')) throw new Error('Rail transport document number was not captured');
    await page.locator('#ewTransportMode').selectOption('road');
    await page.locator('#ewKm').fill('200');
    await page.locator('#ewMode').selectOption('regular');
    await page.locator('#ewStart').fill('2026-11-30T10:00');
    await page.locator('#ewCalc').click();
    await page.locator('#ewOut').waitFor({ state: 'visible', timeout: 5000 });
    ewText = await page.locator('#ewOut').innerText();
    if (!ewText.includes('Planning validity: 1 day') || !ewText.includes('2026-12-01 23:59')) throw new Error('E-Way Bill 200 km one-day midnight expiry calculation failed');
    await page.locator('#ewKm').fill('201');
    await page.locator('#ewCalc').click();
    ewText = await page.locator('#ewOut').innerText();
    if (!ewText.includes('Planning validity: 2 day') || !ewText.includes('2026-12-02 23:59')) throw new Error('E-Way Bill 201 km partial-band calculation failed');
    await page.locator('#ewMode').selectOption('odc');
    await page.locator('#ewKm').fill('21');
    await page.locator('#ewCalc').click();
    ewText = await page.locator('#ewOut').innerText();
    if (!ewText.includes('Planning validity: 2 day')) throw new Error('E-Way Bill ODC 20 km partial-band calculation failed');
    await page.locator('#toolWorkspace details summary').click();
    await page.locator('#ewMode').selectOption('regular');
    await page.locator('#ewKm').fill('200');
    await page.locator('#ewGenerated').fill('2026-11-30');
    await page.locator('#ewFromPlace').fill('Meerut');
    await page.locator('#ewFromState').fill('09');
    await page.locator('#ewFromPin').fill('250001');
    await page.locator('#ewExpiry').fill('2026-12-01T23:59');
    await page.locator('#ewRequest').fill('2026-12-01T16:00');
    await page.locator('#ewRemaining').fill('150');
    await page.locator('#ewRole').selectOption('transporter');
    await page.locator('#ewReason').selectOption('vehicle-breakdown');
    await page.locator('#ewReasonDetails').fill('Vehicle breakdown on highway');
    await page.locator('#ewExtensionCheck').click();
    let ewExtensionText = await page.locator('#ewExtensionOut').innerText();
    if (!ewExtensionText.includes('Within the extension request window')) throw new Error('E-Way Bill extension 8-hour window acceptance failed');
    await page.locator('#ewRequest').fill('2026-12-01T14:59');
    await page.locator('#ewExtensionCheck').click();
    ewExtensionText = await page.locator('#ewExtensionOut').innerText();
    if (!ewExtensionText.includes('Extension request screen not passed')) throw new Error('E-Way Bill extension outside-window rejection failed');
    await page.locator('#ewRequest').fill('2026-12-02T07:59');
    await page.locator('#ewRole').selectOption('transporter');
    await page.locator('#ewExtensionCheck').click();
    ewExtensionText = await page.locator('#ewExtensionOut').innerText();
    if (!ewExtensionText.includes('Within the extension request window')) throw new Error('E-Way Bill exact 8-hour-after-expiry boundary failed');
    await page.locator('#ewRequest').fill('2026-12-02T08:00');
    await page.locator('#ewExtensionCheck').click();
    ewExtensionText = await page.locator('#ewExtensionOut').innerText();
    if (!ewExtensionText.includes('Extension request screen not passed')) throw new Error('E-Way Bill beyond 8-hour-after-expiry boundary failed');
    await page.locator('#ewRequest').fill('2026-12-01T16:00');
    await page.locator('#ewGenerated').fill('2025-10-01');
    await page.locator('#ewExtensionCheck').click();
    ewExtensionText = await page.locator('#ewExtensionOut').innerText();
    if (!ewExtensionText.includes('outside the extension limit')) throw new Error('E-Way Bill 360-day extension limit failed');
    await page.locator('#ewGenerated').fill('2026-11-30');
    await page.locator('#ewRemaining').fill('250');
    await page.locator('#ewExtensionCheck').click();
    ewExtensionText = await page.locator('#ewExtensionOut').innerText();
    if (!ewExtensionText.includes('remaining distance exceeds original distance')) throw new Error('E-Way Bill remaining-distance cap failed');
    await page.locator('#ewRemaining').fill('150');
    await page.locator('#ewRequest').fill('2026-12-01T16:00');
    await page.locator('#ewRole').selectOption('other');
    await page.locator('#ewExtensionCheck').click();
    ewExtensionText = await page.locator('#ewExtensionOut').innerText();
    if (!ewExtensionText.includes('Extension request screen not passed')) throw new Error('E-Way Bill unauthorised requester guard failed');

    await page.goto(base + '/tools.html?tool=einvoice-checker#toolWorkspace', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const heading = document.querySelector('#toolWorkspace h2');
      return heading && heading.textContent.includes('E-Invoice Applicability & 30-Day IRP Checker');
    }, null, { timeout: 30000 });
    const eInvoiceControls = await page.evaluate(() => ({
      entity: Boolean(document.querySelector('#eiEntity')),
      aato: Boolean(document.querySelector('#eiAato')),
      documentDate: Boolean(document.querySelector('#eiDate')),
      reportDate: Boolean(document.querySelector('#eiReportDate')),
      officialMandate: document.querySelector('#toolWorkspace a[href="https://einvoice6.gst.gov.in/content/einvoice-mandate/"]') !== null
    }));
    if (!eInvoiceControls.entity || !eInvoiceControls.aato || !eInvoiceControls.documentDate || !eInvoiceControls.reportDate || !eInvoiceControls.officialMandate) throw new Error('E-invoice applicability controls or official source links missing');
    await page.locator('#eiEntity').selectOption('regular');
    await page.locator('#eiAato').selectOption('10to100');
    await page.locator('#eiType').selectOption('invoice');
    await page.locator('#eiDate').fill('2025-04-01');
    await page.locator('#eiReportDate').fill('2025-04-30');
    await page.locator('#eiCheck').click();
    await page.locator('#eiOut').waitFor({ state: 'visible', timeout: 5000 });
    let eiText = await page.locator('#eiOut').innerText();
    if (!eiText.includes('2025-04-30') || !eiText.includes('Within the 30-day planning window')) throw new Error('E-invoice 1-Apr-2025 example deadline calculation failed');
    await page.locator('#eiReportDate').fill('2025-05-01');
    await page.locator('#eiCheck').click();
    eiText = await page.locator('#eiOut').innerText();
    if (!eiText.includes('BEYOND THE 30-DAY IRP WINDOW')) throw new Error('E-invoice overdue reporting-window check failed');
    await page.locator('#eiAato').selectOption('5to10');
    await page.locator('#eiReportDate').fill('2025-05-15');
    await page.locator('#eiCheck').click();
    eiText = await page.locator('#eiOut').innerText();
    if (!eiText.includes('below ₹10 crore')) throw new Error('E-invoice below-₹10 crore 30-day restriction exception screen failed');
    await page.locator('#eiAato').selectOption('100plus');
    await page.locator('#eiDate').fill('2023-11-01');
    await page.locator('#eiReportDate').fill('2023-11-30');
    await page.locator('#eiCheck').click();
    eiText = await page.locator('#eiOut').innerText();
    if (!eiText.includes('2023-11-30') || !eiText.includes('original 30-day restriction')) throw new Error('Original ₹100 crore reporting restriction timeline failed');
    await page.locator('#eiEntity').selectOption('other');
    await page.locator('#eiDate').fill('2025-04-01');
    await page.locator('#eiReportDate').fill('2025-04-30');
    await page.locator('#eiCheck').click();
    eiText = await page.locator('#eiOut').innerText();
    if (!eiText.includes('Manual entity / exemption review required') || eiText.includes('Last permitted reporting date')) throw new Error('E-invoice entity exclusion guard failed');
    await page.locator('#eiEntity').selectOption('regular');
    await page.locator('#eiAato').selectOption('10to100');
    await page.locator('#eiIrn').selectOption('yes');
    await page.locator('#eiDate').fill('2025-04-01');
    await page.locator('#eiReportDate').fill('2025-05-01');
    await page.locator('#eiCheck').click();
    eiText = await page.locator('#eiOut').innerText();
    if (!eiText.includes('Important inconsistency') || !eiText.includes('IRN status')) throw new Error('E-invoice late IRN consistency warning failed');


    await page.goto(base + '/tools.html?tool=gst-rate-finder#toolWorkspace', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const heading = document.querySelector('#toolWorkspace h2');
      return heading && heading.textContent.includes('GST Rate Finder — Official Notification Verification');
    }, null, { timeout: 30000 });
    const rateUI = await page.evaluate(() => ({
      date: Boolean(document.querySelector('#grDate')),
      prepare: Boolean(document.querySelector('#grPrepare')),
      copy: Boolean(document.querySelector('#grCopy')),
      taxPortal: document.querySelector('#toolWorkspace a[href="https://taxinformation.cbic.gov.in/"]') !== null
    }));
    if (!rateUI.date || !rateUI.prepare || !rateUI.copy || !rateUI.taxPortal) throw new Error('GST rate verification controls or official sources missing');
    await page.locator('#grQuery').fill('01012100');
    await page.locator('#grDate').fill('2026-11-30');
    await page.locator('#grPrepare').click();
    await page.locator('#grOut').waitFor({ state: 'visible', timeout: 5000 });
    const briefText = await page.locator('#grOut').textContent();
    if (!briefText.includes('rate not yet verified')) throw new Error('GST rate brief did not retain unverified status.');
    await page.locator('#toolWorkspace details summary').click();
    await page.locator('#grNotifNo').fill('09/2025-Central Tax (Rate)');
    await page.locator('#grNotifDate').fill('2025-09-17');
    await page.locator('#grEffectiveFrom').fill('2025-09-22');
    await page.locator('#grCgst').fill('2.5');
    await page.locator('#grSgst').fill('2.5');
    await page.locator('#grSourceUrl').fill('https://taxinformation.cbic.gov.in/');
    await page.locator('#grRecord').click();
    await page.locator('#grEvidenceOut').waitFor({ state: 'visible', timeout: 5000 });
    const evidenceText = await page.locator('#grEvidenceOut').textContent();
    if (!evidenceText.includes('not independently verified')) throw new Error('GST rate evidence record lost its unverified warning.');

    await page.locator('#grMode').selectOption('code');
    await page.locator('#grType').selectOption('goods');
    await page.locator('#grQuery').fill('0901');
    await page.locator('#grDate').fill('2026-11-30');
    await page.locator('#grPrepare').click();
    await page.locator('#grOut').waitFor({ state: 'visible', timeout: 10000 });
    const rateBrief = await page.locator('#grOut').innerText();
    if (!rateBrief.includes('rate not yet verified') || !rateBrief.includes('CBIC Tax Information Portal')) throw new Error('GST rate brief did not show the official-source verification status.');
    if (/%/.test(rateBrief)) throw new Error('GST rate finder displayed an unverified percentage.');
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
    await page.goto(base + '/tools.html?tool=gstin-validator#toolWorkspace', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const heading = document.querySelector('#toolWorkspace h2');
      return heading && heading.textContent.includes('GSTIN Validator') && window.ILS_GSTIN_VALIDATOR;
    }, null, { timeout: 30000 });
    const validation = await page.evaluate(() => window.ILS_GSTIN_VALIDATOR.validateGSTIN('27AAACR5055K1Z7'));
    if (!validation.valid) throw new Error('GSTIN validator browser smoke test failed.');
    if (errors.length) throw new Error('Browser runtime errors: ' + errors.join(' | '));
    console.log('PASS: GSTR-2B, HSN/SAC, date-aware GST rate verification and GSTIN direct links open; no unverified GST rate is asserted on mobile viewport.');
  } finally {
    if (browser) await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });