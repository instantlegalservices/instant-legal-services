#!/usr/bin/env bash
# DESIGN / DISPOSABLE-CI ONLY. Simulates logical backup/restore rollback.
# Both databases live in ONE disposable PostgreSQL service: this is NOT an
# independent witness, HA, replica-promotion, or separate failure-domain test.
set -euo pipefail

: "${POSTGRES_CONTAINER_ID:?POSTGRES_CONTAINER_ID is required}"
container="$POSTGRES_CONTAINER_ID"
source_db="ils_aes_recovery_source"
stale_db="ils_aes_recovery_stale_restore"
current_db="ils_aes_recovery_current_restore"
replay_db="ils_aes_recovery_replay_restore"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

psql_admin() {
  docker exec "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"
}
psql_db() {
  local db="$1"
  shift
  docker exec "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@"
}
dump_db() {
  local db="$1" out="$2"
  docker exec "$container" pg_dump -U postgres -Fc -d "$db" > "$out"
}
restore_db() {
  local db="$1" dump="$2"
  psql_admin -c "CREATE DATABASE $db"
  docker exec -i "$container" pg_restore -U postgres -d "$db" < "$dump"
}
state() {
  psql_db "$1" -At -c "SELECT k.status || '|' || k.key_generation::text || '|' || (SELECT count(*)::text FROM ils_aes_identity.workload_credential_jti j WHERE j.issuer_id=k.issuer_id AND j.key_id=k.key_id) FROM ils_aes_identity.workload_keys k WHERE k.issuer_id='ci-issuer' AND k.key_id='ci-key'"
}

psql_admin -c "DROP DATABASE IF EXISTS $source_db WITH (FORCE)"
psql_admin -c "DROP DATABASE IF EXISTS $stale_db WITH (FORCE)"
psql_admin -c "DROP DATABASE IF EXISTS $current_db WITH (FORCE)"
psql_admin -c "DROP DATABASE IF EXISTS $replay_db WITH (FORCE)"
psql_admin -c "CREATE DATABASE $source_db"

cat docs/architecture/ils-aes/policy/workload-credential-replay-revocation-reference.sql |
  docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d "$source_db"

psql_db "$source_db" -c "INSERT INTO ils_aes_identity.workload_keys (issuer_id,key_id,algorithm,purpose,status,key_generation,public_key_sha256,not_before,expires_at) VALUES ('ci-issuer','ci-key','Ed25519','ils-aes-workload-authentication','active',1,decode(repeat('ab',32),'hex'),clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 day')"

# Capture a pre-revocation / pre-consumption backup.
dump_db "$source_db" "$tmp_dir/pre-change.dump"

# Advance authoritative state: consume a JTI, then revoke the key.
psql_db "$source_db" -c "SELECT * FROM ils_aes_identity.consume_workload_credential_jti('ci-issuer','ci-key',1,'ci-jti',decode(repeat('cd',32),'hex'),clock_timestamp()+interval '1 hour')"

# Restore an active-key backup that already contains the JTI, then prove the
# replay row survives restore independently of the later key revocation.
dump_db "$source_db" "$tmp_dir/post-consume-pre-revoke.dump"
restore_db "$replay_db" "$tmp_dir/post-consume-pre-revoke.dump"
replay_consume="$(psql_db "$replay_db" -At -c "SELECT consume_status FROM ils_aes_identity.consume_workload_credential_jti('ci-issuer','ci-key',1,'ci-jti',decode(repeat('cd',32),'hex'),clock_timestamp()+interval '1 hour')")"
test "$replay_consume" = "DENY_REPLAY"

psql_db "$source_db" -c "SELECT * FROM ils_aes_identity.revoke_workload_key('ci-issuer','ci-key',1)"

expected="$(state "$source_db")"
test "$expected" = "revoked|2|1"

# A stale restore must visibly roll back both revocation and replay state.
restore_db "$stale_db" "$tmp_dir/pre-change.dump"
stale="$(state "$stale_db")"
if [[ "$stale" == "$expected" ]]; then
  echo "FAIL: stale backup unexpectedly matches post-change state" >&2
  exit 1
fi
test "$stale" = "active|1|0"

# Demonstrate the security consequence: a stale isolated restore can accept
# the already-consumed JTI. Detection alone is not protection; quarantine is
# mandatory until an independent authority reconciles the restored state.
stale_consume="$(psql_db "$stale_db" -At -c "SELECT consume_status FROM ils_aes_identity.consume_workload_credential_jti('ci-issuer','ci-key',1,'ci-jti',decode(repeat('cd',32),'hex'),clock_timestamp()+interval '1 hour')")"
test "$stale_consume" = "CONSUMED"

# A backup taken after both durable changes should restore the same logical tuple.
dump_db "$source_db" "$tmp_dir/post-change.dump"
restore_db "$current_db" "$tmp_dir/post-change.dump"
current="$(state "$current_db")"
test "$current" = "$expected"
current_consume="$(psql_db "$current_db" -At -c "SELECT consume_status FROM ils_aes_identity.consume_workload_credential_jti('ci-issuer','ci-key',2,'ci-jti',decode(repeat('cd',32),'hex'),clock_timestamp()+interval '1 hour')")"
test "$current_consume" = "DENY_KEY_STALE_OR_INACTIVE"

printf 'PASS: stale backup rollback detected (restored=%s; expected=%s)\n' "$stale" "$expected"
printf 'EXPECTED SECURITY FAILURE: stale isolated restore accepted old JTI (%s); quarantine is mandatory.\n' "$stale_consume"
printf 'PASS: post-change backup restores matching key/JTI state (%s); old key/JTI denied (%s).\n' "$current" "$current_consume"
printf 'LIMIT: same disposable PostgreSQL service only; no independent witness or failover proof.\n'
