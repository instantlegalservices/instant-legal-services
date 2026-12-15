# Production Backup and Restore Runbook (Supabase Free Plan)

**Status:** proposed operational runbook; not yet executed against Production.  
**Project:** `odqebkdzkjfxzyzbrndt`  
**Database:** PostgreSQL 17  
**Purpose:** establish a recoverable, low-cost backup before applying Production migrations.

## Safety rules

- Never put a database password, Supabase access token, service-role key, Storage S3 secret, or decrypted dump in Git, issues, chat, workflow logs, or public artifacts.
- Use a dedicated operator workstation or a private CI runner. Prefer a private, encrypted off-site destination controlled by ILS.
- Do not upload plaintext dumps to GitHub Actions artifacts or repository releases.
- Do not run restore commands against Production as a test. Restore into a disposable isolated PostgreSQL 17 environment first.
- A database dump is not a complete project backup: Supabase Storage object bytes must be exported separately. Database backups contain Storage metadata, not the underlying file contents.
- Record the backup timestamp, source project ref, CLI version, PostgreSQL version, object counts, checksums, encryption status, and restore-test result. Do not record secrets.

## 1. Operator prerequisites

On a trusted workstation/private runner:

- Supabase CLI compatible with the current project.
- Docker available (the CLI uses the Supabase Postgres image for `db dump`).
- `psql` / PostgreSQL 17 client tools for restore validation.
- `age` (or an approved equivalent) for client-side encryption.
- An off-site private destination with restricted write/read permissions and lifecycle retention.
- A separately stored decryption key. Do not store the decryption key beside the encrypted backups.

Obtain the database connection string from the Supabase Dashboard **Connect** panel. Keep it in a local environment variable or secret manager. Never paste it into chat or commit it.

## 2. Create logical database exports

Run from a protected shell. Use a timestamped directory on an encrypted local disk with restrictive permissions.

```bash
set -euo pipefail
umask 077
export BACKUP_DIR="${BACKUP_DIR:-./ils-production-backup-$(date -u +%Y%m%dT%H%M%SZ)}"
mkdir -p "$BACKUP_DIR"
: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL in your secure shell/secret manager}"

supabase db dump --db-url "$SUPABASE_DB_URL" -f "$BACKUP_DIR/roles.sql" --role-only
supabase db dump --db-url "$SUPABASE_DB_URL" -f "$BACKUP_DIR/schema.sql"
supabase db dump --db-url "$SUPABASE_DB_URL" -f "$BACKUP_DIR/data.sql" --use-copy --data-only

test -s "$BACKUP_DIR/roles.sql"
test -s "$BACKUP_DIR/schema.sql"
test -s "$BACKUP_DIR/data.sql"
sha256sum "$BACKUP_DIR"/*.sql > "$BACKUP_DIR/SHA256SUMS"
```

The Supabase CLI applies Supabase-specific filtering; do not substitute a raw full-cluster `pg_dump` without validating compatibility. Custom role passwords are not included and must be reset securely if required after restore.

## 3. Encrypt before off-site transfer

Use an approved public-key encryption workflow (for example, `age`) with the recipient public key stored as a non-secret configuration value and the private identity stored separately in a password manager/secret manager.

Example:

```bash
age -r "$BACKUP_AGE_RECIPIENT" -o "$BACKUP_DIR/database-backup.tar.gz.age" < <(
  tar -C "$BACKUP_DIR" -czf - roles.sql schema.sql data.sql SHA256SUMS
)
```

Verify the encrypted file exists and is non-empty. Upload only the encrypted archive to the private off-site destination (S3-compatible storage, encrypted cloud drive, or another approved store). Configure object versioning and lifecycle retention there. Keep a second copy in a separate failure domain where practical.

Do not use a public bucket. Do not put the encryption private key in the same bucket as the backup.

## 4. Back up Supabase Storage object bytes separately

Supabase database dumps include Storage metadata but **not the actual file bytes**.

Inventory all buckets, especially private buckets containing payment proofs, advocate documents/photos, client matter documents, and other business records. Export every required object through the Supabase Storage API/CLI or the project's S3-compatible Storage endpoint. Preserve bucket name and object path.

- Store object exports in a separate encrypted archive.
- Generate a manifest containing bucket, original object path, version ID, archive timestamp, delete-marker flag, backup path, byte size, MIME type where available, and SHA-256 checksum for every downloaded object version.
- Confirm object counts and total bytes against the source inventory.
- Keep private object backups private; do not make payment proofs or client documents public.
- Do not assume a database-only backup can restore deleted files.

## 5. Off-site retention and evidence

Suggested starting policy (confirm available storage and cost before enabling): keep 14 daily encrypted database backups and 4 weekly copies; apply an independently chosen retention policy to Storage objects based on legal/business retention obligations. Retention is a proposal, not an existing configured policy.

For each backup, retain a small non-secret manifest:

- UTC creation time and project ref.
- Supabase CLI and PostgreSQL versions.
- Dump filenames, sizes, SHA-256 checksums.
- Storage bucket/object counts, bytes and manifest checksum.
- Encryption method/key identifier (never the private key).
- Off-site object IDs/paths and upload verification.
- Restore drill date, target environment/version, and result.

## 6. Restore drill (isolated environment only)

1. Provision or start a disposable isolated PostgreSQL 17 restore target. Do not use Production.
2. Download the encrypted archive and verify its checksum before decryption.
3. Decrypt using the separately protected private identity.
4. Restore roles, schema, and data in the documented sequence, using the Supabase migration guide's restore procedure and a single transaction where compatible.
5. Reset passwords for custom login roles as required; configure Supabase-specific Auth, JWT, SMTP, Edge Functions, and external integrations separately.
6. Restore Storage object bytes separately and verify object manifest checksums and private bucket access boundaries.
7. Verify key tables, row counts, functions, triggers, RLS policies, extensions, Storage metadata/object counts, and application-critical invariants.
8. Record failures and resolve them before calling the backup recoverable.

A successful dump or upload alone is **not** a successful restore test.

## 7. Production migration release gate

Do not apply a Production schema/data migration until all of the following are recorded:

- Fresh database export completed and encrypted.
- Off-site upload completed and independently checksum-verified.
- Required Storage objects backed up and manifest verified.
- A restore drill has succeeded on an isolated target, or a documented equivalent recovery proof has been accepted.
- Migration has passed CI/PostgreSQL integration and read-only Production preflight.
- A rollback/recovery owner and maintenance window are identified.

If any gate is missing, hold the Production migration. Do not enable paid PITR or upgrade the Supabase plan without explicit cost approval.


## 8. Manual GitHub Actions backup (interim encrypted copy)

The repository includes `.github/workflows/encrypted-production-backup.yml` and `scripts/backup-supabase-storage.js`. The workflow is **manual-dispatch only** and does not run until the protected environment is configured.

Create a GitHub Actions environment named `production-backup` and add these values there:

- Environment secret `SUPABASE_DB_URL`: Production database connection string from the Supabase Dashboard Connect panel.
- Environment secret `SUPABASE_URL`: Production project HTTPS URL.
- Environment secret `SUPABASE_SERVICE_ROLE_KEY`: Production service-role key. Keep it only in the protected environment secret store.
- Environment variable `BACKUP_AGE_RECIPIENT`: age public recipient (starts with `age1`). The matching private identity must remain offline/in a separate password manager; never add it to GitHub.

Then manually run **Actions → Encrypted Production Backup → Run workflow**. The workflow exports database roles/schema/data and all Storage buckets, builds per-version SHA-256 entries plus delete-marker metadata, encrypts the combined archive before artifact upload, and uploads only the encrypted archive plus its checksum. Plaintext export files are removed from the runner before upload.

**Important limitations:**

- GitHub Actions artifact retention is configured to 30 days. This is an interim encrypted recovery copy, not a permanent backup archive or a substitute for independent long-term off-site retention.
- Download the encrypted artifact to a separately controlled location before its expiry. Verify its checksum and keep the decryption private key separately.
- Do not call the backup successful until the workflow completes and its bucket count, object-version count, delete-marker count and byte totals reconcile with the source inventory.
- A successful workflow is still not a restore drill. The restore must be tested in an isolated PostgreSQL 17 environment and Storage objects verified separately.
- Do not schedule recurring runs until the first manual backup, artifact download, checksum verification and restore drill have passed.
- The GitHub Actions environment and secrets must be configured by an authorized repository administrator; this workflow does not create or read secrets.

## Official references

- [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups)
- [Supabase CLI db dump](https://supabase.com/docs/reference/cli/supabase-db-dump)
- [Supabase Backup and Restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
- [Supabase Storage: Download Objects](https://supabase.com/docs/guides/storage/management/download-objects)



## 9. Recovery completeness boundaries (important)

The encrypted workflow is a logical recovery export, not a byte-for-byte Supabase project clone.

### Storage bucket configuration

The Storage export manifest records the bucket inventory and recovery-relevant settings available from the bucket API: bucket name/ID, public/private flag, file-size limit, allowed MIME types, and timestamps. It also records each exported object's path, byte count, MIME type where returned, and SHA-256.

After a run, reconcile the manifest's bucket and object totals against the live Storage inventory. The manifest is evidence of what the script observed; it is not independent proof that every object was downloaded. Review the workflow log for any failed listing or download, and verify checksums after decryption.

Bucket configuration may need to be recreated before object restoration. Treat public/private visibility and MIME/size restrictions as security controls: do not make a private bucket public merely to simplify restore.

### Auth users and authentication configuration

The three `supabase db dump` commands in this workflow do **not** export the managed `auth` schema. Consequently, the encrypted artifact must not be described as containing a restorable Auth-user database.

User identities, password hashes, provider credentials, MFA factors, active sessions, JWT/signing configuration, SMTP settings, OAuth secrets, and other Auth settings require a separate, explicitly approved recovery procedure. Do not attempt to copy managed Auth tables directly or claim password/session recovery from this SQL dump. For an actual disaster recovery, provision/configure the destination Auth project using supported Supabase procedures, then use a separately tested and access-controlled user migration/re-invitation process. Users may need password resets and re-enrolment of MFA/provider credentials. Existing sessions should be treated as invalid and users required to authenticate again.

Before any Production migration is authorized, document whether Auth recovery is required for the migration's risk profile and obtain a tested recovery procedure. Until then, mark Auth recovery as a known limitation rather than a passed backup gate.

### Managed schemas and project configuration

Supabase-managed schemas and platform configuration are not a complete project export. Inventory customizations that affect application behavior (including custom Auth hooks/triggers, Storage policies, RLS policies, functions, extensions, Auth providers, Edge Functions, secrets, webhooks, and DNS settings) through supported project configuration and source-controlled migrations/configuration. Recreate these using supported APIs/dashboard configuration and verify them in the isolated target. Never copy platform-managed internal tables as a shortcut.

### Restore acceptance

A restore drill is accepted only when the isolated target demonstrates:
- Database schema/data and required extensions/functions/policies are restored and application-critical SQL checks pass.
- Storage bucket definitions are recreated with the intended private/public boundaries.
- Every exported object is restored and its SHA-256 matches the manifest.
- Auth recovery limitations are explicitly tested/documented; no claim is made that password hashes, MFA secrets, or active sessions were restored.
- Required project-level settings and secrets are configured separately, without exposing their values in logs or artifacts.

A successful encrypted artifact upload alone is not a complete Supabase project recovery test.


### Object versioning and lifecycle recovery

Supabase Storage object versioning is currently a public-alpha capability. The exporter uses the documented `listV2` options `noncurrentVersions: "include"` and `deleteMarkers: "include"`, follows cursor pagination, and downloads each non-delete-marker version using its `versionId`. Each version's bytes are stored under a deterministic, collision-resistant backup path; the manifest retains the original bucket/path/version ID, archived timestamp, version flags, byte count, MIME type and SHA-256. Delete markers are recorded as metadata entries and do not have object bytes to download. Bucket versioning status is recorded for every bucket.

The exporter accepts only the documented `DISABLED`, `ENABLED`, or `SUSPENDED` bucket states. An absent or unknown state fails closed. Fixture tests cover current objects, multiple versions at the same path, archived versions, delete markers, version-specific downloads, pagination, checksums and unsafe paths.

**Recovery limitations remain:** object versioning only protects writes/deletes made after it was enabled; it cannot recreate history that Supabase never retained. Lifecycle policies may have already expired older versions. The current exporter records bucket versioning status but does not yet export/recreate lifecycle policy rules. A restore must recreate bucket settings and restore object bytes plus version/delete-marker metadata using a separately tested, supported procedure; simply copying the exported bytes to current paths does not recreate original Storage version history. Treat version-history recovery as incomplete until an isolated restore drill proves the required behavior against a versioned test bucket.
