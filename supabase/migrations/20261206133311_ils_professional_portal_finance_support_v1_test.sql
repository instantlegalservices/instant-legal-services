-- TEST-only ILS Professional Portal finance/support schema.
-- Bank account ciphertext is installed in a follow-up migration; do not apply to Production before TEST release gates pass.
create table if not exists public.ils_professional_bank_accounts (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "account_holder_name" text not null,
  "account_number" text not null,
  "account_last4" text not null,
  "ifsc_code" text not null,
  "bank_name" text not null,
  "verification_status" text default 'PENDING'::text not null,
  "verification_note" text,
  "verified_by" uuid,
  "verified_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  CHECK ((account_number ~~ 'ENC:%'::text)),
  CHECK (((char_length(account_number) >= 6) AND (char_length(account_number) <= 34))),
  CHECK (((char_length(account_holder_name) >= 2) AND (char_length(account_holder_name) <= 120))),
  CHECK ((ifsc_code ~ '^[A-Z]{4}0[A-Z0-9]{6}$'::text)),
  CHECK (((char_length(bank_name) >= 2) AND (char_length(bank_name) <= 120))),
  PRIMARY KEY (id),
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  UNIQUE (user_id),
  CHECK ((verification_status = ANY (ARRAY['PENDING'::text, 'VERIFIED'::text, 'REJECTED'::text]))),
  FOREIGN KEY (verified_by) REFERENCES auth.users(id)
);

create table if not exists public.ils_professional_profile_change_requests (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "requested_changes" jsonb not null,
  "status" text default 'PENDING_REVIEW'::text not null,
  "admin_note" text,
  "reviewed_by" uuid,
  "reviewed_at" timestamp with time zone,
  "applied_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  CHECK (((jsonb_typeof(requested_changes) = 'object'::text) AND (requested_changes <> '{}'::jsonb))),
  PRIMARY KEY (id),
  FOREIGN KEY (reviewed_by) REFERENCES auth.users(id),
  CHECK ((status = ANY (ARRAY['PENDING_REVIEW'::text, 'APPROVED'::text, 'REJECTED'::text]))),
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.ils_professional_support_tickets (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "category" text not null,
  "subject" text not null,
  "description" text not null,
  "priority" text default 'NORMAL'::text not null,
  "status" text default 'OPEN'::text not null,
  "resolution_note" text,
  "assigned_to" uuid,
  "resolved_by" uuid,
  "resolved_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  FOREIGN KEY (assigned_to) REFERENCES auth.users(id),
  CHECK ((category = ANY (ARRAY['ACCOUNT'::text, 'PROFILE'::text, 'ASSIGNMENT'::text, 'PAYMENT'::text, 'WITHDRAWAL'::text, 'TECHNICAL'::text, 'OTHER'::text]))),
  CHECK (((char_length(description) >= 10) AND (char_length(description) <= 4000))),
  PRIMARY KEY (id),
  CHECK ((priority = ANY (ARRAY['LOW'::text, 'NORMAL'::text, 'HIGH'::text, 'URGENT'::text]))),
  FOREIGN KEY (resolved_by) REFERENCES auth.users(id),
  CHECK ((status = ANY (ARRAY['OPEN'::text, 'IN_PROGRESS'::text, 'WAITING_FOR_USER'::text, 'RESOLVED'::text, 'CLOSED'::text]))),
  CHECK (((char_length(subject) >= 5) AND (char_length(subject) <= 140))),
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.ils_professional_withdrawal_requests (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "payout_ledger_id" uuid not null,
  "bank_account_id" uuid not null,
  "amount" numeric(12,2) not null,
  "status" text default 'SUBMITTED'::text not null,
  "professional_note" text,
  "admin_note" text,
  "reviewed_by" uuid,
  "reviewed_at" timestamp with time zone,
  "paid_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  CHECK ((amount > (0)::numeric)),
  FOREIGN KEY (bank_account_id) REFERENCES ils_professional_bank_accounts(id),
  FOREIGN KEY (payout_ledger_id) REFERENCES ils_associate_payout_ledger(id),
  PRIMARY KEY (id),
  FOREIGN KEY (reviewed_by) REFERENCES auth.users(id),
  CHECK ((status = ANY (ARRAY['SUBMITTED'::text, 'UNDER_REVIEW'::text, 'APPROVED'::text, 'REJECTED'::text, 'PAID'::text, 'CANCELLED'::text]))),
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
create unique index if not exists ils_prof_withdrawal_one_active_per_ledger on public.ils_professional_withdrawal_requests(payout_ledger_id) where status not in ('REJECTED','CANCELLED');
create index if not exists ils_prof_withdrawal_user_created on public.ils_professional_withdrawal_requests(user_id,created_at desc);
create index if not exists ils_prof_support_user_created on public.ils_professional_support_tickets(user_id,created_at desc);
create index if not exists ils_prof_profile_change_user_created on public.ils_professional_profile_change_requests(user_id,created_at desc);
alter table public.ils_professional_bank_accounts enable row level security;
revoke all on public.ils_professional_bank_accounts from anon, authenticated;
alter table public.ils_professional_withdrawal_requests enable row level security;
revoke all on public.ils_professional_withdrawal_requests from anon, authenticated;
alter table public.ils_professional_support_tickets enable row level security;
revoke all on public.ils_professional_support_tickets from anon, authenticated;
alter table public.ils_professional_profile_change_requests enable row level security;
revoke all on public.ils_professional_profile_change_requests from anon, authenticated;
CREATE OR REPLACE FUNCTION public.ils_admin_list_professional_finance_support()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not public.ils_is_admin() then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 return jsonb_build_object(
  'bank_accounts',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'user_id',b.user_id,'account_holder_name',b.account_holder_name,'masked_account','••••'||b.account_last4,'ifsc_code',b.ifsc_code,'bank_name',b.bank_name,'verification_status',b.verification_status,'created_at',b.created_at) order by b.created_at desc) from public.ils_professional_bank_accounts b),'[]'::jsonb),
  'withdrawals',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'user_id',w.user_id,'payout_ledger_id',w.payout_ledger_id,'amount',w.amount,'status',w.status,'professional_note',w.professional_note,'admin_note',w.admin_note,'created_at',w.created_at) order by w.created_at desc) from public.ils_professional_withdrawal_requests w),'[]'::jsonb),
  'tickets',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'user_id',t.user_id,'category',t.category,'subject',t.subject,'description',t.description,'priority',t.priority,'status',t.status,'created_at',t.created_at) order by t.created_at desc) from public.ils_professional_support_tickets t),'[]'::jsonb),
  'profile_changes',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'user_id',c.user_id,'requested_changes',c.requested_changes,'status',c.status,'created_at',c.created_at) order by c.created_at desc) from public.ils_professional_profile_change_requests c),'[]'::jsonb)
 );
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_admin_review_professional_bank_account(p_bank_account_id uuid, p_decision text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_decision text:=upper(trim(coalesce(p_decision,'')));
begin
 if v_uid is null or not public.ils_is_admin() then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if v_decision not in ('VERIFIED','REJECTED') then raise exception 'INVALID_DECISION'; end if;
 update public.ils_professional_bank_accounts set verification_status=v_decision,verification_note=left(coalesce(p_note,''),1000),verified_by=v_uid,verified_at=now(),updated_at=now() where id=p_bank_account_id;
 if not found then raise exception 'BANK_ACCOUNT_NOT_FOUND'; end if;
 return jsonb_build_object('ok',true,'status',v_decision);
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_admin_review_professional_profile_change(p_request_id uuid, p_decision text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_req public.ils_professional_profile_change_requests%rowtype; v_email text; v_adv_id bigint; v_prof_id bigint; v_assoc_id uuid; v_decision text:=upper(trim(coalesce(p_decision,''))); v_changes jsonb;
begin
 if v_uid is null or not public.ils_is_admin() then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if v_decision not in ('APPROVED','REJECTED') then raise exception 'INVALID_DECISION'; end if;
 select * into v_req from public.ils_professional_profile_change_requests where id=p_request_id for update;
 if not found or v_req.status<>'PENDING_REVIEW' then raise exception 'PROFILE_CHANGE_NOT_PENDING'; end if;
 v_changes:=v_req.requested_changes;
 select lower(coalesce(email,'')) into v_email from auth.users where id=v_req.user_id;
 select id into v_adv_id from public.advocate_registrations where auth_user_id=v_req.user_id or (auth_user_id is null and lower(coalesce(email,''))=v_email) order by created_at desc limit 1;
 select id into v_prof_id from public.professional_join_requests where auth_user_id=v_req.user_id or (auth_user_id is null and lower(coalesce(email,''))=v_email) order by created_at desc limit 1;
 select id into v_assoc_id from public.ils_associate_applications where user_id=v_req.user_id order by created_at desc limit 1;
 if v_decision='APPROVED' then
  if v_adv_id is not null then
   update public.advocate_registrations set mobile=coalesce(v_changes->>'mobile',mobile),practice_state=coalesce(v_changes->>'practice_state',practice_state),district_court=coalesce(v_changes->>'district_court',district_court),primary_practice_area=coalesce(v_changes->>'primary_practice_area',primary_practice_area) where id=v_adv_id;
  elsif v_prof_id is not null then
   update public.professional_join_requests set mobile=coalesce(v_changes->>'mobile',mobile),state=coalesce(v_changes->>'state',state),city=coalesce(v_changes->>'city',city),specialization=coalesce(v_changes->>'specialization',specialization),years_of_experience=case when v_changes ? 'years_of_experience' then (v_changes->>'years_of_experience')::integer else years_of_experience end,firm_or_organization=coalesce(v_changes->>'firm_or_organization',firm_or_organization),address=coalesce(v_changes->>'address',address),extra_skills=coalesce(v_changes->>'extra_skills',extra_skills) where id=v_prof_id;
  elsif v_assoc_id is not null then
   update public.ils_associate_applications set mobile=coalesce(v_changes->>'mobile',mobile),city=coalesce(v_changes->>'city',city),state=coalesce(v_changes->>'state',state),additional_skills=coalesce(v_changes->>'extra_skills',additional_skills),updated_at=now() where id=v_assoc_id;
  else raise exception 'PROFESSIONAL_SOURCE_PROFILE_NOT_FOUND'; end if;
 end if;
 update public.ils_professional_profile_change_requests set status=v_decision,admin_note=left(coalesce(p_note,''),1000),reviewed_by=v_uid,reviewed_at=now(),applied_at=case when v_decision='APPROVED' then now() else null end where id=p_request_id;
 return jsonb_build_object('ok',true,'status',v_decision);
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_admin_update_professional_support_ticket(p_ticket_id uuid, p_status text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_status text:=upper(trim(coalesce(p_status,'')));
begin
 if v_uid is null or not public.ils_is_admin() then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if v_status not in ('IN_PROGRESS','WAITING_FOR_USER','RESOLVED','CLOSED','OPEN') then raise exception 'INVALID_TICKET_STATUS'; end if;
 update public.ils_professional_support_tickets set status=v_status,resolution_note=left(coalesce(p_note,''),2000),resolved_by=case when v_status in ('RESOLVED','CLOSED') then v_uid else null end,resolved_at=case when v_status in ('RESOLVED','CLOSED') then now() else null end,updated_at=now() where id=p_ticket_id;
 if not found then raise exception 'TICKET_NOT_FOUND'; end if;
 return jsonb_build_object('ok',true,'status',v_status);
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_admin_update_professional_withdrawal(p_request_id uuid, p_status text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_status text:=upper(trim(coalesce(p_status,''))); v_req public.ils_professional_withdrawal_requests%rowtype; v_ledger public.ils_associate_payout_ledger%rowtype;
begin
 if v_uid is null or not public.ils_is_admin() then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
 if v_status not in ('UNDER_REVIEW','APPROVED','REJECTED','PAID') then raise exception 'INVALID_WITHDRAWAL_STATUS'; end if;
 select * into v_req from public.ils_professional_withdrawal_requests where id=p_request_id for update;
 if not found then raise exception 'WITHDRAWAL_REQUEST_NOT_FOUND'; end if;
 if v_req.status in ('PAID','REJECTED','CANCELLED') then raise exception 'WITHDRAWAL_REQUEST_FINAL'; end if;
 if v_status='PAID' then
  select * into v_ledger from public.ils_associate_payout_ledger where id=v_req.payout_ledger_id;
  if not found or v_ledger.status<>'PAID' then raise exception 'PAYOUT_LEDGER_MUST_BE_PAID_FIRST'; end if;
 end if;
 update public.ils_professional_withdrawal_requests set status=v_status,admin_note=left(coalesce(p_note,''),1000),reviewed_by=v_uid,reviewed_at=now(),paid_at=case when v_status='PAID' then now() else paid_at end,updated_at=now() where id=p_request_id;
 return jsonb_build_object('ok',true,'status',v_status);
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_professional_create_support_ticket(p_category text, p_subject text, p_description text, p_priority text DEFAULT 'NORMAL'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_id uuid; v_category text:=upper(trim(coalesce(p_category,''))); v_priority text:=upper(trim(coalesce(p_priority,'NORMAL')));
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
 if v_category not in ('ACCOUNT','PROFILE','ASSIGNMENT','PAYMENT','WITHDRAWAL','TECHNICAL','OTHER') then raise exception 'INVALID_TICKET_CATEGORY'; end if;
 if v_priority not in ('LOW','NORMAL','HIGH','URGENT') then raise exception 'INVALID_TICKET_PRIORITY'; end if;
 if length(trim(coalesce(p_subject,''))) not between 5 and 140 then raise exception 'INVALID_TICKET_SUBJECT'; end if;
 if length(trim(coalesce(p_description,''))) not between 10 and 4000 then raise exception 'INVALID_TICKET_DESCRIPTION'; end if;
 insert into public.ils_professional_support_tickets(user_id,category,subject,description,priority)
 values(v_uid,v_category,trim(p_subject),trim(p_description),v_priority) returning id into v_id;
 return jsonb_build_object('ok',true,'ticket_id',v_id,'status','OPEN');
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_professional_financial_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_bank jsonb; v_available numeric(12,2); v_pending numeric(12,2); v_paid numeric(12,2); v_hold numeric(12,2); v_ledgers jsonb; v_requests jsonb;
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
 select case when b.id is null then null else jsonb_build_object('id',b.id,'account_holder_name',b.account_holder_name,'masked_account','••••'||b.account_last4,'ifsc_code',b.ifsc_code,'bank_name',b.bank_name,'verification_status',b.verification_status,'verification_note',b.verification_note) end
 into v_bank from public.ils_professional_bank_accounts b where b.user_id=v_uid;
 select coalesce(sum(l.final_amount),0) into v_available
 from public.ils_associate_payout_ledger l
 where l.user_id=v_uid and l.status='APPROVED'
 and not exists(select 1 from public.ils_professional_withdrawal_requests w where w.payout_ledger_id=l.id and w.status not in ('REJECTED','CANCELLED'));
 select coalesce(sum(final_amount),0) into v_pending from public.ils_associate_payout_ledger where user_id=v_uid and status in ('PENDING','APPROVED','PROCESSING');
 select coalesce(sum(final_amount),0) into v_paid from public.ils_associate_payout_ledger where user_id=v_uid and status='PAID';
 select coalesce(sum(final_amount),0) into v_hold from public.ils_associate_payout_ledger where user_id=v_uid and status='ON_HOLD';
 select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'amount',l.final_amount,'status',l.status,'created_at',l.created_at) order by l.created_at desc),'[]'::jsonb)
 into v_ledgers from public.ils_associate_payout_ledger l
 where l.user_id=v_uid and l.status='APPROVED'
 and not exists(select 1 from public.ils_professional_withdrawal_requests w where w.payout_ledger_id=l.id and w.status not in ('REJECTED','CANCELLED'));
 select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'amount',w.amount,'status',w.status,'created_at',w.created_at,'admin_note',w.admin_note) order by w.created_at desc),'[]'::jsonb)
 into v_requests from public.ils_professional_withdrawal_requests w where w.user_id=v_uid;
 return jsonb_build_object('bank_account',v_bank,'available_to_withdraw',v_available,'pending',v_pending,'paid',v_paid,'on_hold',v_hold,'eligible_payouts',v_ledgers,'withdrawal_requests',v_requests);
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_professional_list_profile_change_requests()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
 return jsonb_build_object('requests',coalesce((select jsonb_agg(jsonb_build_object('id',id,'requested_changes',requested_changes,'status',status,'admin_note',admin_note,'created_at',created_at) order by created_at desc) from public.ils_professional_profile_change_requests where user_id=v_uid),'[]'::jsonb));
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_professional_list_support_tickets()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
 return jsonb_build_object('tickets',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'category',t.category,'subject',t.subject,'description',t.description,'priority',t.priority,'status',t.status,'resolution_note',t.resolution_note,'created_at',t.created_at,'updated_at',t.updated_at) order by t.created_at desc) from public.ils_professional_support_tickets t where t.user_id=v_uid),'[]'::jsonb));
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_professional_portal_identity_ok()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_email text:=lower(coalesce(auth.jwt()->>'email','')); v_count integer:=0;
begin
 if v_uid is null then return false; end if;
 if exists(select 1 from public.ils_associate_trust_profiles t where t.user_id=v_uid and t.role_type='ASSISTANT') then return true; end if;
 select
  (select count(*) from public.advocate_registrations a where a.auth_user_id=v_uid or (a.auth_user_id is null and lower(coalesce(a.email,''))=v_email))
 + (select count(*) from public.professional_join_requests p where p.auth_user_id=v_uid or (p.auth_user_id is null and lower(coalesce(p.email,''))=v_email))
 + (select count(*) from public.ils_associate_applications x where x.user_id=v_uid)
 into v_count;
 return v_count=1;
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_professional_request_profile_change(p_changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_id uuid; v_allowed constant text[]:=array['mobile','state','city','specialization','years_of_experience','firm_or_organization','address','extra_skills','practice_state','district_court','primary_practice_area'];
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
 if p_changes is null or jsonb_typeof(p_changes)<>'object' or p_changes='{}'::jsonb then raise exception 'PROFILE_CHANGES_REQUIRED'; end if;
 if exists(select 1 from jsonb_object_keys(p_changes) k where not (k=any(v_allowed))) then raise exception 'PROTECTED_PROFILE_FIELD'; end if;
 if (select count(*) from public.ils_professional_profile_change_requests where user_id=v_uid and status='PENDING_REVIEW')>0 then raise exception 'PROFILE_CHANGE_ALREADY_PENDING'; end if;
 insert into public.ils_professional_profile_change_requests(user_id,requested_changes) values(v_uid,p_changes) returning id into v_id;
 return jsonb_build_object('ok',true,'request_id',v_id,'status','PENDING_REVIEW');
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_professional_request_withdrawal(p_payout_ledger_id uuid, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_ledger public.ils_associate_payout_ledger%rowtype; v_bank public.ils_professional_bank_accounts%rowtype; v_id uuid;
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
 if p_payout_ledger_id is null then raise exception 'PAYOUT_LEDGER_REQUIRED'; end if;
 select * into v_bank from public.ils_professional_bank_accounts where user_id=v_uid for update;
 if not found or v_bank.verification_status<>'VERIFIED' then raise exception 'VERIFIED_BANK_ACCOUNT_REQUIRED'; end if;
 select * into v_ledger from public.ils_associate_payout_ledger where id=p_payout_ledger_id and user_id=v_uid for update;
 if not found or v_ledger.status<>'APPROVED' then raise exception 'PAYOUT_NOT_AVAILABLE'; end if;
 if exists(select 1 from public.ils_professional_withdrawal_requests where payout_ledger_id=v_ledger.id and status not in ('REJECTED','CANCELLED')) then raise exception 'WITHDRAWAL_ALREADY_REQUESTED'; end if;
 insert into public.ils_professional_withdrawal_requests(user_id,payout_ledger_id,bank_account_id,amount,professional_note)
 values(v_uid,v_ledger.id,v_bank.id,v_ledger.final_amount,left(coalesce(p_note,''),1000)) returning id into v_id;
 return jsonb_build_object('ok',true,'request_id',v_id,'amount',v_ledger.final_amount,'status','SUBMITTED');
end;
$function$


CREATE OR REPLACE FUNCTION public.ils_professional_save_bank_account(p_account_holder_name text, p_account_number text, p_ifsc_code text, p_bank_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_id uuid; v_last4 text; v_ifsc text:=upper(trim(coalesce(p_ifsc_code,''))); v_key text; v_cipher text;
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
 if length(trim(coalesce(p_account_holder_name,''))) not between 2 and 120 then raise exception 'INVALID_ACCOUNT_HOLDER'; end if;
 if length(trim(coalesce(p_account_number,''))) not between 6 and 34 or trim(p_account_number) !~ '^[0-9]+$' then raise exception 'INVALID_ACCOUNT_NUMBER'; end if;
 if v_ifsc !~ '^[A-Z]{4}0[A-Z0-9]{6}$' then raise exception 'INVALID_IFSC'; end if;
 if length(trim(coalesce(p_bank_name,''))) not between 2 and 120 then raise exception 'INVALID_BANK_NAME'; end if;
 select decrypted_secret into v_key from vault.decrypted_secrets where name='ils_professional_bank_encryption_key' limit 1;
 if v_key is null then raise exception 'BANK_ENCRYPTION_KEY_UNAVAILABLE'; end if;
 v_last4:=right(trim(p_account_number),4);
 v_cipher:='ENC:'||encode(extensions.pgp_sym_encrypt(trim(p_account_number),v_key),'base64');
 insert into public.ils_professional_bank_accounts(user_id,account_holder_name,account_number,account_last4,ifsc_code,bank_name,verification_status,verification_note,verified_by,verified_at,updated_at)
 values(v_uid,trim(p_account_holder_name),v_cipher,v_last4,v_ifsc,trim(p_bank_name),'PENDING',null,null,null,now())
 on conflict(user_id) do update set account_holder_name=excluded.account_holder_name,account_number=excluded.account_number,account_last4=excluded.account_last4,ifsc_code=excluded.ifsc_code,bank_name=excluded.bank_name,verification_status='PENDING',verification_note=null,verified_by=null,verified_at=null,updated_at=now()
 returning id into v_id;
 return jsonb_build_object('ok',true,'bank_account_id',v_id,'masked_account','••••'||v_last4,'ifsc',v_ifsc,'verification_status','PENDING');
end;
$function$

revoke all on function public.ils_professional_portal_identity_ok() from public,anon,authenticated;
revoke all on function public.ils_professional_save_bank_account(text,text,text,text) from public,anon;
grant execute on function public.ils_professional_save_bank_account(text,text,text,text) to authenticated;
revoke all on function public.ils_professional_financial_overview() from public,anon;
grant execute on function public.ils_professional_financial_overview() to authenticated;
revoke all on function public.ils_professional_request_withdrawal(uuid,text) from public,anon;
grant execute on function public.ils_professional_request_withdrawal(uuid,text) to authenticated;
revoke all on function public.ils_professional_create_support_ticket(text,text,text,text) from public,anon;
grant execute on function public.ils_professional_create_support_ticket(text,text,text,text) to authenticated;
revoke all on function public.ils_professional_list_support_tickets() from public,anon;
grant execute on function public.ils_professional_list_support_tickets() to authenticated;
revoke all on function public.ils_professional_request_profile_change(jsonb) from public,anon;
grant execute on function public.ils_professional_request_profile_change(jsonb) to authenticated;
revoke all on function public.ils_professional_list_profile_change_requests() from public,anon;
grant execute on function public.ils_professional_list_profile_change_requests() to authenticated;
revoke all on function public.ils_admin_list_professional_finance_support() from public,anon,authenticated;
grant execute on function public.ils_admin_list_professional_finance_support() to authenticated;
revoke all on function public.ils_admin_review_professional_bank_account(uuid,text,text) from public,anon,authenticated;
grant execute on function public.ils_admin_review_professional_bank_account(uuid,text,text) to authenticated;
revoke all on function public.ils_admin_update_professional_withdrawal(uuid,text,text) from public,anon,authenticated;
grant execute on function public.ils_admin_update_professional_withdrawal(uuid,text,text) to authenticated;
revoke all on function public.ils_admin_update_professional_support_ticket(uuid,text,text) from public,anon,authenticated;
grant execute on function public.ils_admin_update_professional_support_ticket(uuid,text,text) to authenticated;
revoke all on function public.ils_admin_review_professional_profile_change(uuid,text,text) from public,anon,authenticated;
grant execute on function public.ils_admin_review_professional_profile_change(uuid,text,text) to authenticated;
