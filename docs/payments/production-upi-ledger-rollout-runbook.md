# Production UPI Payment Ledger Rollout & Rollback

## Scope and invariants

- Migration: `20261206210000_record_verified_upi_payment_ledger_production.sql`
- RPC: `public.ils_admin_verify_upi_payment_proof(uuid,text,text)`
- Production event storage uses `payment_events.payload` (not TEST's `data`).
- Payment mode remains manual UPI only. Do not introduce a payment gateway.
- This procedure is a Production database change. Run only in an approved maintenance window with an authorized operator.
- Do not classify historical test proofs as revenue or backfill them without independent bank/UPI statement reconciliation.

## Preflight (read-only)

1. Confirm the deployed application commit and migration file hash.
2. Confirm the target project is Production and take a fresh database backup / confirm point-in-time recovery.
3. Record current RPC definition and ACLs. The rollback SQL in this directory restores the pre-rollout RPC definition captured before migration.
4. Confirm the expected Production schema: `payment_events.payload`, required payment/order/service-request columns, and current admin RPC grants.
5. Snapshot counts for pending/verified/rejected proofs, payments, payment events, paid orders, and entitlements. Record the timestamp and totals.
6. Confirm no pending proof has owner, amount, currency, order-status, or service-request mismatch.
7. Stop if any schema, ACL, count, or ownership result differs from the reviewed baseline.

## Apply

1. Apply the migration using the repository's approved Supabase migration/deployment process. Do not paste a partial function body into the SQL editor.
2. Re-read the RPC definition and ACLs. Confirm it is SECURITY DEFINER, retains `search_path=public, pg_temp`, retains authenticated and service_role execution, and does not grant anon/PUBLIC.
3. Run the static Production schema contract.
4. Use a controlled, genuine low-value UPI payment created for this verification. Verify the transaction independently in the receiving bank/UPI app before approving its proof.
5. Confirm exactly one `payments` row, one `upi_payment_verified` event in `payment_events.payload`, one active entitlement, and paid order/service-request statuses.
6. Confirm replay is blocked and a rejected proof creates no payment/event/entitlement.
7. Reconcile the amount against the bank/UPI statement. Only then classify it as received revenue.

## Rollback

1. Stop admin proof-verification actions during rollback.
2. Apply `supabase/rollback/20261206210000_restore_pre_ledger_upi_verifier.sql` as one transaction through the approved database change process.
3. Re-read the RPC definition and ACLs; verify the original verifier is restored and authenticated/service_role grants remain, while anon/PUBLIC remain denied.
4. Verify admin page loads and pending proofs remain reviewable.
5. Do not delete ledger rows, events, entitlements, or alter paid order states during rollback. Those are financial/audit records. Investigate and reconcile them separately.
6. Record the failure, migration version, timestamps, and before/after counts.

## Stop conditions

- Any mismatch in the Production schema or RPC grants.
- Any failed admin verification / replay / rejected-proof test.
- Any duplicate ledger row or event.
- Any unexplained change in existing payment/order/entitlement counts.
- Any evidence that the payment is not independently visible in the receiving UPI/bank account.
