# GST Reconciliation Resolution Verification & Audit Trail

## Purpose
A Node.js audit-chain utility for task lifecycle events. Each event is SHA-256 chained to the preceding event, making accidental or unauthorised edits detectable when the chain is verified.

## Event controls
- Task creation must be first and carries fixture ID, SHA-256 and tool version.
- Assignment, status, checklist, evidence, resolution and reopening events use explicit allowlisted fields.
- Sequence number, task ID, UTC timestamp, actor ID and previous event hash are integrity-bound.
- Resolution requires all checklist items complete, evidence reference/hash and a reviewer distinct from the acting operator.
- Reopening a resolved task requires a reason code.

## Important boundaries
- Hash chaining is tamper-evident, not proof of actor identity, trusted time, non-repudiation or immutable storage.
- The event chain is returned in memory only; this utility does not persist, sign, timestamp externally, notify or assign users.
- Production use requires authenticated actor identities, server-side authorization, trusted timestamps, append-only storage, retention controls and independent security review.
- Evidence references should be opaque IDs; never put GSTINs, names, invoice values, passwords or raw CSV content in event data.

## Scope
Node.js utility, tests and documentation only. No UI, task service wiring, Supabase, database, Production, pricing, payments or deployment changes.
