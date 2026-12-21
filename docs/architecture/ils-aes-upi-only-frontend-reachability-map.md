# ILS-AES UPI-Only Frontend Reachability — Static Call-Graph Review

Status: STATIC SOURCE REVIEW ONLY — NOT A LIVE BROWSER TEST
Review date: 2026-12-22
Related PR: #472
Branch source reviewed: main

## 1. Purpose and safety

Determine whether repository frontend source contains direct call paths to the legacy Razorpay implementation, without executing checkout or modifying the existing payment chain.

No browser session, customer account, payment attempt, provider API, webhook, or Edge Function was used. No customer/payment rows were accessed. No source runtime file was changed.

## 2. Shared tools payment branch

In `assets/ils-tools.js`:

- `QR_ONLY_PAYMENT_MODE = true` is currently defined.
- The shared `startRazorpay(...)` path checks `QR_ONLY_PAYMENT_MODE || forceQr`.
- When either is true, it takes the UPI QR/proof flow.
- When both are false, the code calls `sb.functions.invoke('razorpay-payments', { body: { action: 'create', ... } })` and later invokes the same function with `action: 'verify'`.
- The universal service enquiry path explicitly passes `forceQr: true`.
- Other checkout flows also pass `forceQr: true` in the inspected paths.

Therefore, in the current source snapshot, the shared tools payment path is configured to choose UPI QR rather than the Razorpay branch. The Razorpay branch is still present in the same file and could become reachable if the flag or call-site options change.

## 3. Legacy global payment API

`assets/ils-payments.js`:
- defines a Razorpay-backed `startPayment` implementation;
- calls the `razorpay-payments` Edge Function for create and verify;
- exports `window.ILSPayments = { createOrder, startPayment, ensureLogin }`.

`tools.html` and `assistance.html` load `assets/ils-payments.js`.

A repository-wide targeted search did not identify a direct `ILSPayments.startPayment(...)` invocation in the checked source. However, the global is loaded and exposed to page scripts. Absence of a direct repository call is not proof that no other runtime integration, browser console invocation, cached bundle, or external script can call it.

## 4. Deployed endpoint relationship

Both Production and TEST have active `razorpay-payments` and `razorpay-webhook` Edge Functions. The functions are therefore deployed, irrespective of whether the current frontend path chooses to call them.

This source review cannot establish whether Razorpay secrets are configured, whether the endpoints have been called, or whether the provider dashboard contains an active webhook URL. Secret values were not read and no endpoint was invoked.

## 5. UPI-only conclusion

**Current frontend source is configured for UPI QR in the shared tools flow, but the stronger end-to-end claim “Razorpay is unreachable everywhere” is NOT VERIFIED.**

Evidence:
- shared tools flag is true;
- universal enquiry explicitly forces QR;
- legacy Razorpay branch remains in `assets/ils-tools.js`;
- `assets/ils-payments.js` exposes a global Razorpay API and is loaded by two pages;
- Razorpay Edge Functions remain active in both Supabase projects.

Do not remove the legacy global, edit the flag, delete the branch, disable Edge Functions, or change secrets as part of this audit. Those would alter existing working code/runtime and require a separately approved, regression-tested change.

## 6. Next evidence required

1. Owner review of all production HTML/script sources and any externally injected scripts or CDN bundles.
2. Read-only metadata confirmation of whether Razorpay provider webhook registration and required secret names exist, without reading secret values. This requires explicit scope approval before querying secret metadata.
3. Browser-level synthetic test in a disposable isolated environment proving the current UI selects UPI and does not invoke Razorpay; do not run against Production.
4. Separate human decision whether the active legacy Razorpay backend should remain as a dormant compatibility path or be formally decommissioned. No change is authorized by this report.

## 7. Non-actions

No payment route, source file, function, secret, webhook, database object, Production/TEST setting, or existing working chain was changed. No customer or payment data was accessed.

**Gate: HOLD — current UPI path observed; total Razorpay unreachability not proven.**
