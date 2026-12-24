# ILS Repository SEO Architecture — Read-only Audit and Prioritized Backlog

**Audit mode:** Repository-only, read-only source inspection.  
**Inspected revision:** PR #483 branch `ai/ils-aes-g1-deterministic-policy-evaluator-20261222`, source head observed before this report: `5603b09af6eec24ebe378eaae47e803c668ce5b7`.  
**Status:** Findings are source-level observations, not a live website/search-engine audit. No files were changed during inspection.

## 1. Executive summary

The repository contains a substantial static SEO system rather than a blank SEO implementation. Evidence includes root-level static HTML, generated state/district/court/practice pages, service-registry pages, a sitemap composer, location registry integration, an advocate-route ownership manifest, and multiple focused test/workflow files.

The inspected sitemap contains **202 URL entries**, with no duplicate `<loc>` values and no non-canonical host values in the inspected file. It already covers 31 `/services/` routes, 26 advocate routes, 13 district routes, 5 state routes, 13 court routes, 28 practice routes and 21 law-guide routes.

The highest-priority work is not to generate more pages. It is to tighten deployment artifact scope and scheduled SEO automation, then reconcile the public indexable page inventory with the sitemap and strengthen content/metadata quality gates.

## 2. Scope and limitations

Inspected repository tree and selected source files at the recorded branch revision:
- `index.html`, `robots.txt`, `sitemap.xml`;
- `scripts/generate-seo-pages.js`, `scripts/generate-service-seo-pages.js`, `scripts/sync-advocate-sitemap.js`;
- `scripts/location-sitemap.js`, `scripts/location-sitemap-writer.js`, `scripts/sitemap-composer.js`, `scripts/sitemap-composer-writer.js`;
- representative district, state, court, practice, service, catalogue and legal-topic pages;
- related GitHub Actions workflows and SEO test scripts.

Not inspected: live HTTP responses, rendered production HTML, Google/Bing indexing, Search Console, GA4, analytics, real ranking/keyword data, production/TEST Supabase records, private advocate/customer data, credentials or deployment artifact contents. Tests were read, not executed. No claim is made that the current deployed website exactly matches this repository revision.

## 3. Verified strengths

### 3.1 Existing technical SEO foundation
- Homepage declares language, title, description, index/follow, canonical and Open Graph fields.
- Root `robots.txt` declares a sitemap and disallows selected administrative/portal/source paths from crawler access.
- Static sitemap is parseable by a simple source inspection and contains 202 canonical-host URLs with no duplicate URL entries.
- Representative district/state/court/practice pages have distinct titles, descriptions, canonical URLs, index/follow directives and JSON-LD.
- Service registry contains 20 entries. Its generator checks slug/title/H1 uniqueness, minimum description length, document checklist bounds, and (for newly generated pages) a minimum section/word threshold.
- Advocate generator filters to records marked approved and public before building public profile/location/practice pages. It writes a generated-route ownership manifest and limits stale-profile cleanup to previously owned advocate routes.
- Location sitemap and canonical sitemap composer include strict URL/host/route/size validation and deterministic output. Writer code validates the complete output before temporary-file creation and atomic replacement.
- Dedicated regression scripts cover service pages, location sitemap, sitemap composition and writer behavior. Workflows exist for multiple location, GST and commercial SEO checks.

These are repository design/code observations only; no test pass or live behavior is implied.

## 4. Prioritized findings

### P1 — Static deployment artifact uses the repository root

**Evidence:** `.github/workflows/deploy-pages.yml` uploads the website artifact with `path: .`. The repository tree includes public-site candidates alongside `supabase/`, `scripts/`, `tests/`, `docs/`, and administrative/portal source files. `robots.txt` disallows `/supabase/`, but robots directives are crawler instructions, not access control.

**Risk:** A repository-root artifact can unintentionally package files that are not intended to be public website assets. The actual uploaded artifact contents and live exposure were not inspected, so exposure is a risk to verify, not a confirmed disclosure.

**Required action:** Before any release, inspect the exact Pages artifact manifest. Create an explicit static publish directory/allowlist containing only intended public assets and routes; exclude source, migrations, functions, tests, internal docs, workflow files, local tooling and private/admin material unless intentionally public. Add a CI assertion that rejects forbidden paths from the artifact. Do not rely on robots.txt or noindex for confidentiality.

**Acceptance:** Artifact manifest is reviewed and contains only approved public files; forbidden-path test fails closed; deploy preview is checked before release.

### P1 — Scheduled SEO generator can push broad working-tree changes directly to main

**Evidence:** `.github/workflows/generate-seo-pages.yml` has a daily schedule and manual dispatch, requests `contents: write`, runs the dynamic generator and advocate sitemap sync, then executes `git add .`, commits and pushes to the checked-out branch. The workflow's path filters cover the generator/sync workflow paths, but the scheduled run is independent of those filters.

**Risk:** The automation can commit unrelated workspace changes because staging is repository-wide. It also bypasses a human PR review for generated SEO output. The generator consumes an external advocate feed and can update generated pages/manifest and remove stale routes previously claimed by its manifest. Existing path ownership checks reduce deletion scope but do not replace review of the generated diff.

**Required action:** Prefer a bot branch plus Draft PR, not direct push to main. Stage only explicitly generated paths (approved page roots, manifest and sitemap); fail if any out-of-scope path changes. Add dry-run/diff summary, route-count bounds, deletion preview, source-feed provenance, duplicate/canonical checks and mandatory review for material page removals or content changes. Pin third-party Actions to reviewed immutable SHAs as part of supply-chain hardening.

**Acceptance:** Scheduled generation opens a bounded PR; no direct main push; generated diff path allowlist is enforced; unexpected deletions or route spikes fail closed.

### P2 — Public indexable catalogue hub is missing from sitemap

**Evidence:** `catalog/index.html` declares `index,follow` and canonical `https://instantlegalservices.in/catalog/`. The inspected `sitemap.xml` contains 202 entries but does not contain that canonical URL. Other non-listed examples inspected (`catalog/full.html`, `popular-assistance.html`, `passport.html`, admin/client/professional portal pages) declare noindex/nofollow, so their omission is consistent with their current directives.

**Risk:** A canonical public hub is not represented in the submitted sitemap inventory. Internal links may still allow discovery; this is not proof of deindexing.

**Required action:** Add `/catalog/` to the canonical sitemap through the approved sitemap source/composer process, or explicitly document why it should not be indexable and align its robots/canonical policy. Add a regression assertion that every approved indexable hub route is present in the sitemap.

**Acceptance:** Catalog route decision is recorded; sitemap parity test covers approved indexable pages; no noindex/private route is added.

### P2 — Service SEO generator has a separate validation path from advocate/location SEO

**Evidence:** `services/service-registry.json` contains 20 service entries. `scripts/generate-service-seo-pages.js` validates slug/title/H1 uniqueness and minimum description/document/section requirements. For existing files, its `--check` branch checks canonical, H1, description and registry checklist values; the minimum section/word threshold is applied when generating a missing page, not as a comprehensive quality test for every existing page. `scripts/test-service-seo-pages.js` checks 19 detailed routes plus hub/legacy routes and important service disclosures.

**Risk:** Registry-level structural checks do not establish that every existing page has sufficiently distinct, current, helpful content, correct intent, accurate legal claims, no cannibalization or useful local relevance. The inspected workflow set did not establish a single unified gate that always runs this complete service-page test together with the other SEO gates.

**Required action:** Build a single read-only SEO quality gate that runs the service page test, generator `--check`, sitemap parity, canonical/title/description/H1 uniqueness, duplicate/near-duplicate content review, internal-link validation and legal-source freshness checks. Add explicit workflow coverage and report the exact tested commit. Keep legal content review separate and mandatory for substantive legal claims.

**Acceptance:** Unified workflow is demonstrably triggered for registry, page, generator, sitemap and relevant template changes; it reports independent sub-results and exact revision.

### P2 — Generated geographic/practice pages need a value and eligibility quality gate

**Evidence:** `scripts/generate-seo-pages.js` derives state, district, court and practice collections from approved/public advocate records, then emits indexable pages with location/practice-specific titles, descriptions, canonical URLs and LegalService JSON-LD. Representative district pages use a consistent template and contain advocate cards, related represented areas, service discovery and no-guarantee/informational disclosures.

**Risk:** The source logic establishes that pages are derived from approved/public profiles; it does not, by itself, establish that every generated page offers enough unique user value, current local availability or verified local-office status. The current template's LegalService label and location schema must not be interpreted as proof of a staffed office or an ILS branch. Similar template text across pages may be appropriate for a directory, but needs quality review rather than automatic mass-indexing.

**Required action:** Add per-page eligibility evidence: count and freshness of public profiles, verified jurisdiction/coverage, unique local information, useful links and last review. Distinguish advocate practice area/district association from an ILS office or guaranteed service availability. Consider noindex/consolidation for pages below an approved quality threshold; never generate pages solely from keyword/location combinations.

**Acceptance:** Every indexable geographic page passes a documented minimum-value rubric and factual schema review; no fabricated office/availability claims.

### P3 — Sitemap and page inventory need a two-way parity test

**Evidence:** Existing tests validate several sitemap composer invariants (canonical host, duplicates, route validity, sorting, historical route exclusion) and service/location page routes. The repository has 214 HTML files in the inspected tree and a 202-URL sitemap; several excluded HTML files intentionally declare noindex/nofollow, while `catalog/index.html` is an indexable canonical page absent from the sitemap.

**Risk:** Separate tests can miss cross-system drift between route generation, robots directives, canonical targets, generated ownership manifests and the final sitemap.

**Required action:** Add a deterministic repository inventory check: (a) every approved indexable canonical route appears once in sitemap; (b) every sitemap URL maps to a present public file/route; (c) no noindex, private, redirected or disallowed path is included; (d) canonical and sitemap host/path agree; (e) all generated route manifests match actual generated files. Exemptions must be explicit and reviewed.

**Acceptance:** Two-way parity test produces a machine-readable exception list and fails on unreviewed drift.

### P3 — Multilingual SEO signals need an explicit policy

**Evidence:** Homepage declares `lang="hi-IN"`, while representative generated pages and service pages declare `lang="en-IN"`; the homepage has a language-selection experience in the page source. No complete language-variant URL/hreflang policy was established by the limited inspection.

**Risk:** This is not automatically an error: a page's declared language should match its actual primary content. But if equivalent Hindi and English pages are published at separate URLs, canonical/hreflang relationships and reciprocal links need a consistent strategy. Do not add hreflang merely because a language toggle exists.

**Required action:** Inventory actual language variants and their URLs, verify rendered primary language, then define canonical/hreflang and internal-link rules only for genuine equivalent variants. Keep each page's `lang` truthful.

**Acceptance:** Every published language variant has verified content language, self-canonical policy and reciprocal hreflang only where a true alternate exists.

## 5. Existing architecture map

- **Static root:** HTML pages and assets; GitHub Pages workflow currently uploads repository root.
- **Dynamic advocate SEO:** `generate-seo-pages.js` reads an environment-configured advocate API, filters approved/public profiles, creates advocate/state/district/court/practice pages and updates an ownership manifest.
- **Service SEO:** JSON registry → `generate-service-seo-pages.js` → `services/<slug>/index.html` plus root sitemap update.
- **Location SEO:** validated Location Registry feed → location sitemap generator/writer.
- **Canonical sitemap:** existing static sitemap + current location registry routes + historical-route exclusion through composer/writer; advocate routes are synchronized from the ownership manifest.
- **Quality gates:** focused Node scripts and GitHub Actions workflows exist but need a consolidated inventory/parity gate.

## 6. Recommended implementation order

1. **Release artifact safety:** inspect artifact manifest and enforce public publish allowlist.
2. **SEO automation safety:** remove broad `git add .` and direct-to-main generation; use bounded PR and deletion review.
3. **Sitemap parity:** add the approved `/catalog/` decision and automated indexable-page/sitemap parity.
4. **Unified SEO gate:** connect service, location, advocate and sitemap validations without changing their working logic.
5. **Geographic page quality:** verify profile freshness, unique value and local representation semantics.
6. **Multilingual policy:** inventory actual Hindi/English variants before any hreflang/canonical changes.
7. **Live validation only after separate approval:** bounded public crawl and read-only Search Console/analytics inspection if authorized.

## 7. Change safety

This audit recommends no immediate code/configuration mutation. Do not change sitemap, robots, canonical, route names, redirects, metadata, generated pages, workflows, deployment paths, database or public content until a separate implementation scope is approved and the proposed diff is reviewed. Preserve existing routes and working ILS features. No payment or UPI code is in scope.

## 8. Evidence and closure

The findings above are grounded in the recorded repository revision and the inspected file set. They do not prove current production behavior, crawl/index status, ranking, traffic, conversion or security exposure. No tests were executed in this audit; test files/workflows were inspected only. Any remediation must have a focused regression test, exact-head CI, independent review and release approval.

**Audit outcome:** Repository-only initial SEO audit complete; prioritized backlog ready. Live SEO status: NOT CHECKED. Deployment artifact exposure: NOT VERIFIED. G1 remains DESIGN ONLY / OPEN / HOLD.
