# GST tool execution-to-settlement integration audit

## Verified browser behavior (main branch snapshot, 2026-12-01)
- `assets/ils-tools.js` calls `consumeProfessionalToolUse(slug)` at the beginning of `open(slug)`, before the tool renderer is selected. Opening a tool therefore consumes quota before the user has entered inputs or received a result.
- The current `logRun` helper persists tool history only when a particular tool handler calls it. Static source inspection found 42 distinct hard-coded `logRun` tool slugs, not universal coverage for the full catalog.
- GST tools are not uniformly covered by this history hook. The GST reconciliation handlers and several classification/document/checklist workflows cannot be assumed to produce a `logRun` event. Therefore `logRun` cannot be treated as a complete or authoritative successful-execution signal.
- The UI has multiple renderer families and asynchronous handlers. A renderer opening successfully is not equivalent to a calculation/report execution succeeding.

## Integration decision
Do not replace the current browser quota call with reserve-at-open plus settle-at-render until each monetised tool has an explicit, verified completion boundary. A future integration should:
1. Reserve immediately before the user-triggered calculation/report action, not merely when opening the tool.
2. Settle `succeeded` only after the tool has produced and validated its output; settle `failed` for handled execution failures.
3. Keep a per-execution idempotency key and canonical lowercase SHA-256 request fingerprint.
4. Cover all GST execution paths explicitly, including CSV reconciliation, classification, invoice/document generation and guided workflows.
5. Test refresh, duplicate clicks, retries, tab closure, network interruption and expired reservations.
6. Avoid storing raw taxpayer data in reservation keys, fingerprints or usage events.

## Release boundary
PR #262 adds only the database contract. It does not change `assets/ils-tools.js`, existing UPI checkout, report unlock or Production. The isolated TEST project previously audited does not contain the professional usage tables/RPCs, so it is not currently a compatible E2E target. No migration should be applied until a schema-compatible TEST environment is provisioned and all required tests pass.
