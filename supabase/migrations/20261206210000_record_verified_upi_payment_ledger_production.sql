-- Production-schema candidate: record manually verified UPI proofs in the canonical ledger.
-- Uses Production payment_events.payload (TEST uses data). Do not deploy until approved E2E.

-- Fail safely rather than building uniqueness guarantees over ambiguous legacy rows.
DO $preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.payments
    WHERE status='paid' AND order_id IS NOT NULL
    GROUP BY order_id HAVING count(*)>1
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_PAID_PAYMENTS_PER_ORDER';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.entitlements
    WHERE order_id IS NOT NULL
    GROUP BY user_id,service_id,order_id HAVING count(*)>1
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_ORDER_ENTITLEMENTS';
  END IF;
END;
$preflight$;

-- Database-enforced idempotency, including callers outside this RPC.
CREATE UNIQUE INDEX IF NOT EXISTS payments_one_paid_per_order_idx
  ON public.payments(order_id)
  WHERE status='paid' AND order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS entitlements_one_per_order_service_idx
  ON public.entitlements(user_id,service_id,order_id)
  WHERE order_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.ils_admin_verify_upi_payment_proof(
  p_proof_id uuid,
  p_decision text,
  p_notes text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_user uuid := auth.uid();
  v_proof public.payment_proofs%rowtype;
  v_order public.orders%rowtype;
  v_request public.service_requests%rowtype;
  v_decision text := lower(trim(coalesce(p_decision,'')));
  v_service_id uuid;
  v_item_count integer;
  v_payment_id uuid;
begin
  if v_user is null or not public.ils_is_admin() then
    raise exception 'ADMIN_REQUIRED';
  end if;
  if p_proof_id is null then raise exception 'PROOF_ID_REQUIRED'; end if;
  if v_decision not in ('verified','rejected') then raise exception 'INVALID_DECISION'; end if;
  if p_notes is not null and char_length(p_notes)>2000 then raise exception 'INVALID_NOTES'; end if;

  select * into v_proof
  from public.payment_proofs
  where id=p_proof_id
  for update;
  if not found then raise exception 'PROOF_NOT_FOUND'; end if;
  if v_proof.status<>'pending' then raise exception 'PROOF_ALREADY_DECIDED'; end if;

  if v_decision='verified' then
    -- Serialize all verification attempts for the same order.
    select * into v_order
    from public.orders
    where id=v_proof.order_id
    for update;
    if not found then raise exception 'ORDER_NOT_FOUND'; end if;
    if v_order.user_id is distinct from v_proof.user_id then
      raise exception 'PROOF_ORDER_OWNER_MISMATCH';
    end if;
    if v_order.status<>'pending' then raise exception 'ORDER_NOT_PENDING'; end if;
    if v_order.total is null or abs(v_order.total-v_proof.amount)>0.01 then
      raise exception 'PAYMENT_AMOUNT_MISMATCH';
    end if;
    if v_order.currency is distinct from v_proof.currency then
      raise exception 'PAYMENT_CURRENCY_MISMATCH';
    end if;
    if v_order.service_request_id is null then
      raise exception 'SERVICE_REQUEST_REQUIRED';
    end if;

    select * into v_request
    from public.service_requests
    where id=v_order.service_request_id
      and user_id=v_order.user_id
    for update;
    if not found then raise exception 'SERVICE_REQUEST_OWNER_MISMATCH'; end if;
    if v_request.status<>'pending' then raise exception 'SERVICE_REQUEST_NOT_PENDING'; end if;

    select count(*),min(oi.service_id::text)::uuid
      into v_item_count,v_service_id
    from public.order_items oi
    where oi.order_id=v_order.id;
    if v_item_count<>1 or v_service_id is null then
      raise exception 'INVALID_ORDER_SERVICE_MAPPING';
    end if;
    if v_service_id is distinct from v_request.service_id then
      raise exception 'ORDER_SERVICE_REQUEST_MISMATCH';
    end if;

    update public.payment_proofs
    set status='verified',
        verification_notes=nullif(trim(p_notes),''),
        verified_at=now(),
        verified_by=v_user
    where id=p_proof_id and status='pending';
    if not found then raise exception 'PROOF_ALREADY_DECIDED'; end if;

    update public.orders set status='paid'
    where id=v_order.id and status='pending';
    if not found then raise exception 'ORDER_NOT_PENDING'; end if;

    update public.service_requests set status='paid'
    where id=v_request.id and status='pending';
    if not found then raise exception 'SERVICE_REQUEST_NOT_PENDING'; end if;

    insert into public.payments(
      order_id,gateway,gateway_order_id,gateway_payment_id,
      amount,currency,status,paid_at
    )
    values(
      v_order.id,'upi_manual',v_order.order_number,v_proof.transaction_ref,
      v_proof.amount,v_proof.currency,'paid',now()
    )
    returning id into v_payment_id;

    -- Production column is payload; do not copy the TEST-only data-column migration.
    insert into public.payment_events(payment_id,event_type,payload)
    values(
      v_payment_id,
      'upi_payment_verified',
      jsonb_build_object(
        'proof_id',p_proof_id,
        'order_id',v_order.id,
        'order_number',v_order.order_number,
        'amount',v_proof.amount,
        'currency',v_proof.currency,
        'verified_by',v_user,
        'transaction_ref',v_proof.transaction_ref
      )
    );

    -- Order row lock serializes same-order verification; keep entitlement creation idempotent.
    if not exists (
      select 1 from public.entitlements e
      where e.user_id=v_order.user_id
        and e.service_id=v_service_id
        and e.order_id=v_order.id
    ) then
      insert into public.entitlements(user_id,service_id,order_id,status,starts_at)
      values(v_order.user_id,v_service_id,v_order.id,'active',now());
    end if;
  else
    update public.payment_proofs
    set status='rejected',
        verification_notes=nullif(trim(p_notes),''),
        verified_at=now(),
        verified_by=v_user
    where id=p_proof_id and status='pending';
    if not found then raise exception 'PROOF_ALREADY_DECIDED'; end if;
  end if;

  return jsonb_build_object(
    'ok',true,'proof_id',p_proof_id,'decision',v_decision,
    'order_id',v_proof.order_id,'payment_id',v_payment_id
  );
end;
$function$;

REVOKE ALL ON FUNCTION public.ils_admin_verify_upi_payment_proof(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_verify_upi_payment_proof(uuid,text,text) TO authenticated;
