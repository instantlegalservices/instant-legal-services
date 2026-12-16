# Recovered TEST E2E Edge Function Source Mirrors

Date: 2026-12-16. Environment audited: TEST project only.

## Recovery
These deployed TEST source files were absent from GitHub main and have now been restored as exact snapshots:
- `ils-customer-action-e2e-real`, application version 4; active registry digest `4b781c1bbfcaaffcdd4fa316c75765af927bdc14e0d549a46244f1bf1bbd70ff`.
- `ils-document-e2e-real`, application version 2; active registry digest `b1f47997d9089ba9601ed22d5c229f116e3fe4e7d8ae4d40ef35ca6ccb65a4b0`.
- `ils-notification-e2e-real`, application version 3; active registry digest `8fae2850a7e38f69d576d7c43ee891fd970676d5e6834e25d7280d1eb83baa35`.

The files are deployed TEST snapshots, not new implementations. No runtime behavior or deployment registry was changed.

## Observed behavior
- Customer Action authenticates the bearer token, checks active deployment provenance, runs its provenance precheck, and inserts only UNVERIFIED evidence. It remains HOLD until separate verification/binding succeeds.
- Document authenticates the bearer token, checks the active deployment registry and document contract, describes a non-persisted synthetic fixture, and inserts only UNVERIFIED evidence. The active real-authenticated bridge prohibits synthetic/fixture-only evidence. The historical verified record remains quarantined.
- Notification intentionally returns HOLD with `SYNTHETIC_NOTIFICATION_FIXTURE_REQUIRED`; it performs no database mutation and claims no delivery evidence.

## Safety
No endpoint was invoked. No evidence, identity, JWT, customer record, document, notification or payment was created or modified. No TEST database mutation and no Production change. This PR restores source snapshots and adds static regression/type-check coverage only.

## Next work
Document E2E needs a reconciled contract: preflight prohibits real upload, persistence, external transmission and customer data, while the active bridge prohibits synthetic/fixture-only evidence. Do not loosen these controls merely to increase release counts. Define an approved non-customer-data verification path first, then implement/test in a disposable environment.
