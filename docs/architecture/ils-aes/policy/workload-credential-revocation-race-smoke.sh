#!/usr/bin/env bash
set -euo pipefail

: "${POSTGRES_CONTAINER_ID:?POSTGRES_CONTAINER_ID is required}"
DB="$POSTGRES_CONTAINER_ID"
DB_ARGS=(-U postgres -d ils_aes_ci -v ON_ERROR_STOP=1)
TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

docker exec -i "$DB" psql "${DB_ARGS[@]}" <<'SQL'
insert into ils_aes_identity.workload_keys
 (issuer_id,key_id,algorithm,purpose,status,key_generation,public_key_sha256,not_before,expires_at)
values
 ('ci-race-issuer','consume-first','Ed25519','ils-aes-workload-authentication','active',11,
  decode(repeat('a',64),'hex'),clock_timestamp()-interval '1 hour',clock_timestamp()+interval '1 day'),
 ('ci-race-issuer','revoke-first','Ed25519','ils-aes-workload-authentication','active',21,
  decode(repeat('b',64),'hex'),clock_timestamp()-interval '1 hour',clock_timestamp()+interval '1 day'),
 ('ci-race-issuer','expiry-after-wait','Ed25519','ils-aes-workload-authentication','active',31,
  decode(repeat('d',64),'hex'),clock_timestamp()-interval '1 hour',clock_timestamp()+interval '1 day');
SQL

# Scenario A: consumption acquires the key row lock first. Revocation must
# block, then commit after the consumption transaction. The serialized order
# is CONSUMED -> REVOKED; this credential was consumed before revocation.
docker exec -e PGAPPNAME=ils_aes_race_consume_first -i "$DB"   psql "${DB_ARGS[@]}" -At -F '|' >"$TMP/consume-first.out" <<'SQL' &
begin;
select * from ils_aes_identity.consume_workload_credential_jti(
 'ci-race-issuer','consume-first',11,'jti-consume-first',
 decode(repeat('a',64),'hex'),clock_timestamp()+interval '4 minutes');
select pg_sleep(2);
commit;
SQL
CONSUMER_PID=$!

LOCK_HELD=0
for _ in $(seq 1 100); do
  ACTIVE="$(docker exec "$DB" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name='ils_aes_race_consume_first' and state='active' and query like 'select pg_sleep%';")"
  if [[ "$ACTIVE" == "1" ]]; then LOCK_HELD=1; break; fi
  sleep 0.1
done
if [[ "$LOCK_HELD" != "1" ]]; then
  kill "$CONSUMER_PID" 2>/dev/null || true
  wait "$CONSUMER_PID" 2>/dev/null || true
  echo "CONSUME_FIRST_DID_NOT_HOLD_KEY_LOCK" >&2
  exit 1
fi

docker exec -e PGAPPNAME=ils_aes_race_revoke_after_consume -i "$DB" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$TMP/revoke-after-consume.out" <<'SQL' &
select * from ils_aes_identity.revoke_workload_key('ci-race-issuer','consume-first',11);
SQL
REVOKER_PID=$!

WAITING=0
for _ in $(seq 1 100); do
  BLOCKED="$(docker exec "$DB" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name='ils_aes_race_revoke_after_consume' and state='active' and wait_event_type='Lock' and query ilike '%revoke_workload_key%';")"
  if [[ "$BLOCKED" == "1" ]]; then WAITING=1; break; fi
  sleep 0.1
done
if [[ "$WAITING" != "1" ]]; then
  kill "$REVOKER_PID" 2>/dev/null || true
  wait "$REVOKER_PID" 2>/dev/null || true
  kill "$CONSUMER_PID" 2>/dev/null || true
  wait "$CONSUMER_PID" 2>/dev/null || true
  echo "REVOCATION_DID_NOT_WAIT_FOR_CONSUMPTION_LOCK" >&2
  exit 1
fi

wait "$CONSUMER_PID"
wait "$REVOKER_PID"
grep -q '^CONSUMED|' "$TMP/consume-first.out"
grep -q '^REVOKED|12|' "$TMP/revoke-after-consume.out"

# Scenario B: revocation acquires the key row lock first. A later credential
# consumer must block, then see revoked status/generation and must not insert
# a JTI row.
docker exec -e PGAPPNAME=ils_aes_race_revoke_first -i "$DB" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$TMP/revoke-first.out" <<'SQL' &
begin;
select * from ils_aes_identity.revoke_workload_key('ci-race-issuer','revoke-first',21);
select pg_sleep(2);
commit;
SQL
REVOKER_FIRST_PID=$!

LOCK_HELD=0
for _ in $(seq 1 100); do
  ACTIVE="$(docker exec "$DB" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name='ils_aes_race_revoke_first' and state='active' and query like 'select pg_sleep%';")"
  if [[ "$ACTIVE" == "1" ]]; then LOCK_HELD=1; break; fi
  sleep 0.1
done
if [[ "$LOCK_HELD" != "1" ]]; then
  kill "$REVOKER_FIRST_PID" 2>/dev/null || true
  wait "$REVOKER_FIRST_PID" 2>/dev/null || true
  echo "REVOKE_FIRST_DID_NOT_HOLD_KEY_LOCK" >&2
  exit 1
fi

docker exec -e PGAPPNAME=ils_aes_race_consume_after_revoke -i "$DB" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$TMP/consume-after-revoke.out" <<'SQL' &
select * from ils_aes_identity.consume_workload_credential_jti(
 'ci-race-issuer','revoke-first',21,'jti-after-revocation',
 decode(repeat('c',64),'hex'),clock_timestamp()+interval '4 minutes');
SQL
CONSUMER_AFTER_PID=$!

WAITING=0
for _ in $(seq 1 100); do
  BLOCKED="$(docker exec "$DB" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name='ils_aes_race_consume_after_revoke' and state='active' and wait_event_type='Lock' and query ilike '%consume_workload_credential_jti%';")"
  if [[ "$BLOCKED" == "1" ]]; then WAITING=1; break; fi
  sleep 0.1
done
if [[ "$WAITING" != "1" ]]; then
  kill "$CONSUMER_AFTER_PID" 2>/dev/null || true
  wait "$CONSUMER_AFTER_PID" 2>/dev/null || true
  kill "$REVOKER_FIRST_PID" 2>/dev/null || true
  wait "$REVOKER_FIRST_PID" 2>/dev/null || true
  echo "CONSUMER_DID_NOT_WAIT_FOR_REVOCATION_LOCK" >&2
  exit 1
fi

wait "$REVOKER_FIRST_PID"
wait "$CONSUMER_AFTER_PID"
grep -q '^REVOKED|22|' "$TMP/revoke-first.out"
grep -q '^DENY_KEY_STALE_OR_INACTIVE|' "$TMP/consume-after-revoke.out"

STATE=$(docker exec "$DB" psql -U postgres -d ils_aes_ci -At -F '|' -c "select (select count(*) from ils_aes_identity.workload_credential_jti where issuer_id='ci-race-issuer' and jti='jti-consume-first'), (select count(*) from ils_aes_identity.workload_credential_jti where issuer_id='ci-race-issuer' and jti='jti-after-revocation'), (select key_generation from ils_aes_identity.workload_keys where issuer_id='ci-race-issuer' and key_id='consume-first'), (select key_generation from ils_aes_identity.workload_keys where issuer_id='ci-race-issuer' and key_id='revoke-first');")
if [[ "$STATE" != "1|0|12|22" ]]; then
  echo "REVOCATION_RACE_FINAL_STATE_INVALID: $STATE" >&2
  exit 1
fi

# Scenario C: a credential expires while waiting for the key-row lock.
# The verifier must sample clock_timestamp() after FOR UPDATE, not before it.
docker exec -e PGAPPNAME=ils_aes_race_expiry_lock_holder -i "$DB" \
  psql "${DB_ARGS[@]}" -At >"$TMP/expiry-holder.out" <<'SQL' &
begin;
select key_id from ils_aes_identity.workload_keys
 where issuer_id='ci-race-issuer' and key_id='expiry-after-wait' for update;
select pg_sleep(2);
commit;
SQL
EXPIRY_HOLDER_PID=$!

LOCK_HELD=0
for _ in $(seq 1 100); do
  ACTIVE="$(docker exec "$DB" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name='ils_aes_race_expiry_lock_holder' and state='active' and query like 'select pg_sleep%';")"
  if [[ "$ACTIVE" == "1" ]]; then LOCK_HELD=1; break; fi
  sleep 0.1
done
if [[ "$LOCK_HELD" != "1" ]]; then
  kill "$EXPIRY_HOLDER_PID" 2>/dev/null || true
  wait "$EXPIRY_HOLDER_PID" 2>/dev/null || true
  echo "EXPIRY_TEST_DID_NOT_HOLD_KEY_LOCK" >&2
  exit 1
fi

docker exec -e PGAPPNAME=ils_aes_race_expiring_consumer -i "$DB" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$TMP/expiring-consumer.out" <<'SQL' &
select * from ils_aes_identity.consume_workload_credential_jti(
 'ci-race-issuer','expiry-after-wait',31,'jti-expires-during-lock-wait',
 decode(repeat('e',64),'hex'),clock_timestamp()+interval '1 second');
SQL
EXPIRING_CONSUMER_PID=$!

WAITING=0
for _ in $(seq 1 100); do
  BLOCKED="$(docker exec "$DB" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name='ils_aes_race_expiring_consumer' and state='active' and wait_event_type='Lock' and query ilike '%consume_workload_credential_jti%';")"
  if [[ "$BLOCKED" == "1" ]]; then WAITING=1; break; fi
  sleep 0.1
done
if [[ "$WAITING" != "1" ]]; then
  kill "$EXPIRING_CONSUMER_PID" 2>/dev/null || true
  wait "$EXPIRING_CONSUMER_PID" 2>/dev/null || true
  kill "$EXPIRY_HOLDER_PID" 2>/dev/null || true
  wait "$EXPIRY_HOLDER_PID" 2>/dev/null || true
  echo "EXPIRING_CONSUMER_DID_NOT_WAIT_FOR_KEY_LOCK" >&2
  exit 1
fi

wait "$EXPIRY_HOLDER_PID"
wait "$EXPIRING_CONSUMER_PID"
grep -q '^DENY_KEY_STALE_OR_INACTIVE|' "$TMP/expiring-consumer.out"
EXPIRED_ROWS=$(docker exec "$DB" psql -U postgres -d ils_aes_ci -At -c "select count(*) from ils_aes_identity.workload_credential_jti where issuer_id='ci-race-issuer' and jti='jti-expires-during-lock-wait';")
if [[ "$EXPIRED_ROWS" != "0" ]]; then
  echo "CREDENTIAL_EXPIRED_DURING_LOCK_WAIT_WAS_CONSUMED" >&2
  exit 1
fi

echo "WORKLOAD_CREDENTIAL_CONCURRENT_REVOCATION_AND_EXPIRY_RACE_PASS"
