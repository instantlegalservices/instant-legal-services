-- Rollback for 20261206210000_record_verified_upi_payment_ledger_production.sql
-- Restores the exact pre-migration Production verifier definition captured
-- from Production before rollout. This does NOT delete payment ledger rows,
-- payment events, entitlements, or reverse any paid order.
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
  v_decision text := lower(trim(coalesce(p_decision,'')));
  v_service_id uuid;
  v_order_user uuid;
begin
  if v_user is null or not public.ils_is_admin() then
    raise exception 'ADMIN_REQUIRED';
  end if;

  if v_decision not in ('verified','rejected') then
    raise exception 'INVALID_DECISION';
  end if;

  select * into v_proof
  from public.payment_proofs
  where id=p_proof_id
  for update;

  if not found then raise exception 'PROOF_NOT_FOUND'; end if;
  if v_proof.status <> 'pending' then raise exception 'PROOF_ALREADY_DECIDED'; end if;

  if v_decision='verified' then
    update public.payment_proofs
    set status='verified',
        verification_notes=nullif(trim(p_notes),''),
        verified_at=now(),
        verified_by=v_user
    where id=p_proof_id;

    update public.orders
    set status='paid'
    where id=v_proof.order_id and status='pending';

    if not found then
      raise exception 'ORDER_NOT_PENDING';
    end if;

    select o.user_id into v_order_user
    from public.orders o
    where o.id=v_proof.order_id;

    update public.service_requests
    set status='paid'
    where id=(select service_request_id from public.orders where id=v_proof.order_id);

    select oi.service_id into v_service_id
    from public.order_items oi
    where oi.order_id=v_proof.order_id
    order by oi.id
    limit 1;

    if v_service_id is not null and v_order_user is not null then
      if not exists (
        select 1 from public.entitlements e
        where e.user_id=v_order_user
          and e.service_id=v_service_id
          and e.order_id=v_proof.order_id
      ) then
        insert into public.entitlements(
          user_id,service_id,order_id,status,starts_at
        )
        values(
          v_order_user,v_service_id,v_proof.order_id,'active',now()
        );
      end if;
    end if;
  else
    update public.payment_proofs
    set status='rejected',
        verification_notes=nullif(trim(p_notes),''),
        verified_at=now(),
        verified_by=v_user
    where id=p_proof_id;
  end if;

  return jsonb_build_object(
    'ok',true,
    'proof_id',p_proof_id,
    'decision',v_decision,
    'order_id',v_proof.order_id
  );
end;
$function$;

REVOKE ALL ON FUNCTION public.ils_admin_verify_upi_payment_proof(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ils_admin_verify_upi_payment_proof(uuid,text,text) TO authenticated, service_role;
