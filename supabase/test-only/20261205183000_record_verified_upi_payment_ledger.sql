-- TEST-only: record verified UPI payments in the canonical payment ledger.
-- Production is intentionally untouched. Promote only after full UPI E2E verification.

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
  v_service_ids uuid[];
  v_item_count integer;
  v_service_id uuid;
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
    -- Lock order before request. This serializes all proofs for one order.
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

    select count(*),array_agg(oi.service_id order by oi.id)
      into v_item_count,v_service_ids
    from public.order_items oi
    where oi.order_id=v_order.id;
    if v_item_count<>1 or v_service_ids is null or cardinality(v_service_ids)<>1 then
      raise exception 'INVALID_ORDER_SERVICE_MAPPING';
    end if;
    v_service_id:=v_service_ids[1];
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

    -- A ledger entry is created only after the admin verifies the actual UPI transaction.
    insert into public.payments(
      order_id,gateway,gateway_order_id,gateway_payment_id,
      amount,currency,status,paid_at
    )
    values(
      v_order.id,'upi_manual',v_order.order_number,v_proof.transaction_ref,
      v_proof.amount,v_proof.currency,'paid',now()
    )
    returning id into v_payment_id;

    insert into public.payment_events(payment_id,event_type,data)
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

    insert into public.entitlements(user_id,service_id,order_id,status,starts_at)
    values(v_order.user_id,v_service_id,v_order.id,'active',now())
    on conflict (user_id,service_id,order_id) where order_id is not null do nothing;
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
