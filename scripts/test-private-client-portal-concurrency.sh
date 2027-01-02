#!/usr/bin/env bash
set -euo pipefail

: "${PGPASSWORD:?PGPASSWORD must be set for disposable PostgreSQL}"
PGHOST="${PGHOST:-127.0.0.1}"
PGPORT="${PGPORT:-5432}"
PGUSER="${PGUSER:-postgres}"
PGDATABASE="${PGDATABASE:-ils_test}"
export PGHOST PGPORT PGUSER PGDATABASE

token="fixture-token-valid"
mobile="9876543210"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

# Reset only the synthetic fixture created by test-private-client-portal-rpcs.sql.
psql -v ON_ERROR_STOP=1 -qAt <<'SQL'
UPDATE public.client_requirements
SET client_access_expires_at = now() + interval '30 days'
WHERE client_access_token = 'fixture-token-valid'
  AND mobile = '9876543210';

DELETE FROM public.client_chat_messages
WHERE lead_id = (
  SELECT id FROM public.client_requirements
  WHERE client_access_token = 'fixture-token-valid'
    AND mobile = '9876543210'
)
AND sender_role = 'client';
SQL

pids=()
for i in $(seq 1 10); do
  (
    psql -v ON_ERROR_STOP=1 -qAt \
      -c "SELECT COALESCE((public.send_client_portal_message(
        '$token', '$mobile', 'Concurrent synthetic message $i'
      )->>'ok')::boolean, false);" \
      >"$tmp_dir/result-$i" 2>"$tmp_dir/error-$i"
  ) &
  pids+=("$!")
done

for pid in "${pids[@]}"; do
  wait "$pid"
done

accepted="$(grep -hxc 't' "$tmp_dir"/result-* | awk '{sum += $1} END {print sum+0}')"
rejected="$(grep -hxc 'f' "$tmp_dir"/result-* | awk '{sum += $1} END {print sum+0}')"

if [[ "$accepted" -ne 5 || "$rejected" -ne 5 ]]; then
  echo "FAIL: expected exactly 5 accepted and 5 rejected concurrent messages; got accepted=$accepted rejected=$rejected"
  cat "$tmp_dir"/error-* >&2 || true
  cat "$tmp_dir"/result-* >&2 || true
  exit 1
fi

stored="$(psql -v ON_ERROR_STOP=1 -qAt -c "SELECT count(*) FROM public.client_chat_messages WHERE lead_id = (SELECT id FROM public.client_requirements WHERE client_access_token = '$token') AND sender_role = 'client' AND created_at > now() - interval '5 minutes';")"
if [[ "$stored" -ne 5 ]]; then
  echo "FAIL: expected 5 persisted client messages, found $stored"
  exit 1
fi

echo "PASS: 10 concurrent synthetic sends produced exactly 5 accepted, 5 rejected, and 5 persisted client messages."
