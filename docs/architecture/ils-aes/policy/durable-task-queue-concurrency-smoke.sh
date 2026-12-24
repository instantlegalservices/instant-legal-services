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
commit;
SQL

A_OUT="$(mktemp)"
B_OUT="$(mktemp)"
STOP_OUT="$(mktemp)"
cleanup() {
  rm -f "$A_OUT" "$B_OUT" "$STOP_OUT" "$STOP_OUT.claim"
}
trap cleanup EXIT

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
