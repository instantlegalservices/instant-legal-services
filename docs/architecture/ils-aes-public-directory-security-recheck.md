# ILS-AES Public Directory Security Recheck — Column Grants and Active View Path

Status: READ-ONLY CORRECTION / ADDENDUM TO SECURITY TRIAGE
Review date: 2026-12-22
Related PR: #472

## 1. Why this addendum exists

The earlier triage noted that base tables had no table-level SELECT and raised a possible anonymous compatibility risk for SECURITY INVOKER views. A deeper check found the intended column-level grants and the actual view used by the website. This addendum supersedes that compatibility concern for the active unified directory view.

## 2. Active website path

Repository source `assets/ils-core.js` reads from:
`public.ils_public_advocate_directory`

It then calls `ils_public_profile_photo_paths(bigint[])` for approved photo paths. The deployed Production and TEST definitions both show:
- `ils_public_advocate_directory` has `security_invoker=true`;
- the view filters to approved profiles with `public_profile=true`;
- the view combines advocates with approved CA, CS, HR and GST practitioner profiles;
- the photo-path RPC is a narrowly scoped SECURITY DEFINER helper that returns only approved/public profile photo paths, with a maximum input list size of 100.

The website's current source does not use the two legacy views as its primary directory query.

## 3. Column-level access verified in both environments

Read-only privilege checks in Production and TEST returned the same relevant results:
- anon has no table-level SELECT on `advocate_registrations`;
- anon has no table-level SELECT on `professional_join_requests`;
- anon can SELECT the intended public profile columns, e.g. advocate name and professional specialization;
- anon cannot SELECT professional mobile, admin notes, or private photo storage path;
- authenticated has no table-level SELECT on the two source tables;
- authenticated cannot SELECT advocate mobile or professional mobile through direct table access.

This matches the repository migration `20261219200000_restore_public_directory_column_grants.sql`, which grants only reviewed public columns and explicitly denies table-wide SELECT and protected-column access. Thus the active SECURITY INVOKER unified directory is designed to work without granting broad table SELECT.

## 4. Remaining legacy-view findings

Production still has two advisor-flagged legacy views:
- `approved_advocates_public`: `security_invoker=false`;
- `public_advocate_directory`: no explicit `security_invoker=true` option (default owner-context behavior).

Both are SELECT-accessible to anon and authenticated and return approved/public-profile-filtered fields. Their definitions include public directory fields, including enrollment/registration metadata. They remain SECURITY DEFINER-style legacy exposure surfaces and require an explicit caller inventory and compatibility review.

TEST has `security_invoker=true` for both legacy views. The current website directory query instead uses the unified invoker view in both environments.

## 5. Corrected assessment

- The earlier concern that the active `ils_public_advocate_directory` view may fail for anon due to missing table-level SELECT is **not supported**: column-level grants are present and the active view is SECURITY INVOKER.
- The two legacy Production views remain flagged and should not be ignored.
- Do not simply grant table-level SELECT to fix any view.
- Do not change/drop the legacy views until all repository and external callers, caching, API consumers and public listing dependencies are identified.
- Do not blanket change all SECURITY DEFINER views or RPCs.

## 6. Non-actions

No data rows, profile records, private fields, photos, tokens or customer data were read. No SQL write, grants, revokes, view changes, migrations, deployments or runtime changes were performed.

**Gate: Active unified directory ACL design verified at metadata/source level; legacy Production view cleanup remains HOLD.**
