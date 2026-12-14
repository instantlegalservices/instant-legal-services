# Admin Storage Cleanup Retry — TEST Deployment Runbook

## Scope and safety

- TEST project only: `bgsbuepolooybdqrzmoa`.
- Do not run against Production.
- PR #341 must remain unmerged until reviewed.
- Do not run the worker until the migration and Edge Function have both been deployed to TEST and the checks below pass.
- Do not create a paid Supabase development branch for routine migration testing when the disposable GitHub Actions PostgreSQL job is sufficient.

## Zero-cost pre-deployment verification

The pull request runs `.github/workflows/test-admin-storage-cleanup-retry-postgres.yml` against a fresh PostgreSQL 16 service container. It is discarded with the GitHub Actions job and uses synthetic records only; it does not connect to either Supabase project.

The job executes the actual migration and verifies all four Admin deletion branches, transactional queue insertion/rollback, active-path idempotency, completed-path reuse, stale lease recovery, allowlisted buckets, and service-role-only RPC grants. This is database integration evidence, not proof that the deployed Supabase Storage API or Edge Function can remove a real object. Keep the TEST Storage/worker exercise below as a separate deployment gate.
- Use the Supabase Dashboard migration SQL editor or the approved migration pipeline. Configure `ILS_STORAGE_CLEANUP_WORKER_TOKEN` as a high-entropy Edge Function secret, separate from `SUPABASE_SERVICE_ROLE_KEY`; keep both server-side and never expose either in browser code, logs, screenshots, or CI output.

## Preflight (read-only)

Run each query separately and save the result with the deployment record.

```sql
select to_regclass('public.ils_admin_deletion_audit') as deletion_audit,
       to_regclass('public.ils_admin_users') as admin_users,
       to_regclass('public.advocate_registrations') as advocate_registrations,
       to_regclass('public.professional_join_requests') as professional_join_requests,
       to_regclass('public.client_requirements') as client_requirements,
       to_regclass('public.orders') as orders,
       to_regclass('public.client_matter_documents') as client_matter_documents,
       to_regclass('public.ils_storage_cleanup_queue') as cleanup_queue;

select id, name, public
from storage.buckets
where id in ('advocate-photo-pending','payment-proofs','client-matter-documents')
order by id;

select pg_get_functiondef(
  'public.ils_admin_delete_data(text,text,uuid)'::regprocedure
);
```

Expected: all deletion dependencies and three private buckets exist; queue table does not yet exist. If any result differs, STOP and reconcile before applying.

The repo migration history may not contain the historic versions even when the objects exist. Do not infer that the existing schema is absent or recreate the old schema. The new migration creates the queue/helper/claim objects and replaces the deletion RPC using the selected-matter-only source from `20261125080658_scope_admin_client_deletion_to_selected_matter.sql`, with transactional enqueue calls. This preserves other matters, orders, and user-wide entitlements.

## Apply to TEST

1. Confirm PR #341 has been reviewed and merged to the intended TEST deployment branch.
2. Apply only `supabase/migrations/20261211130000_add_admin_storage_cleanup_retry_queue.sql`.
3. Deploy `supabase/functions/admin-delete-data` and `supabase/functions/storage-cleanup-worker` from the same reviewed commit.
4. Keep the worker unscheduled and do not invoke it until post-deploy checks pass.

## Post-deploy checks (read-only)

```sql
select to_regclass('public.ils_storage_cleanup_queue') as cleanup_queue,
       to_regprocedure('public.ils_enqueue_storage_cleanup(jsonb,text,text,uuid)') as enqueue_fn,
       to_regprocedure('public.ils_claim_storage_cleanup(integer)') as claim_fn;

select relrowsecurity
from pg_class
where oid='public.ils_storage_cleanup_queue'::regclass;

select policyname, roles, cmd, qual
from pg_policies
where schemaname='public' and tablename='ils_storage_cleanup_queue';

select count(*) as queued_items
from public.ils_storage_cleanup_queue;
```

Expected: table and both functions exist; RLS enabled; authenticated SELECT policy is admin-gated; queue initially empty. Verify anon/authenticated have no write grants and only service_role can execute enqueue/claim functions.

## Controlled TEST exercise

Use dedicated disposable TEST fixtures only, never customer records. Verify:
- one successful deletion creates one queue row per object before the transaction commits;
- a forced enqueue failure rolls back the relational deletion;
- worker removes an existing test object and marks the row completed;
- a forced Storage failure schedules a retry with backoff;
- a stale processing lease is reclaimable;
- after eight failed attempts the item reaches needs_review;
- non-allowlisted bucket and unsafe paths are rejected;
- admin can read queue metadata; non-admin/authenticated and anon cannot;
- no object URL, document content, payment proof, or personal data is written into error fields/logs.

Only after these pass, configure a secure server-side schedule to invoke the worker. Never put the service-role token in the frontend.

## Rollback

1. Stop the worker schedule and prevent new invocations.
2. Reapply the reviewed original migration `supabase/migrations/20260927221700_fix_admin_delete_actor_context.sql` to restore the pre-queue `ils_admin_delete_data(text,text,uuid)` definition.
3. Keep the queue table and its data intact; do not drop it while pending/processing/needs_review rows exist. Existing queued rows may be drained by the worker after the rollback decision, or retained for manual reconciliation.
4. Confirm the deletion RPC no longer calls `ils_enqueue_storage_cleanup`, then record the rollback commit and TEST evidence.
5. Do not perform any Production rollback or deployment as part of this runbook.

## Release gate

Static CI is not runtime evidence. DOCUMENT_E2E remains HOLD until a genuine authenticated TEST document lifecycle and the Storage cleanup/retry checks have canonical verified evidence.
