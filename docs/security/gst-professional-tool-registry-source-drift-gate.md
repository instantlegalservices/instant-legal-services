# GST professional-tool registry source-drift gate

**Status: HOLD — registry evidence is stale against the reviewed PR #267 source tree.**

**Review date:** 2026-12-03  
**Reviewed ref:** `2e5a0fde0de001fd46cfc3c3e229d5ff03318ee8` (PR #267 head)  
**Scope:** read-only GitHub source inspection and documentation only. No runtime code, database, UI, UPI/payment, or deployment changes.

## Evidence

The registry at `docs/security/gst-professional-tool-execution-registry.json` records these source blob hashes:

| File | Hash recorded in registry | Hash fetched at reviewed PR #267 head |
|---|---|---|
| `assets/ils-tools.js` | `e1a50d315663b60c5b6f7a1d53a8a751e4f7d192` | `8d40e1ab7f24f7fd0bf3a53e9a59ae8a7330d508` |
| `assets/ils-tools-catalog.js` | `49bb2e6b8c5dfbdf7f2a615eb849435876b55c06` | `056e9772bffc18c06a8c64dc5937192457060ce7` |

Both recorded hashes differ from the file blobs returned by GitHub for the reviewed ref. Therefore the registry's 208-entry inventory, 207 unique-slug count, handler assignments, and PR #267's 32-action mapping cannot be treated as verified against this source tree without a fresh deterministic regeneration and review.

This is a provenance mismatch, not proof that the current JavaScript is broken. It is also not evidence that the recorded mapping is necessarily wrong; it means the mapping's source snapshot is not the same as the code now being reviewed.

## Required remediation before quota implementation

1. Re-run the catalogue/handler inventory against the exact source blobs at the intended integration base.
2. Record the newly fetched blob SHAs and deterministic generation command/version.
3. Recompute catalogue entry count, unique slugs, duplicate collisions, explicit handler mappings, and generic fallback coverage from those exact blobs.
4. Re-audit every GST action boundary and exact catalogue-slug propagation, especially shared handlers and mode/type-derived history slugs.
5. Add a CI provenance check that fails if either source blob SHA differs from the registry's recorded source snapshot.
6. Keep every action marked unverified and quota wiring blocked until the above checks and authenticated TEST professional E2E pass.

## Safety invariants retained

- Opening a tool must not consume a free use.
- The 50-use allowance remains restricted to authenticated, server-verified, approved and onboarded ILS professionals.
- Public user access and paid policy remain unchanged.
- Existing UPI checkout, payment proof, verification and unlock flow remain unchanged.
- No taxpayer/client content or personal data belongs in idempotency keys, fingerprints, or telemetry.
- No frontend quota wiring, database migration, TEST provisioning bypass, or Production change is authorized by this audit.

## Release decision

**Do not merge this documentation branch as implementation approval. Do not wire quota execution yet.** Treat source provenance as an additional blocking gate and regenerate the registry before relying on any inventory or action mapping.
