#!/usr/bin/env bash
set -euo pipefail

: "${POSTGRES_CONTAINER_ID:?POSTGRES_CONTAINER_ID is required}"
DB_CONTAINER="$POSTGRES_CONTAINER_ID"
DB_ARGS=(-U postgres -d ils_aes_ci -v ON_ERROR_STOP=1)

# This script is CI-only and targets the disposable PostgreSQL service.
# The stop row is made inactive only to prepare a fixture; the trigger is
# restored immediately and the entire database is discarded with the job.
docker exec -i "$DB_CONTAINER" psql "${DB_ARGS[@]}" <<'SQL'
begin;
alter table ils_aes_control.control_state disable trigger control_state_monotonic_update;
update ils_aes_control.control_state set kill_switch_active = false where singleton;
alter table ils_aes_control.control_state enable trigger control_state_monotonic_update;

insert into ils_aes_control.tasks (
  task_id, tenant_id, task_hash, source_revision, policy_generation, state,
  state_version, payload, payload_digest, max_attempts, expires_at
) values (
  'abababab-abab-4bab-8bab-abababababab',
  '12121212-1212-4121-8121-121212121212',
  decode(repeat('a', 64), 'hex'), repeat('a', 40), 0, 'QUEUED',
  0, '{"kind":"concurrent-claim-smoke"}'::jsonb,
  decode(repeat('b', 64), 'hex'), 3, clock_timestamp() + interval '1 hour'
);

insert into ils_aes_control.task_events (
  event_id, tenant_id, task_id, previous_version, next_version,
  event_type, actor_principal, reason_code, command_digest,
  event_payload, event_digest
) values (
  'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd',
  '12121212-1212-4121-8121-121212121212',
  'abababab-abab-4bab-8bab-abababababab',
  -1, 0, 'TASK_ENQUEUED', 'ci:concurrency-setup', 'SMOKE_ENQUEUE',
  decode(repeat('c', 64), 'hex'), '{"state":"QUEUED"}'::jsonb,
  decode(repeat('d', 64), 'hex')
);
insert into ils_aes_control.tasks (
  task_id, tenant_id, task_hash, source_revision, policy_generation, state,
  state_version, payload, payload_digest, attempt_count, max_attempts,
  expires_at, current_lease_epoch
) values (
  'acacacac-acac-4cac-8cac-acacacacacac',
  '12121212-1212-4121-8121-121212121212',
  decode(repeat('e', 64), 'hex'), repeat('e', 40), 0, 'LEASED',
  0, '{"kind":"concurrent-renewal-idempotency-smoke"}'::jsonb,
  decode(repeat('f', 64), 'hex'), 1, 3,
  clock_timestamp() + interval '1 hour', 1
);
insert into ils_aes_control.task_events (
  event_id, tenant_id, task_id, previous_version, next_version,
  event_type, actor_principal, reason_code, command_digest,
  event_payload, event_digest
) values (
  'acacacac-bbbb-4bbb-8bbb-acacacacacac',
  '12121212-1212-4121-8121-121212121212',
  'acacacac-acac-4cac-8cac-acacacacacac',
  -1, 0, 'TASK_ENQUEUED', 'ci:renewal-concurrency-setup', 'SMOKE_ENQUEUE',
  decode(repeat('1', 64), 'hex'), '{"state":"LEASED"}'::jsonb,
  decode(repeat('2', 64), 'hex')
);
insert into ils_aes_control.task_leases (
  lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
  token_digest, issued_at, expires_at, kill_switch_generation
) values (
  'acacacac-cccc-4ccc-8ccc-acacacacacac',
  '12121212-1212-4121-8121-121212121212',
  'acacacac-acac-4cac-8cac-acacacacacac',
  1, 'ci:renew-concurrent-worker', decode(repeat('3', 64), 'hex'),
  clock_timestamp(), clock_timestamp() + interval '30 seconds', 0
);
commit;
SQL

A_OUT="$(mktemp)"
B_OUT="$(mktemp)"
STOP_OUT="$(mktemp)"
RENEW_A_OUT="$(mktemp)"
RENEW_B_OUT="$(mktemp)"
cleanup() {
  rm -f "$A_OUT" "$B_OUT" "$STOP_OUT" "$STOP_OUT.claim" "$RENEW_A_OUT" "$RENEW_B_OUT"
}
trap cleanup EXIT

# Two independent sessions reuse the exact same successful renewal key.
# Session A commits the renewal but holds the transaction open; B must wait on
# the advisory key lock and then receive the original REPLAY receipt.
docker exec -e PGAPPNAME=ils_aes_renew_worker_a -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$RENEW_A_OUT" <<'SQL' &
begin;
select * from ils_aes_control.renew_task_lease_idempotent(
  '12121212-1212-4121-8121-121212121212',
  'acacacac-acac-4cac-8cac-acacacacacac',
  'acacacac-cccc-4ccc-8ccc-acacacacacac',
  'ci:renew-concurrent-worker', decode(repeat('3', 64), 'hex'), 1,
  'concurrent-renew-key-001', decode(repeat('6', 64), 'hex'),
  'acacacac-dddd-4ddd-8ddd-acacacacacac',
  decode(repeat('7', 64), 'hex'), decode(repeat('8', 64), 'hex'),
  interval '2 minutes'
);
select pg_sleep(3);
commit;
SQL
RENEW_A_PID=$!

RENEW_A_LOCKED=0
for _ in $(seq 1 60); do
  ACTIVE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_renew_worker_a' and state = 'active' and query like 'select pg_sleep%';")"
  if [[ "$ACTIVE" == "1" ]]; then RENEW_A_LOCKED=1; break; fi
  sleep 0.1
done
if [[ "$RENEW_A_LOCKED" != "1" ]]; then
  kill "$RENEW_A_PID" 2>/dev/null || true
  wait "$RENEW_A_PID" 2>/dev/null || true
  echo "RENEWAL_WORKER_A_DID_NOT_HOLD_TRANSACTION" >&2
  exit 1
fi

docker exec -e PGAPPNAME=ils_aes_renew_worker_b -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$RENEW_B_OUT" <<'SQL' &
select * from ils_aes_control.renew_task_lease_idempotent(
  '12121212-1212-4121-8121-121212121212',
  'acacacac-acac-4cac-8cac-acacacacacac',
  'acacacac-cccc-4ccc-8ccc-acacacacacac',
  'ci:renew-concurrent-worker', decode(repeat('3', 64), 'hex'), 1,
  'concurrent-renew-key-001', decode(repeat('6', 64), 'hex'),
  'acacacac-dddd-4ddd-8ddd-acacacacacac',
  decode(repeat('7', 64), 'hex'), decode(repeat('8', 64), 'hex'),
  interval '2 minutes'
);
SQL
RENEW_B_PID=$!

RENEW_B_BLOCKED=0
for _ in $(seq 1 60); do
  WAITING="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_renew_worker_b' and state = 'active' and wait_event_type = 'Lock' and query ilike '%renew_task_lease_idempotent%';")"
  if [[ "$WAITING" == "1" ]]; then RENEW_B_BLOCKED=1; break; fi
  sleep 0.1
done
if [[ "$RENEW_B_BLOCKED" != "1" ]]; then
  kill "$RENEW_B_PID" 2>/dev/null || true
  wait "$RENEW_B_PID" 2>/dev/null || true
  kill "$RENEW_A_PID" 2>/dev/null || true
  wait "$RENEW_A_PID" 2>/dev/null || true
  echo "DUPLICATE_RENEWAL_DID_NOT_WAIT_ON_IDEMPOTENCY_LOCK" >&2
  exit 1
fi

wait "$RENEW_A_PID"
wait "$RENEW_B_PID"
if ! grep -q '^RENEWED|' "$RENEW_A_OUT" || ! grep -q '^REPLAY|' "$RENEW_B_OUT"; then
  cat "$RENEW_A_OUT" "$RENEW_B_OUT" >&2
  echo "CONCURRENT_RENEWAL_DID_NOT_RETURN_ONE_RENEWED_AND_ONE_REPLAY" >&2
  exit 1
fi
A_EXPIRY="$(grep '^RENEWED|' "$RENEW_A_OUT" | cut -d '|' -f 6)"
B_EXPIRY="$(grep '^REPLAY|' "$RENEW_B_OUT" | cut -d '|' -f 6)"
if [[ -z "$A_EXPIRY" || "$A_EXPIRY" != "$B_EXPIRY" ]]; then
  echo "CONCURRENT_RENEWAL_REPLAY_RECEIPT_MISMATCH" >&2
  exit 1
fi
RENEWAL_STATE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -F '|' -c \
  "select (select count(*) from ils_aes_control.lease_renewal_idempotency where task_id = 'acacacac-acac-4cac-8cac-acacacacacac'::uuid), (select count(*) from ils_aes_control.task_events where task_id = 'acacacac-acac-4cac-8cac-acacacacacac'::uuid and event_type = 'TASK_LEASE_RENEWED'), t.state_version from ils_aes_control.tasks t where t.task_id = 'acacacac-acac-4cac-8cac-acacacacacac'::uuid;")"
if [[ "$RENEWAL_STATE" != "1|1|1" ]]; then
  echo "CONCURRENT_RENEWAL_LEDGER_STATE_INVALID: $RENEWAL_STATE" >&2
  exit 1
fi
echo "CONCURRENT_RENEWAL_IDEMPOTENCY_SERIALIZATION_PASS"

# Expiry-during-lock-wait regression: worker B begins renewal while worker A
# holds the task row. The lease expires before A releases the lock. B must sample
# clock_timestamp() after acquiring task+lease locks and reject the stale lease.
docker exec -i "$DB_CONTAINER" psql "${DB_ARGS[@]}" <<'SQL'
begin;
insert into ils_aes_control.tasks (
  task_id, tenant_id, task_hash, source_revision, policy_generation, state,
  state_version, payload, payload_digest, attempt_count, max_attempts,
  expires_at, current_lease_epoch
) values (
  'adadadad-adad-4dad-8dad-adadadadadad',
  '12121212-1212-4121-8121-121212121212',
  decode(repeat('9', 64), 'hex'), repeat('9', 40), 0, 'LEASED',
  0, '{"kind":"renew-expiry-lock-wait"}'::jsonb,
  decode(repeat('a', 64), 'hex'), 1, 3,
  clock_timestamp() + interval '1 hour', 1
);
insert into ils_aes_control.task_events (
  event_id, tenant_id, task_id, previous_version, next_version,
  event_type, actor_principal, reason_code, command_digest, event_payload, event_digest
) values (
  'adadadad-bbbb-4bbb-8bbb-adadadadadad',
  '12121212-1212-4121-8121-121212121212',
  'adadadad-adad-4dad-8dad-adadadadadad',
  -1, 0, 'TASK_ENQUEUED', 'ci:renew-expiry-setup', 'SMOKE_ENQUEUE',
  decode(repeat('b', 64), 'hex'), '{"state":"LEASED"}'::jsonb, decode(repeat('c', 64), 'hex')
);
insert into ils_aes_control.task_leases (
  lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
  token_digest, issued_at, expires_at, kill_switch_generation
) values (
  'adadadad-cccc-4ccc-8ccc-adadadadadad',
  '12121212-1212-4121-8121-121212121212',
  'adadadad-adad-4dad-8dad-adadadadadad',
  1, 'ci:renew-expiry-worker', decode(repeat('d', 64), 'hex'),
  clock_timestamp(), clock_timestamp() + interval '2 seconds', 0
);
commit;
SQL

docker exec -e PGAPPNAME=ils_aes_expiry_lock_holder -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At >"$RENEW_A_OUT" <<'SQL' &
begin;
select task_id from ils_aes_control.tasks
 where task_id = 'adadadad-adad-4dad-8dad-adadadadadad'::uuid
 for update;
select pg_sleep(4);
commit;
SQL
EXPIRY_HOLDER_PID=$!

HOLDER_LOCKED=0
for _ in $(seq 1 60); do
  ACTIVE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_expiry_lock_holder' and state = 'active' and query like 'select pg_sleep%';")"
  if [[ "$ACTIVE" == "1" ]]; then HOLDER_LOCKED=1; break; fi
  sleep 0.05
done
if [[ "$HOLDER_LOCKED" != "1" ]]; then
  kill "$EXPIRY_HOLDER_PID" 2>/dev/null || true
  wait "$EXPIRY_HOLDER_PID" 2>/dev/null || true
  echo "EXPIRY_LOCK_HOLDER_DID_NOT_ACQUIRE_TASK_ROW" >&2
  exit 1
fi

docker exec -e PGAPPNAME=ils_aes_expiry_renewal -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$RENEW_B_OUT" <<'SQL' &
select * from ils_aes_control.renew_task_lease(
  '12121212-1212-4121-8121-121212121212',
  'adadadad-adad-4dad-8dad-adadadadadad',
  'adadadad-cccc-4ccc-8ccc-adadadadadad',
  'ci:renew-expiry-worker', decode(repeat('d', 64), 'hex'), 1,
  'adadadad-dddd-4ddd-8ddd-adadadadadad',
  decode(repeat('e', 64), 'hex'), decode(repeat('f', 64), 'hex'),
  interval '1 minute'
);
SQL
EXPIRY_RENEW_PID=$!

wait "$EXPIRY_HOLDER_PID"
wait "$EXPIRY_RENEW_PID"
if ! grep -q '^LEASE_NOT_CURRENT|' "$RENEW_B_OUT"; then
  cat "$RENEW_B_OUT" >&2
  echo "EXPIRED_DURING_LOCK_WAIT_LEASE_WAS_RENEWED" >&2
  exit 1
fi
EXPIRY_STATE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -F '|' -c \
  "select expires_at <= clock_timestamp(), (select count(*) from ils_aes_control.task_events where task_id = 'adadadad-adad-4dad-8dad-adadadadadad'::uuid and event_type = 'TASK_LEASE_RENEWED') from ils_aes_control.task_leases where lease_id = 'adadadad-cccc-4ccc-8ccc-adadadadadad'::uuid;")"
if [[ "$EXPIRY_STATE" != "t|0" ]]; then
  echo "EXPIRED_DURING_LOCK_WAIT_MUTATED_LEASE: $EXPIRY_STATE" >&2
  exit 1
fi
echo "EXPIRED_DURING_LOCK_WAIT_RENEWAL_REJECTED_PASS"

# Reclaim must sample database time after waiting for the task and lease locks.
# The lease expires while the holder owns the task row; reclaim must proceed,
# advance fencing, and revoke the expired lease rather than returning EMPTY.
docker exec -i "$DB_CONTAINER" psql "${DB_ARGS[@]}" <<'SQL'
insert into ils_aes_control.tasks (
  task_id, tenant_id, task_hash, source_revision, policy_generation, state,
  state_version, payload, payload_digest, attempt_count, max_attempts,
  expires_at, current_lease_epoch
) values (
  'aeaeaeae-aeae-4eae-8eae-aeaeaeaeaeae',
  '12121212-1212-4121-8121-121212121212',
  decode(repeat('a', 64), 'hex'), repeat('a', 40), 0, 'LEASED',
  0, '{"kind":"reclaim-expiry-lock-wait-smoke"}'::jsonb,
  decode(repeat('b', 64), 'hex'), 1, 3,
  clock_timestamp() + interval '1 hour', 1
);
insert into ils_aes_control.task_events (
  event_id, tenant_id, task_id, previous_version, next_version,
  event_type, actor_principal, reason_code, command_digest,
  event_payload, event_digest
) values (
  'aeaeaeae-0001-4001-8001-aeaeaeaeaeae',
  '12121212-1212-4121-8121-121212121212',
  'aeaeaeae-aeae-4eae-8eae-aeaeaeaeaeae',
  -1, 0, 'TASK_ENQUEUED', 'ci:reclaim-expiry-setup', 'SMOKE_ENQUEUE',
  decode(repeat('c', 64), 'hex'), '{"state":"LEASED"}'::jsonb,
  decode(repeat('d', 64), 'hex')
);
insert into ils_aes_control.task_leases (
  lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
  token_digest, issued_at, expires_at, kill_switch_generation
) values (
  'aeaeaeae-0002-4002-8002-aeaeaeaeaeae',
  '12121212-1212-4121-8121-121212121212',
  'aeaeaeae-aeae-4eae-8eae-aeaeaeaeaeae',
  1, 'ci:reclaim-expiry-worker', decode(repeat('e', 64), 'hex'),
  clock_timestamp(), clock_timestamp() + interval '2 seconds', 0
);
SQL
RECLAIM_EXPIRY_HOLDER_OUT="$(mktemp)"
RECLAIM_EXPIRY_OUT="$(mktemp)"
docker exec -e PGAPPNAME=ils_aes_reclaim_expiry_holder -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At >"$RECLAIM_EXPIRY_HOLDER_OUT" <<'SQL' &
begin;
select task_id from ils_aes_control.tasks
 where task_id = 'aeaeaeae-aeae-4eae-8eae-aeaeaeaeaeae'::uuid
 for update;
select pg_sleep(4);
commit;
SQL
RECLAIM_EXPIRY_HOLDER_PID=$!
RECLAIM_EXPIRY_LOCKED=0
for _ in $(seq 1 60); do
  ACTIVE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_reclaim_expiry_holder' and state = 'active' and query like 'select pg_sleep%';")"
  if [[ "$ACTIVE" == "1" ]]; then RECLAIM_EXPIRY_LOCKED=1; break; fi
  sleep 0.05
done
if [[ "$RECLAIM_EXPIRY_LOCKED" != "1" ]]; then
  kill "$RECLAIM_EXPIRY_HOLDER_PID" 2>/dev/null || true
  wait "$RECLAIM_EXPIRY_HOLDER_PID" 2>/dev/null || true
  echo "RECLAIM_EXPIRY_LOCK_HOLDER_DID_NOT_ACQUIRE_TASK_ROW" >&2
  exit 1
fi
docker exec -e PGAPPNAME=ils_aes_reclaim_expiry_worker -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$RECLAIM_EXPIRY_OUT" <<'SQL' &
select * from ils_aes_control.reclaim_expired_lease(
  '12121212-1212-4121-8121-121212121212',
  'aeaeaeae-aeae-4eae-8eae-aeaeaeaeaeae',
  'ci:reclaim-expiry-worker',
  'aeaeaeae-0003-4003-8003-aeaeaeaeaeae',
  decode(repeat('1', 64), 'hex'), decode(repeat('2', 64), 'hex'),
  interval '1 second'
);
SQL
RECLAIM_EXPIRY_PID=$!
RECLAIM_EXPIRY_WAITING=0
for _ in $(seq 1 80); do
  WAITING="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_reclaim_expiry_worker' and state = 'active' and wait_event_type = 'Lock' and query ilike '%reclaim_expired_lease%';")"
  if [[ "$WAITING" == "1" ]]; then RECLAIM_EXPIRY_WAITING=1; break; fi
  sleep 0.05
done
if [[ "$RECLAIM_EXPIRY_WAITING" != "1" ]]; then
  kill "$RECLAIM_EXPIRY_PID" 2>/dev/null || true
  wait "$RECLAIM_EXPIRY_PID" 2>/dev/null || true
  kill "$RECLAIM_EXPIRY_HOLDER_PID" 2>/dev/null || true
  wait "$RECLAIM_EXPIRY_HOLDER_PID" 2>/dev/null || true
  echo "RECLAIM_DID_NOT_WAIT_FOR_TASK_ROW_LOCK" >&2
  exit 1
fi
wait "$RECLAIM_EXPIRY_HOLDER_PID"
wait "$RECLAIM_EXPIRY_PID"
if ! grep -q '^RECLAIMED|.*|RETRY_WAIT|2|1|' "$RECLAIM_EXPIRY_OUT"; then
  cat "$RECLAIM_EXPIRY_OUT" >&2
  echo "EXPIRED_DURING_LOCK_WAIT_RECLAIM_RETURNED_WRONG_RESULT" >&2
  exit 1
fi
RECLAIM_EXPIRY_STATE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -F '|' -c \
  "select t.state, t.current_lease_epoch, t.state_version, (l.revoked_at is not null), l.expires_at <= clock_timestamp() from ils_aes_control.tasks t join ils_aes_control.task_leases l on l.task_id=t.task_id where t.task_id='aeaeaeae-aeae-4eae-8eae-aeaeaeaeaeae'::uuid;")"
if [[ "$RECLAIM_EXPIRY_STATE" != "RETRY_WAIT|2|1|t|t" ]]; then
  echo "EXPIRED_DURING_LOCK_WAIT_RECLAIM_STATE_INVALID: $RECLAIM_EXPIRY_STATE" >&2
  exit 1
fi
rm -f "$RECLAIM_EXPIRY_HOLDER_OUT" "$RECLAIM_EXPIRY_OUT"
echo "EXPIRED_DURING_LOCK_WAIT_RECLAIMED_PASS"

# Renewal wins the task-row serialization race; the later reclaim must see
# the extended lease and return EMPTY without revoking or advancing the epoch.
docker exec -i "$DB_CONTAINER" psql "${DB_ARGS[@]}" <<'SQL'
insert into ils_aes_control.tasks (
  task_id, tenant_id, task_hash, source_revision, policy_generation, state,
  state_version, payload, payload_digest, attempt_count, max_attempts,
  expires_at, current_lease_epoch
) values (
  'fafafafa-fafa-4afa-8afa-fafafafafafa',
  '12121212-1212-4121-8121-121212121212',
  decode(repeat('a', 64), 'hex'), repeat('a', 40), 0, 'LEASED',
  0, '{"kind":"renew-before-reclaim-race"}'::jsonb,
  decode(repeat('b', 64), 'hex'), 1, 3,
  clock_timestamp() + interval '1 hour', 1
);
insert into ils_aes_control.task_events (
  event_id, tenant_id, task_id, previous_version, next_version,
  event_type, actor_principal, reason_code, command_digest,
  event_payload, event_digest
) values (
  'fafafafa-0001-4001-8001-fafafafafafa',
  '12121212-1212-4121-8121-121212121212',
  'fafafafa-fafa-4afa-8afa-fafafafafafa',
  -1, 0, 'TASK_ENQUEUED', 'ci:renew-reclaim-setup', 'SMOKE_ENQUEUE',
  decode(repeat('c', 64), 'hex'), '{"state":"LEASED"}'::jsonb,
  decode(repeat('d', 64), 'hex')
);
insert into ils_aes_control.task_leases (
  lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
  token_digest, issued_at, expires_at, kill_switch_generation
) values (
  'fafafafa-0002-4002-8002-fafafafafafa',
  '12121212-1212-4121-8121-121212121212',
  'fafafafa-fafa-4afa-8afa-fafafafafafa',
  1, 'ci:renew-reclaim-worker', decode(repeat('e', 64), 'hex'),
  clock_timestamp(), clock_timestamp() + interval '30 seconds', 0
);
SQL
RENEW_RECLAIM_HOLDER_OUT="$(mktemp)"
RENEW_RECLAIM_RENEW_OUT="$(mktemp)"
RENEW_RECLAIM_RECLAIM_OUT="$(mktemp)"
docker exec -e PGAPPNAME=ils_aes_renew_reclaim_holder -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At >"$RENEW_RECLAIM_HOLDER_OUT" <<'SQL' &
begin;
select task_id from ils_aes_control.tasks
 where task_id = 'fafafafa-fafa-4afa-8afa-fafafafafafa'::uuid
 for update;
select pg_sleep(4);
commit;
SQL
RENEW_RECLAIM_HOLDER_PID=$!
RENEW_RECLAIM_HOLDER_LOCKED=0
for _ in $(seq 1 60); do
  ACTIVE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_renew_reclaim_holder' and state = 'active' and query like 'select pg_sleep%';")"
  if [[ "$ACTIVE" == "1" ]]; then RENEW_RECLAIM_HOLDER_LOCKED=1; break; fi
  sleep 0.05
done
if [[ "$RENEW_RECLAIM_HOLDER_LOCKED" != "1" ]]; then
  kill "$RENEW_RECLAIM_HOLDER_PID" 2>/dev/null || true
  wait "$RENEW_RECLAIM_HOLDER_PID" 2>/dev/null || true
  echo "RENEW_RECLAIM_HOLDER_DID_NOT_LOCK_TASK" >&2
  exit 1
fi
docker exec -e PGAPPNAME=ils_aes_renew_before_reclaim -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$RENEW_RECLAIM_RENEW_OUT" <<'SQL' &
select * from ils_aes_control.renew_task_lease(
  '12121212-1212-4121-8121-121212121212',
  'fafafafa-fafa-4afa-8afa-fafafafafafa',
  'fafafafa-0002-4002-8002-fafafafafafa',
  'ci:renew-reclaim-worker', decode(repeat('e', 64), 'hex'), 1,
  'fafafafa-0003-4003-8003-fafafafafafa',
  decode(repeat('1', 64), 'hex'), decode(repeat('2', 64), 'hex'),
  interval '1 minute'
);
SQL
RENEW_RECLAIM_RENEW_PID=$!
RENEW_RECLAIM_RENEW_WAITING=0
for _ in $(seq 1 60); do
  WAITING="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_renew_before_reclaim' and state = 'active' and wait_event_type = 'Lock' and query ilike '%renew_task_lease%';")"
  if [[ "$WAITING" == "1" ]]; then RENEW_RECLAIM_RENEW_WAITING=1; break; fi
  sleep 0.05
done
if [[ "$RENEW_RECLAIM_RENEW_WAITING" != "1" ]]; then
  kill "$RENEW_RECLAIM_RENEW_PID" 2>/dev/null || true
  wait "$RENEW_RECLAIM_RENEW_PID" 2>/dev/null || true
  kill "$RENEW_RECLAIM_HOLDER_PID" 2>/dev/null || true
  wait "$RENEW_RECLAIM_HOLDER_PID" 2>/dev/null || true
  echo "RENEWAL_DID_NOT_WAIT_FOR_TASK_LOCK" >&2
  exit 1
fi
docker exec -e PGAPPNAME=ils_aes_reclaim_after_renew -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$RENEW_RECLAIM_RECLAIM_OUT" <<'SQL' &
select * from ils_aes_control.reclaim_expired_lease(
  '12121212-1212-4121-8121-121212121212',
  'fafafafa-fafa-4afa-8afa-fafafafafafa',
  'ci:reclaim-after-renew', 'fafafafa-0004-4004-8004-fafafafafafa',
  decode(repeat('3', 64), 'hex'), decode(repeat('4', 64), 'hex'),
  interval '1 second'
);
SQL
RENEW_RECLAIM_RECLAIM_PID=$!
RENEW_RECLAIM_RECLAIM_WAITING=0
for _ in $(seq 1 60); do
  WAITING="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_reclaim_after_renew' and state = 'active' and wait_event_type = 'Lock' and query ilike '%reclaim_expired_lease%';")"
  if [[ "$WAITING" == "1" ]]; then RENEW_RECLAIM_RECLAIM_WAITING=1; break; fi
  sleep 0.05
done
if [[ "$RENEW_RECLAIM_RECLAIM_WAITING" != "1" ]]; then
  kill "$RENEW_RECLAIM_RECLAIM_PID" 2>/dev/null || true
  wait "$RENEW_RECLAIM_RECLAIM_PID" 2>/dev/null || true
  kill "$RENEW_RECLAIM_RENEW_PID" 2>/dev/null || true
  wait "$RENEW_RECLAIM_RENEW_PID" 2>/dev/null || true
  kill "$RENEW_RECLAIM_HOLDER_PID" 2>/dev/null || true
  wait "$RENEW_RECLAIM_HOLDER_PID" 2>/dev/null || true
  echo "RECLAIM_DID_NOT_QUEUE_AFTER_RENEWAL" >&2
  exit 1
fi
wait "$RENEW_RECLAIM_HOLDER_PID"
wait "$RENEW_RECLAIM_RENEW_PID"
wait "$RENEW_RECLAIM_RECLAIM_PID"
if ! grep -q '^RENEWED|' "$RENEW_RECLAIM_RENEW_OUT"; then
  cat "$RENEW_RECLAIM_RENEW_OUT" >&2
  echo "RENEWAL_DID_NOT_WIN_RECLAIM_RACE" >&2
  exit 1
fi
if ! grep -q '^EMPTY|' "$RENEW_RECLAIM_RECLAIM_OUT"; then
  cat "$RENEW_RECLAIM_RECLAIM_OUT" >&2
  echo "RECLAIM_IGNORED_COMMITTED_RENEWAL" >&2
  exit 1
fi
RENEW_RECLAIM_STATE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -F '|' -c \
  "select t.state, t.current_lease_epoch, t.state_version, (l.revoked_at is null), (l.expires_at > clock_timestamp()), (select count(*) from ils_aes_control.task_events where task_id=t.task_id and event_type='TASK_LEASE_RENEWED'), (select count(*) from ils_aes_control.task_events where task_id=t.task_id and event_type='TASK_LEASE_RECLAIMED') from ils_aes_control.tasks t join ils_aes_control.task_leases l on l.task_id=t.task_id where t.task_id='fafafafa-fafa-4afa-8afa-fafafafafafa'::uuid;")"
if [[ "$RENEW_RECLAIM_STATE" != "LEASED|1|1|t|t|1|0" ]]; then
  echo "RENEW_RECLAIM_RACE_STATE_INVALID: $RENEW_RECLAIM_STATE" >&2
  exit 1
fi
rm -f "$RENEW_RECLAIM_HOLDER_OUT" "$RENEW_RECLAIM_RENEW_OUT" "$RENEW_RECLAIM_RECLAIM_OUT"
echo "RENEWAL_BEFORE_RECLAIM_SERIALIZATION_PASS"

# Session A claims the only queued task and deliberately holds its transaction
# open. Session B must observe the row lock and return EMPTY, never the same task.
docker exec -e PGAPPNAME=ils_aes_claim_worker_a -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$A_OUT" <<'SQL' &
begin;
select * from ils_aes_control.claim_next_task(
  '12121212-1212-4121-8121-121212121212',
  'ci:concurrent-worker-a', 'concurrent-claim-a',
  decode(repeat('1', 64), 'hex'),
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'ffffffff-ffff-4fff-8fff-ffffffffffff',
  decode(repeat('2', 64), 'hex'),
  decode(repeat('3', 64), 'hex'),
  decode(repeat('4', 64), 'hex'),
  interval '30 seconds'
);
select pg_sleep(3);
commit;
SQL
A_PID=$!

# Wait until A has returned from the claim function and is holding the task
# row lock while sleeping inside the same transaction.
LOCK_HELD=0
for _ in $(seq 1 60); do
  ACTIVE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_claim_worker_a' and state = 'active' and query like 'select pg_sleep%';")"
  if [[ "$ACTIVE" == "1" ]]; then
    LOCK_HELD=1
    break
  fi
  sleep 0.1
done

if [[ "$LOCK_HELD" != "1" ]]; then
  kill "$A_PID" 2>/dev/null || true
  wait "$A_PID" 2>/dev/null || true
  echo "CONCURRENT_CLAIM_WORKER_A_DID_NOT_REACH_LOCKED_WINDOW" >&2
  exit 1
fi

docker exec -e PGAPPNAME=ils_aes_claim_worker_b -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$B_OUT" <<'SQL'
select * from ils_aes_control.claim_next_task(
  '12121212-1212-4121-8121-121212121212',
  'ci:concurrent-worker-b', 'concurrent-claim-b',
  decode(repeat('5', 64), 'hex'),
  'abab0000-0000-4000-8000-000000000001',
  'abab0000-0000-4000-8000-000000000002',
  decode(repeat('6', 64), 'hex'),
  decode(repeat('7', 64), 'hex'),
  decode(repeat('8', 64), 'hex'),
  interval '30 seconds'
);
SQL

if ! grep -q '^EMPTY|' "$B_OUT"; then
  cat "$B_OUT" >&2
  kill "$A_PID" 2>/dev/null || true
  wait "$A_PID" 2>/dev/null || true
  echo "SECOND_WORKER_DID_NOT_SKIP_LOCKED_TASK" >&2
  exit 1
fi

# A stop writer must wait for A's shared control-row lock. Once A commits,
# the stop advances the generation; a later claim must observe HOLD.
docker exec -e PGAPPNAME=ils_aes_stop_writer "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -c \
  "update ils_aes_control.control_state set kill_switch_active = true, kill_switch_generation = kill_switch_generation + 1 where singleton;" \
  >"$STOP_OUT" &
STOP_PID=$!

STOP_BLOCKED=0
for _ in $(seq 1 60); do
  WAITING="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_stop_writer' and state = 'active' and wait_event_type = 'Lock' and query ilike 'update ils_aes_control.control_state%';")"
  if [[ "$WAITING" == "1" ]]; then
    STOP_BLOCKED=1
    break
  fi
  sleep 0.1
done

if [[ "$STOP_BLOCKED" != "1" ]]; then
  kill "$STOP_PID" 2>/dev/null || true
  wait "$STOP_PID" 2>/dev/null || true
  kill "$A_PID" 2>/dev/null || true
  wait "$A_PID" 2>/dev/null || true
  echo "STOP_WRITER_DID_NOT_WAIT_FOR_ACTIVE_CLAIM" >&2
  exit 1
fi

wait "$A_PID"
if ! grep -q '^CLAIMED|' "$A_OUT"; then
  cat "$A_OUT" >&2
  echo "FIRST_WORKER_DID_NOT_CLAIM_TASK" >&2
  exit 1
fi

wait "$STOP_PID"
if ! grep -q 'UPDATE 1' "$STOP_OUT"; then
  cat "$STOP_OUT" >&2
  echo "STOP_WRITER_DID_NOT_COMMIT" >&2
  exit 1
fi

docker exec -e PGAPPNAME=ils_aes_claim_worker_c -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$STOP_OUT.claim" <<'SQL'
select * from ils_aes_control.claim_next_task(
  '12121212-1212-4121-8121-121212121212',
  'ci:concurrent-worker-c', 'concurrent-claim-c',
  decode(repeat('9', 64), 'hex'),
  'abab0000-0000-4000-8000-000000000003',
  'abab0000-0000-4000-8000-000000000004',
  decode(repeat('a', 64), 'hex'),
  decode(repeat('b', 64), 'hex'),
  decode(repeat('c', 64), 'hex'),
  interval '30 seconds'
);
SQL

if ! grep -q '^HOLD_KILL_SWITCH_ACTIVE|' "$STOP_OUT.claim"; then
  cat "$STOP_OUT.claim" >&2
  echo "POST_STOP_CLAIM_WAS_NOT_HELD" >&2
  exit 1
fi

FINAL_STATE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -F '|' -c \
  "select (select count(*) from ils_aes_control.task_leases where task_id = 'abababab-abab-4bab-8bab-abababababab'::uuid), (select count(*) from ils_aes_control.task_events where task_id = 'abababab-abab-4bab-8bab-abababababab'::uuid), t.state, t.current_lease_epoch, t.state_version, c.kill_switch_active, c.kill_switch_generation from ils_aes_control.tasks t cross join ils_aes_control.control_state c where t.task_id = 'abababab-abab-4bab-8bab-abababababab'::uuid;")"

if [[ "$FINAL_STATE" != "1|2|LEASED|1|1|t|1" ]]; then
  echo "CONCURRENT_CLAIM_FINAL_STATE_INVALID: $FINAL_STATE" >&2
  exit 1
fi

echo "CONCURRENT_CLAIM_SKIP_LOCKED_AND_STOP_ORDERING_PASS"


# Reclaim and kill-switch ordering, first with reclaim holding the shared
# control-row lock. The stop must wait; reclaim linearizes first and the task
# is RETRY_WAIT, but the committed stop blocks all later claims.
docker exec -i "$DB_CONTAINER" psql "${DB_ARGS[@]}" <<'SQL'
begin;
alter table ils_aes_control.control_state disable trigger control_state_monotonic_update;
update ils_aes_control.control_state set kill_switch_active = false where singleton;
alter table ils_aes_control.control_state enable trigger control_state_monotonic_update;
insert into ils_aes_control.tasks (
  task_id, tenant_id, task_hash, source_revision, policy_generation, state,
  state_version, payload, payload_digest, attempt_count, max_attempts,
  expires_at, current_lease_epoch
) values (
  'bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc',
  '12121212-1212-4121-8121-121212121212',
  decode(repeat('b', 64), 'hex'), repeat('b', 40), 0, 'LEASED',
  0, '{"kind":"reclaim-stop-order-a"}'::jsonb, decode(repeat('c', 64), 'hex'),
  1, 3, clock_timestamp() + interval '1 hour', 1
);
insert into ils_aes_control.task_events (
  event_id, tenant_id, task_id, previous_version, next_version,
  event_type, actor_principal, reason_code, command_digest, event_payload, event_digest
) values (
  'bcbcbcbc-0001-4001-8001-bcbcbcbcbcbc',
  '12121212-1212-4121-8121-121212121212',
  'bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc',
  -1, 0, 'TASK_ENQUEUED', 'ci:reclaim-setup', 'SMOKE_ENQUEUE',
  decode(repeat('d', 64), 'hex'), '{"state":"LEASED"}'::jsonb, decode(repeat('e', 64), 'hex')
);
insert into ils_aes_control.task_leases (
  lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
  token_digest, issued_at, expires_at, kill_switch_generation
) values (
  'bcbcbcbc-0002-4002-8002-bcbcbcbcbcbc',
  '12121212-1212-4121-8121-121212121212',
  'bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc',
  1, 'ci:reclaim-worker-a', decode(repeat('f', 64), 'hex'),
  clock_timestamp() - interval '2 minutes', clock_timestamp() - interval '1 minute', 1
);
commit;
SQL

RECLAIM_A_OUT="$(mktemp)"
RECLAIM_STOP_A_OUT="$(mktemp)"
docker exec -e PGAPPNAME=ils_aes_reclaim_worker_a -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$RECLAIM_A_OUT" <<'SQL' &
begin;
select * from ils_aes_control.reclaim_expired_lease(
  '12121212-1212-4121-8121-121212121212',
  'bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc',
  'ci:reclaim-worker-a',
  'bcbcbcbc-0003-4003-8003-bcbcbcbcbcbc',
  decode(repeat('1', 64), 'hex'), decode(repeat('2', 64), 'hex'),
  interval '1 second'
);
select pg_sleep(3);
commit;
SQL
RECLAIM_A_PID=$!
RECLAIM_A_LOCKED=0
for _ in $(seq 1 60); do
  ACTIVE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_reclaim_worker_a' and state = 'active' and query like 'select pg_sleep%';")"
  if [[ "$ACTIVE" == "1" ]]; then RECLAIM_A_LOCKED=1; break; fi
  sleep 0.1
done
if [[ "$RECLAIM_A_LOCKED" != "1" ]]; then
  kill "$RECLAIM_A_PID" 2>/dev/null || true
  wait "$RECLAIM_A_PID" 2>/dev/null || true
  echo "RECLAIM_WORKER_A_DID_NOT_HOLD_CONTROL_LOCK" >&2
  exit 1
fi
docker exec -e PGAPPNAME=ils_aes_reclaim_stop_a "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -c \
  "update ils_aes_control.control_state set kill_switch_active = true, kill_switch_generation = kill_switch_generation + 1 where singleton;" \
  >"$RECLAIM_STOP_A_OUT" &
RECLAIM_STOP_A_PID=$!
RECLAIM_STOP_A_BLOCKED=0
for _ in $(seq 1 60); do
  WAITING="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_reclaim_stop_a' and state = 'active' and wait_event_type = 'Lock' and query ilike 'update ils_aes_control.control_state%';")"
  if [[ "$WAITING" == "1" ]]; then RECLAIM_STOP_A_BLOCKED=1; break; fi
  sleep 0.1
done
if [[ "$RECLAIM_STOP_A_BLOCKED" != "1" ]]; then
  kill "$RECLAIM_STOP_A_PID" 2>/dev/null || true
  wait "$RECLAIM_STOP_A_PID" 2>/dev/null || true
  kill "$RECLAIM_A_PID" 2>/dev/null || true
  wait "$RECLAIM_A_PID" 2>/dev/null || true
  echo "STOP_DID_NOT_WAIT_FOR_RECLAIM" >&2
  exit 1
fi
wait "$RECLAIM_A_PID"
wait "$RECLAIM_STOP_A_PID"
if ! grep -q '^RECLAIMED|.*|RETRY_WAIT|2|1|' "$RECLAIM_A_OUT"; then
  cat "$RECLAIM_A_OUT" >&2
  echo "RECLAIM_FIRST_ORDER_RESULT_INVALID" >&2
  exit 1
fi
RECLAIM_A_STATE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -F '|' -c \
  "select t.state, t.current_lease_epoch, t.state_version, (l.revoked_at is not null), c.kill_switch_active from ils_aes_control.tasks t join ils_aes_control.task_leases l on l.task_id=t.task_id cross join ils_aes_control.control_state c where t.task_id='bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc'::uuid;")"
if [[ "$RECLAIM_A_STATE" != "RETRY_WAIT|2|1|t|t" ]]; then
  echo "RECLAIM_FIRST_ORDER_STATE_INVALID: $RECLAIM_A_STATE" >&2
  exit 1
fi

# Reverse the order: stop owns the exclusive control-row lock first. Reclaim
# waits, then observes the committed stop and must put the task in HOLD.
docker exec -i "$DB_CONTAINER" psql "${DB_ARGS[@]}" <<'SQL'
begin;
alter table ils_aes_control.control_state disable trigger control_state_monotonic_update;
update ils_aes_control.control_state set kill_switch_active = false where singleton;
alter table ils_aes_control.control_state enable trigger control_state_monotonic_update;
insert into ils_aes_control.tasks (
  task_id, tenant_id, task_hash, source_revision, policy_generation, state,
  state_version, payload, payload_digest, attempt_count, max_attempts,
  expires_at, current_lease_epoch
) values (
  'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd',
  '12121212-1212-4121-8121-121212121212',
  decode(repeat('c', 64), 'hex'), repeat('c', 40), 0, 'LEASED',
  0, '{"kind":"reclaim-stop-order-b"}'::jsonb, decode(repeat('d', 64), 'hex'),
  1, 3, clock_timestamp() + interval '1 hour', 1
);
insert into ils_aes_control.task_events (
  event_id, tenant_id, task_id, previous_version, next_version,
  event_type, actor_principal, reason_code, command_digest, event_payload, event_digest
) values (
  'cdcdcdcd-0001-4001-8001-cdcdcdcdcdcd',
  '12121212-1212-4121-8121-121212121212',
  'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd',
  -1, 0, 'TASK_ENQUEUED', 'ci:reclaim-setup', 'SMOKE_ENQUEUE',
  decode(repeat('e', 64), 'hex'), '{"state":"LEASED"}'::jsonb, decode(repeat('f', 64), 'hex')
);
insert into ils_aes_control.task_leases (
  lease_id, tenant_id, task_id, fencing_epoch, worker_principal,
  token_digest, issued_at, expires_at, kill_switch_generation
) values (
  'cdcdcdcd-0002-4002-8002-cdcdcdcdcdcd',
  '12121212-1212-4121-8121-121212121212',
  'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd',
  1, 'ci:reclaim-worker-b', decode(repeat('a', 64), 'hex'),
  clock_timestamp() - interval '2 minutes', clock_timestamp() - interval '1 minute', 2
);
commit;
SQL

RECLAIM_B_OUT="$(mktemp)"
RECLAIM_STOP_B_OUT="$(mktemp)"
docker exec -e PGAPPNAME=ils_aes_reclaim_stop_b -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$RECLAIM_STOP_B_OUT" <<'SQL' &
begin;
update ils_aes_control.control_state
   set kill_switch_active = true, kill_switch_generation = kill_switch_generation + 1
 where singleton;
select pg_sleep(3);
commit;
SQL
RECLAIM_STOP_B_PID=$!
RECLAIM_STOP_B_LOCKED=0
for _ in $(seq 1 60); do
  ACTIVE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_reclaim_stop_b' and state = 'active' and query like 'select pg_sleep%';")"
  if [[ "$ACTIVE" == "1" ]]; then RECLAIM_STOP_B_LOCKED=1; break; fi
  sleep 0.1
done
if [[ "$RECLAIM_STOP_B_LOCKED" != "1" ]]; then
  kill "$RECLAIM_STOP_B_PID" 2>/dev/null || true
  wait "$RECLAIM_STOP_B_PID" 2>/dev/null || true
  echo "STOP_B_DID_NOT_HOLD_CONTROL_LOCK" >&2
  exit 1
fi
docker exec -e PGAPPNAME=ils_aes_reclaim_worker_b -i "$DB_CONTAINER" \
  psql "${DB_ARGS[@]}" -At -F '|' >"$RECLAIM_B_OUT" <<'SQL' &
select * from ils_aes_control.reclaim_expired_lease(
  '12121212-1212-4121-8121-121212121212',
  'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd',
  'ci:reclaim-worker-b',
  'cdcdcdcd-0003-4003-8003-cdcdcdcdcdcd',
  decode(repeat('1', 64), 'hex'), decode(repeat('2', 64), 'hex'),
  interval '1 second'
);
SQL
RECLAIM_B_PID=$!
RECLAIM_B_BLOCKED=0
for _ in $(seq 1 60); do
  WAITING="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -c \
    "select count(*) from pg_stat_activity where application_name = 'ils_aes_reclaim_worker_b' and state = 'active' and wait_event_type = 'Lock' and query ilike '%reclaim_expired_lease%';")"
  if [[ "$WAITING" == "1" ]]; then RECLAIM_B_BLOCKED=1; break; fi
  sleep 0.1
done
if [[ "$RECLAIM_B_BLOCKED" != "1" ]]; then
  kill "$RECLAIM_B_PID" 2>/dev/null || true
  wait "$RECLAIM_B_PID" 2>/dev/null || true
  kill "$RECLAIM_STOP_B_PID" 2>/dev/null || true
  wait "$RECLAIM_STOP_B_PID" 2>/dev/null || true
  echo "RECLAIM_DID_NOT_WAIT_FOR_STOP" >&2
  exit 1
fi
wait "$RECLAIM_STOP_B_PID"
wait "$RECLAIM_B_PID"
if ! grep -q '^RECLAIMED|.*|HOLD|2|1|' "$RECLAIM_B_OUT"; then
  cat "$RECLAIM_B_OUT" >&2
  echo "STOP_FIRST_RECLAIM_RESULT_INVALID" >&2
  exit 1
fi
RECLAIM_B_STATE="$(docker exec "$DB_CONTAINER" psql -U postgres -d ils_aes_ci -At -F '|' -c \
  "select t.state, t.current_lease_epoch, t.state_version, (l.revoked_at is not null), c.kill_switch_active from ils_aes_control.tasks t join ils_aes_control.task_leases l on l.task_id=t.task_id cross join ils_aes_control.control_state c where t.task_id='cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd'::uuid;")"
if [[ "$RECLAIM_B_STATE" != "HOLD|2|1|t|t" ]]; then
  echo "STOP_FIRST_RECLAIM_STATE_INVALID: $RECLAIM_B_STATE" >&2
  exit 1
fi
rm -f "$RECLAIM_A_OUT" "$RECLAIM_STOP_A_OUT" "$RECLAIM_B_OUT" "$RECLAIM_STOP_B_OUT"
echo "CONCURRENT_RECLAIM_STOP_ORDERING_PASS"
