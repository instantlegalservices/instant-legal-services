# GST Reconciliation Action Planner

## Purpose
Create a proposed work plan from a verified exception-analysis result. It is an isolated planning utility, not an operational task-management integration.

## Inputs
- Exception analysis with fixture provenance and semantic review status.
- Caller-approved action templates keyed by exception code.
- Explicit due dates for each code that has an approved action template.

## Outputs
- One proposed task per exception row with matching template.
- Role-based owner suggestion only; no person is assigned.
- Checklist items, priority, due date and pending resolution evidence fields.
- Unmapped exceptions remain in an unplanned/manual-review queue.

## Resolution controls
- Status is limited to open, in progress, blocked or resolved.
- A task cannot be marked resolved until every checklist item is complete and a reviewer, evidence reference and SHA-256 are supplied.
- Task update validation is in-memory only and does not persist anything.

## Guardrails
- No automatic assignment, notification, external action or persistence.
- No tax calculations, return filing, GSTN API calls or legal/tax advice.
- Due dates and action templates are caller-supplied; the planner does not invent statutory deadlines.
- Fixture identifiers and hashes bind proposed tasks to the reviewed source.

## Scope
Isolated utility, tests and documentation only. No UI, live tool wiring, Supabase, database, Production, pricing, payments or deployment changes.
