#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
MIGRATION="supabase/migrations/20261209183100_atomic_checkout_intent_idempotency.sql"

psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 <<'SQL'
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE TABLE public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE public.service_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES public.services(id),
  price numeric NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.service_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  service_id uuid NOT NULL REFERENCES public.services(id),
  tool_run_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  service_request_id uuid REFERENCES public.service_requests(id),
  order_number text NOT NULL UNIQUE,
  subtotal numeric NOT NULL,
  discount numeric NOT NULL,
  total numeric NOT NULL,
  currency text NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id),
  service_id uuid NOT NULL REFERENCES public.services(id),
  quantity integer NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL,
  total numeric NOT NULL
);

INSERT INTO public.services(slug,name) VALUES
  ('digital-form-assistance','Digital Form Assistance'),
  ('official-route-guidance','Official Route Guidance');
INSERT INTO public.service_prices(service_id,price,currency)
SELECT id, CASE slug WHEN 'digital-form-assistance' THEN 160 ELSE 19 END, 'INR'
FROM public.services;
SQL

psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$MIGRATION"

USER_ID="11111111-1111-4111-8111-111111111111"
OTHER_USER_ID="22222222-2222-4222-8222-222222222222"
INTENT="ci-checkout-intent-atomic-20261209"

call_order() {
  local user_id="$1"
  local slug="$2"
  local intent="$3"
  psql "$DATABASE_URL" -X -qAt -v ON_ERROR_STOP=1 -c "
    BEGIN;
    SET LOCAL request.jwt.claim.sub = '$user_id';
    SELECT public.ils_create_service_order(
      '$slug',
      jsonb_build_object('checkout_intent_id', '$intent', 'test_run', true),
      NULL
    );
    COMMIT;
  " | grep -E '^\{' | tail -n 1
}

# Race two independent sessions against the same intent.
call_order "$USER_ID" "digital-form-assistance" "$INTENT" > /tmp/ils-order-a.json &
PID_A=$!
call_order "$USER_ID" "digital-form-assistance" "$INTENT" > /tmp/ils-order-b.json &
PID_B=$!
wait "$PID_A"
wait "$PID_B"

ORDER_A="$(jq -r '.order_id' /tmp/ils-order-a.json)"
ORDER_B="$(jq -r '.order_id' /tmp/ils-order-b.json)"
test -n "$ORDER_A"
test "$ORDER_A" = "$ORDER_B"

COUNTS="$(psql "$DATABASE_URL" -X -qAt -v ON_ERROR_STOP=1 -c "
  SELECT
    (SELECT COUNT(*) FROM public.service_requests
      WHERE user_id='$USER_ID' AND details->>'checkout_intent_id'='$INTENT')
    || ':' ||
    (SELECT COUNT(*) FROM public.orders
      WHERE user_id='$USER_ID' AND service_request_id IN (
        SELECT id FROM public.service_requests
        WHERE user_id='$USER_ID' AND details->>'checkout_intent_id'='$INTENT'
      ));
")"
test "$COUNTS" = "1:1"

# Reusing the key for another service must fail closed.
if call_order "$USER_ID" "official-route-guidance" "$INTENT" >/tmp/ils-conflict.json 2>/tmp/ils-conflict.err; then
  echo "Expected CHECKOUT_INTENT_CONFLICT but call succeeded" >&2
  exit 1
fi
grep -q "CHECKOUT_INTENT_CONFLICT" /tmp/ils-conflict.err

# The same opaque key is scoped to the authenticated user, not globally.
OTHER_RESULT="$(call_order "$OTHER_USER_ID" "digital-form-assistance" "$INTENT")"
OTHER_ORDER="$(printf '%s' "$OTHER_RESULT" | jq -r '.order_id')"
test -n "$OTHER_ORDER"
test "$OTHER_ORDER" != "$ORDER_A"

# The unique index also blocks inserts that bypass the RPC.
if psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "
  INSERT INTO public.service_requests(user_id,service_id,details,status)
  SELECT '$USER_ID', id, jsonb_build_object('checkout_intent_id','$INTENT'), 'pending'
  FROM public.services WHERE slug='digital-form-assistance';
" >/tmp/ils-direct-duplicate.out 2>/tmp/ils-direct-duplicate.err; then
  echo "Expected unique index to reject direct duplicate intent" >&2
  exit 1
fi
grep -q "service_requests_user_checkout_intent_uidx" /tmp/ils-direct-duplicate.err

# Nullable legacy user_id rows must not bypass the database uniqueness guarantee.
ANONYMOUS_INTENT="ci-anonymous-checkout-intent-20261209"
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "
  INSERT INTO public.service_requests(user_id,service_id,details,status)
  SELECT NULL, id, jsonb_build_object('checkout_intent_id','$ANONYMOUS_INTENT'), 'pending'
  FROM public.services WHERE slug='digital-form-assistance';
"
if psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "
  INSERT INTO public.service_requests(user_id,service_id,details,status)
  SELECT NULL, id, jsonb_build_object('checkout_intent_id','$ANONYMOUS_INTENT'), 'pending'
  FROM public.services WHERE slug='digital-form-assistance';
" >/tmp/ils-anonymous-duplicate.out 2>/tmp/ils-anonymous-duplicate.err; then
  echo "Expected unique index to reject duplicate anonymous checkout intent" >&2
  exit 1
fi
grep -q "service_requests_user_checkout_intent_uidx" /tmp/ils-anonymous-duplicate.err

echo "PASS: concurrent same-intent calls return one order; service conflicts fail; users are isolated; direct duplicates and nullable-user duplicates are blocked."
