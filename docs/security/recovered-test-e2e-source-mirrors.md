# Recovered TEST E2E Edge Function Source Mirrors

Date: 2026-12-16. Environment audited: TEST project only.

## Recovery
The following deployed TEST Edge Function source files were absent from GitHub main and have now been restored as exact source mirrors:
- `ils-customer-action-e2e-real`, application version 4; active registry digest `4b781c1bbfcaaffcdd4fa316c75765af927bdc14e0d549a46244f1bf1bbd70ff`.
- `ils-document-e2e-real`, application version 2; active registry digest `b1f47997d9089ba9601ed22d5c229f116e3fe4e7d8ae4d40ef35ca6ccb65a4b0`.
- `ils-notification-e2e-real`, application version 3; active registry digest `8fae2850a7e38f69d576d7c43ee891fd970676d5e6834e25d7280d1eb83baa35`.

The files are snapshots of deployed TEST sources, not new implementations. No runtime behavior or deployment registry was changed.

## Observed behavior and release implications
- Customer Action authenticates the bearer token, checks active deployment provenance, runs the provenance precheck, and inserts only UNVERIFIED evidence. It remains HOLD until a separate verification/binding process succeeds.
- Document authenticates the bearer token, checks the active deployment registry and document contract, describes a non-persisted synthetic fixture, and inserts only UNVERIFIED evidence. Its fixture-only evidence cannot be treated as genuine evidence under the current active bridge contract, which explicitly sets `fixture_only_allowed=false` and `synthetic_allowed=false`. The historical verified record remains quarantined.
- Notification authenticates the bearer token but intentionally returns HOLD with `SYNTHETIC_NOTIFICATION_FIXTURE_REQUIRED`; it performs no database mutation and does not claim delivery evidence.

## Safety
- No endpoint was invoked.
- No evidence, identity, JWT, customer record, document, notification or payment was created or modified.
- No TEST database mutation and no Production change.
- This PR only restores version-controlled source snapshots and adds static regression/type-check coverage.

## Next required engineering work
Document E2E needs a reconciled contract: the current preflight prohibits real upload, persistence, external transmission and customer data, while the active real-authenticated bridge prohibits synthetic/fixture-only evidence. Do not loosen these controls merely to make the release count pass. Define an approved non-customer-data verification path first, then implement and test it in a disposable environment.
