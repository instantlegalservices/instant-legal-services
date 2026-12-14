# Government schema provenance audit — 2026-12-14

## Decision

**FOUNDATIONAL SCHEMA PROVENANCE NOT RECOVERED. Do not merge or deploy PR #380 on the basis of this audit.**

This note records a read-only provenance investigation. It is not a migration, schema dump, or authorization to modify either Supabase project.

## Evidence reviewed

- TEST project `bgsbuepolooybdqrzmoa` reports the original government core migration identifiers in `supabase_migrations.schema_migrations`, including:
  - `20260906182446 gov_navigator_core_schema_v1`
  - `20260906184516 gov_task_creation_rpc_v1`
  - `20260906184544 gov_task_creation_hardening_v2`
  - `20260906184611 gov_task_insert_policy_cleanup_v3`
  - `20260906185517 gov_task_creation_rpc_hardening_v2`
  - `20260906190836 gov_task_lifecycle_controls_v1`
  - `20260906191516 gov_seed_up_bareilly_pilot_passports_v2`
  - `20260906191633 gov_seed_up_bareilly_routes_v3`
  - `20260906192116 gov_route_verification_snapshot_v1`
  - `20260906192443 gov_controlled_live_activation_v1`
  - `20260906194311 gov_website_manual_guidance_layer_v1`
  - `20260906201030 ils_professional_guide_governance_v1`
- The current repository and searched historical branches do not contain the corresponding foundational `gov_navigator_core_schema_v1` migration file.
- GitHub code search for `CREATE TABLE public.gov_service_routes`, `CREATE TABLE public.gov_service_passports`, `CREATE TABLE public.gov_states`, and `CREATE TABLE public.gov_verifiers` did not locate a canonical migration.
- The repository's `supabase/test-only/tests/critical-path-release-gate-fixture.sql` contains deliberately minimal disposable fixture definitions for `gov_service_routes` and `gov_route_verification_snapshots`. Its own header explicitly says it is isolated CI data, not a Supabase migration or production schema seed. It is **not** the missing canonical schema.
- An older branch contains `20260927094500_government_route_catalog.sql`, which defines the legacy route-catalog generation. It is not evidence for the current `gov_*` navigator schema.
- TEST currently has 17 `gov_*` tables with RLS enabled. Production has no corresponding current `gov_*` tables and retains the legacy `ils_government_route_catalog` structure.

## What was and was not recovered

Recovered through read-only TEST catalog inspection:
- Current table/column inventory.
- Foreign-key and check/unique constraint definitions.
- RLS policy expressions and role grants.
- Trigger inventory.
- Current RPC names and definitions previously inspected during this work.

Not yet recovered as authoritative migration provenance:
- Original ordered migration files and their exact historical DDL.
- Original seed statements and intended data lineage.
- Complete extension/dependency preconditions and migration-time ordering.
- A source-controlled, reproducible migration chain proven to recreate TEST's current schema from an empty database.

A live catalog snapshot is evidence of the resulting state, not proof of the original migration history. Reconstructed SQL must be explicitly labelled as a reconstruction and independently reviewed; it must not be backdated or represented as the original migration.

## Required recovery path

1. Search retained Supabase migration backups/export artifacts and project backup history for the exact original migration files.
2. Compare any recovered originals against TEST's migration ledger and current catalog definitions.
3. Rebuild the chain in an isolated disposable PostgreSQL/Supabase environment, checking tables, constraints, indexes, RLS, grants, triggers, functions, and seed data.
4. Review the resulting chain independently before considering a separately scoped promotion plan.

## Safety boundary

- No SQL writes or DDL were executed against TEST or Production during this audit.
- No Edge Function was deployed.
- No government route was verified or activated.
- PR #380 remains Draft until foundational provenance is recovered and reviewed.
