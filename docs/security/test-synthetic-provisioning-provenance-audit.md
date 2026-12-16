# TEST Synthetic Provisioning — Provenance and Legacy Record Audit

**Scope:** isolated Supabase TEST project only. This is a forensic record, not a migration or deployment instruction.

## Executive result

The TEST database contains three provisioning claims marked `COMPLETED`. A read-only pass against the current canonical identity validator rejects all three. Two records have a linked Auth user with matching synthetic metadata; one does not. All three claim bindings are expired, and none has a currently approved latest binding.

Do not interpret the historical `COMPLETED` label as verified identity evidence. Do not renew approvals, repair Auth links, create identities, issue JWTs, reconcile claims, or create assignments based on these records.

## Historical SQL provenance recovered from TEST migration ledger

The following exact migration ledger entries were present in `supabase_migrations.schema_migrations`:

| Version | Ledger name | Recorded purpose |
|---|---|---|
| 20260909044403 | action_556_synthetic_auth_provisioning_gate | Initial TEST-only provisioning gate |
| 20260909044526 | action_557_auth_provision_operator_gate | Operator gate table and service-role check |
| 20260909044551 | action_557a_fix_auth_gate_ambiguity | Corrected operator gate check |
| 20260909044732 | action_558_synthetic_user_provision_request | Synthetic request table and preparation RPC |
| 20260909044859 | action_559_synthetic_provision_approval_binding | Approval binding, nonce, snapshot and expiry |
| 20260909045055 | action_560_synthetic_provision_consumption_guard | Single-use consumption audit and guard |
| 20260909052652 | action_562_controlled_approval_lifecycle_fixture | Non-identity lifecycle fixture |

The original SQL statements are retained in the TEST migration ledger. These entries were not found as matching migration source files in the current GitHub default branch during this audit. GitHub code searches for the relevant preparation/validator function and migration names returned no source-file matches. The historical statements should be exported and checksum-verified before any source restoration is proposed.

## Confirmed email-domain contract change

The initial preparation RPC in migration 558 generated addresses under `@test.invalid`.

A later ledger entry, version `20260911205703` (`fix_test_synthetic_auth_email_domain`), replaced that preparation RPC to generate addresses under `@gmail.com`. Version `20260911210010` (`align_synthetic_auth_resolver_email_domain`) aligned the read-only existing-identity resolver with the Gmail-domain contract.

The current identity validation contract expects the Gmail-style synthetic address pattern. The completed legacy record with the malformed/legacy email was created at 2026-09-11 20:26 UTC, before the email-domain correction recorded at 20:57 UTC that day. That same record has no linked Auth identity. This temporal ordering is consistent with a pre-fix legacy record, but does not prove the email change caused the missing identity. The other two COMPLETED records use the current pattern and have matching synthetic Auth metadata. Three additional claim records are marked EXPIRED; their bindings are also expired, and they have no linked Auth identity.

## Additional lifecycle hardening recorded in TEST

The migration ledger also contains later lifecycle controls, including:

- 20260910072153 — direct mutation revocations for provisioning state tables.
- 20260910073106 — guarded request and approval state transitions.
- 20260910074331 — authenticated explicit operator approval writer.
- 20260910091147 — single-flight claim table and initial claim protocol.
- 20260910093432 — claim table privilege hardening.
- 20260910093740 — reconciliation contract.
- 20260910114033 — commit protocol.
- 20260910120107 — read-only identity validation.
- 20260911164941 through 20260911165422 — 1085 validator, reconciliation compatibility, hostile safety matrix and finalizer.
- 20260911174454 and 20260911174919 — existing-identity resolver and single-flight claim v2.
- 20260911205703 and 20260911210010 — preparation/resolver email-domain alignment.

These entries show that the lifecycle was repeatedly hardened after the initial request/binding schema. The live TEST definitions and ledger history must be compared before reconstructing any missing source files.

## Sanitized read-only audit of legacy claims

| Check | Result |
|---|---:|
| Claims marked COMPLETED | 3 |
| Linked Auth user present | 2 |
| Synthetic Auth metadata and request mapping match | 2 |
| Request email matches current synthetic pattern | 2 |
| Claim-to-binding relationship matches | 3 |
| Binding currently unexpired | 0 |
| Claim operator currently active | 3 |
| Latest binding currently approved and unexpired | 0 |

Separate aggregate review also found three EXPIRED claim records: one with the legacy email pattern and two with the current pattern. All three lack a linked Auth identity and have expired bindings. No raw email addresses, UUIDs, hashes, operator identifiers, credentials or JWT material are included in this report.

## GitHub source search boundary

The default-branch search for the preparation function and named validator migration returned no matching source files. The TEST-only provisioning console exists as `ils-test-synthetic-provision.html` and documents an authenticated operator workflow (authenticate, prepare, explicit approval, provision). Related later PRs #270 and #271 concern the professional-auth handoff and operator console; they are adjacent implementation history, not proof that the missing original migration sources were restored.

## Safe next actions

1. Export each relevant TEST ledger statement without executing it; retain version, name, exact statement bytes and digest.
2. Recover matching historical Git commits/PRs or a verified source archive, then compare byte-for-byte with the ledger statements.
3. Compare the current live definitions with the full migration sequence, including later hardening and retirement entries.
4. Build disposable PostgreSQL regression tests for the complete request → approval → claim → identity binding → commit/reconciliation lifecycle.
5. Only then propose a TEST-only source-restoration PR. Keep historical migrations out of the normal Production migration stream unless a separately reviewed, production-safe migration is intentionally designed.

## Explicit non-actions

This audit performed no provisioning, approval renewal, identity creation, JWT issuance, claim reconciliation, assignment, notification send, schema mutation or Production operation. The audit itself is documentation only and does not change TEST or Production state.
