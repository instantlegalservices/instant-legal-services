
-- Durable, private retry ledger for objects returned by the admin deletion RPC.
create table if not exists public.ils_storage_cleanup_queue (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null,
  object_path text not null,
  entity_type text not null,
  entity_id text not null,
  actor_user_id uuid,
  status text not null default 'pending' check (status in ('pending','processing','completed','needs_review')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
-- Keep history rows, but permit only one non-completed cleanup lifecycle per object path.
alter table public.ils_storage_cleanup_queue
  drop constraint if exists ils_storage_cleanup_queue_bucket_id_object_path_key;
create unique index if not exists ils_storage_cleanup_queue_active_path_uidx
  on public.ils_storage_cleanup_queue(bucket_id, object_path)
  where status <> 'completed';
alter table public.ils_storage_cleanup_queue enable row level security;
drop policy if exists ils_storage_cleanup_queue_admin_select on public.ils_storage_cleanup_queue;
create policy ils_storage_cleanup_queue_admin_select on public.ils_storage_cleanup_queue
  for select to authenticated using (public.ils_is_admin());
revoke all on public.ils_storage_cleanup_queue from public, anon, authenticated;
grant select on public.ils_storage_cleanup_queue to authenticated;
grant all on public.ils_storage_cleanup_queue to service_role;
create index if not exists ils_storage_cleanup_queue_due_idx
  on public.ils_storage_cleanup_queue(next_attempt_at, created_at)
  where status='pending';

create or replace function public.ils_enqueue_storage_cleanup(
  p_items jsonb, p_entity_type text, p_entity_id text, p_actor_user_id uuid
) returns integer
language plpgsql security definer set search_path=''
as $$
declare item jsonb; queued integer := 0; inserted integer := 0; b text; p text;
begin
  if jsonb_typeof(coalesce(p_items,'[]'::jsonb)) <> 'array' then
    raise exception 'Storage cleanup payload must be an array';
  end if;
  for item in select value from jsonb_array_elements(coalesce(p_items,'[]'::jsonb))
  loop
    b := item->>'bucket'; p := item->>'path';
    if b not in ('advocate-photo-pending','payment-proofs','client-matter-documents')
       or p is null or btrim(p)='' or p like '/%' or p like '%/'
       or p ~ '[[:cntrl:]]' or position(chr(92) in p) > 0
       or exists (select 1 from unnest(string_to_array(p,'/')) part where part in ('','.','..')) then
      raise exception 'Invalid storage cleanup item';
    end if;
    insert into public.ils_storage_cleanup_queue(bucket_id,object_path,entity_type,entity_id,actor_user_id)
    values(b,p,p_entity_type,p_entity_id,p_actor_user_id)
    on conflict (bucket_id, object_path) where status <> 'completed' do nothing;
    -- Never auto-requeue a needs_review item or reset an in-flight lease.
    -- A human must reconcile the object key before explicitly retrying it.
    get diagnostics inserted = row_count;
    queued := queued + inserted;
  end loop;
  return queued;
end $$;
revoke all on function public.ils_enqueue_storage_cleanup(jsonb,text,text,uuid) from public,anon,authenticated;
grant execute on function public.ils_enqueue_storage_cleanup(jsonb,text,text,uuid) to service_role;

create or replace function public.ils_claim_storage_cleanup(p_limit integer default 50)
returns table(id uuid,bucket_id text,object_path text,attempts integer)
language plpgsql security definer set search_path=''
as $$
begin
  return query
  with picked as (
    select q.id from public.ils_storage_cleanup_queue q
    where (q.status='pending' and q.next_attempt_at <= now())
       or (q.status='processing' and q.claimed_at < now() - interval '10 minutes')
    order by q.next_attempt_at,q.created_at
    for update skip locked limit greatest(1,least(coalesce(p_limit,50),100))
  )
  update public.ils_storage_cleanup_queue q
  set status='processing',attempts=q.attempts+1,claimed_at=now(),updated_at=now()
  from picked where q.id=picked.id
  returning q.id,q.bucket_id,q.object_path,q.attempts;
end $$;
revoke all on function public.ils_claim_storage_cleanup(integer) from public,anon,authenticated;
grant execute on function public.ils_claim_storage_cleanup(integer) to service_role;

-- Selected-matter-only deletion RPC with transactional Storage cleanup enqueue.
-- Restrict client deletion to the selected matter and its explicitly linked service requests/orders.
-- Preserve other matters and orders belonging to the same authenticated user.
-- Harden admin deletion RPC for Edge Function service-role execution.
-- The Edge Function authenticates the administrator and passes the actor UUID explicitly.
create or replace function public.ils_admin_delete_data(
  p_entity_type text,
  p_entity_id text,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := p_actor_user_id;
  v_id bigint;
  v_order uuid;
  v_user uuid;
  v_photo text;
  v_adv_photo text;
  v_req_ids uuid[];
  v_order_ids uuid[];
  v_storage jsonb := '[]'::jsonb;
  v_payment_storage jsonb := '[]'::jsonb;
  v_doc_storage jsonb := '[]'::jsonb;
  v_summary jsonb := '{}'::jsonb;
  v_count bigint := 0;
begin
  if v_actor is null or not exists (select 1 from public.ils_admin_users where user_id=v_actor) then
    raise exception 'Administrator access required';
  end if;
  if p_entity_type not in ('advocate','professional','client','order') then raise exception 'Unsupported deletion target'; end if;
  if p_entity_id is null or btrim(p_entity_id)='' then raise exception 'Deletion target id is required'; end if;

  if p_entity_type='advocate' then
    v_id:=p_entity_id::bigint;
    select auth_user_id, coalesce(nullif(photo_storage_path,''),nullif(profile_photo_path,'')) into v_user,v_adv_photo
      from public.advocate_registrations where id=v_id for update;
    if not found then raise exception 'Advocate profile not found'; end if;
    if v_adv_photo is not null then v_storage:=jsonb_build_array(jsonb_build_object('bucket','advocate-photo-pending','path',v_adv_photo)); end if;
    delete from public.advocate_assignments where advocate_id=v_id;
    delete from public.advocate_registrations where id=v_id;
    get diagnostics v_count=row_count;
    v_summary:=jsonb_build_object('profile_rows',v_count,'profile_photo_cleanup',v_adv_photo is not null);
    insert into public.ils_admin_deletion_audit(entity_type,entity_id,actor_user_id,summary) values(p_entity_type,p_entity_id,v_actor,v_summary);
    perform public.ils_enqueue_storage_cleanup(v_storage,p_entity_type,p_entity_id,v_actor);
    return jsonb_build_object('ok',true,'entity_type',p_entity_type,'entity_id',p_entity_id,'auth_user_id',v_user,'storage',v_storage,'summary',v_summary);
  end if;

  if p_entity_type='professional' then
    v_id:=p_entity_id::bigint;
    select auth_user_id,photo_storage_path into v_user,v_photo from public.professional_join_requests where id=v_id for update;
    if not found then raise exception 'Professional profile not found'; end if;
    if v_photo is not null and btrim(v_photo)<>'' then v_storage:=jsonb_build_array(jsonb_build_object('bucket','advocate-photo-pending','path',v_photo)); end if;
    delete from public.professional_join_requests where id=v_id;
    get diagnostics v_count=row_count;
    v_summary:=jsonb_build_object('profile_rows',v_count);
    insert into public.ils_admin_deletion_audit(entity_type,entity_id,actor_user_id,summary) values(p_entity_type,p_entity_id,v_actor,v_summary);
    perform public.ils_enqueue_storage_cleanup(v_storage,p_entity_type,p_entity_id,v_actor);
    return jsonb_build_object('ok',true,'entity_type',p_entity_type,'entity_id',p_entity_id,'auth_user_id',v_user,'storage',v_storage,'summary',v_summary);
  end if;

  if p_entity_type='order' then
    v_order:=p_entity_id::uuid;
    select user_id into v_user from public.orders where id=v_order for update;
    if not found then raise exception 'Order not found'; end if;
    -- Financial, tax and challan evidence is durable business history. Do not cascade-delete it.
    if exists (select 1 from public.payments where order_id=v_order)
       or exists (select 1 from public.ils_upi_submissions where order_id=v_order)
       or exists (select 1 from public.ils_gst_work_assignments where order_id=v_order)
       or exists (select 1 from public.ils_challan_fee_credits where source_order_id=v_order or applied_to_order_id=v_order) then
      raise exception 'Order has financial or compliance records; archive or reconcile it instead of deleting';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('bucket','payment-proofs','path',screenshot_path)) filter (where screenshot_path is not null and btrim(screenshot_path)<>''),'[]'::jsonb)
      into v_storage from public.payment_proofs where order_id=v_order;
    delete from public.ils_action_assistance_queue where order_id=v_order;
    delete from public.entitlements where order_id=v_order;
    delete from public.orders where id=v_order;
    v_summary:=jsonb_build_object('order_deleted',true);
    insert into public.ils_admin_deletion_audit(entity_type,entity_id,actor_user_id,summary) values(p_entity_type,p_entity_id,v_actor,v_summary);
    perform public.ils_enqueue_storage_cleanup(v_storage,p_entity_type,p_entity_id,v_actor);
    return jsonb_build_object('ok',true,'entity_type',p_entity_type,'entity_id',p_entity_id,'auth_user_id',null,'storage',coalesce(v_storage,'[]'::jsonb),'summary',v_summary);
  end if;

  v_id:=p_entity_id::bigint;
  select id into v_id from public.client_requirements where id=v_id for update;
  if not found then raise exception 'Client matter not found'; end if;
  -- GST work assignments retain a RESTRICT FK to the matter. Refuse destructive
  -- deletion while GST work history is linked; an explicit archive/reconciliation
  -- workflow is required instead of silently losing or orphaning compliance history.
  if exists (select 1 from public.ils_gst_work_assignments where client_requirement_id=v_id) then
    raise exception 'Client matter has GST work history; archive or reconcile it instead of deleting';
  end if;

  select coalesce(array_agg(sr.id),'{}'::uuid[]) into v_req_ids from public.service_requests sr where sr.client_requirement_id=v_id;
  select coalesce(array_agg(o.id),'{}'::uuid[]) into v_order_ids from public.orders o where o.service_request_id=any(v_req_ids);

  -- Preserve service requests, orders, payment proofs, tax assignments, challan credits,
  -- UPI evidence and entitlements. Their matter FK is SET NULL; they remain auditable.
  -- Only matter-scoped documents are queued for object cleanup (their rows cascade with the matter).
  select coalesce(jsonb_agg(jsonb_build_object('bucket','client-matter-documents','path',cmd.storage_path)) filter (where cmd.storage_path is not null and btrim(cmd.storage_path)<>''),'[]'::jsonb)
    into v_doc_storage from public.client_matter_documents cmd where cmd.lead_id=v_id;
  v_storage:=coalesce(v_doc_storage,'[]'::jsonb);
  delete from public.customer_profiles where client_requirement_id=v_id;
  delete from public.client_requirements where id=v_id;
  v_summary:=jsonb_build_object('client_matter_deleted',true,'financial_and_service_history_preserved',true);
  insert into public.ils_admin_deletion_audit(entity_type,entity_id,actor_user_id,summary) values(p_entity_type,p_entity_id,v_actor,v_summary);
  perform public.ils_enqueue_storage_cleanup(v_storage,p_entity_type,p_entity_id,v_actor);
  return jsonb_build_object('ok',true,'entity_type',p_entity_type,'entity_id',p_entity_id,'auth_user_id',null,'storage',coalesce(v_storage,'[]'::jsonb),'summary',v_summary);
end;
$function$;

revoke execute on function public.ils_admin_delete_data(text,text,uuid) from public,anon,authenticated;
grant execute on function public.ils_admin_delete_data(text,text,uuid) to service_role;
