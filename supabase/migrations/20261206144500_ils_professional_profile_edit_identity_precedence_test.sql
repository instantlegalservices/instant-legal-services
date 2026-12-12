-- TEST-only identity precedence fix for admin-approved profile edits.
-- Prefer the row explicitly linked to auth.uid() over any legacy email-only row.
-- This prevents an older unlinked registration with a reused email from being edited instead.
CREATE OR REPLACE FUNCTION public.ils_admin_review_professional_profile_change(
 p_request_id uuid,
 p_decision text,
 p_note text DEFAULT NULL::text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_uid uuid:=auth.uid();
 v_req public.ils_professional_profile_change_requests%rowtype;
 v_email text;
 v_adv_id bigint;
 v_prof_id bigint;
 v_assoc_id uuid;
 v_decision text:=upper(trim(coalesce(p_decision,'')));
 v_changes jsonb;
begin
 if v_uid is null or not public.ils_is_admin() then
  raise exception 'ADMIN_REQUIRED' using errcode='42501';
 end if;
 if v_decision not in ('APPROVED','REJECTED') then raise exception 'INVALID_DECISION'; end if;
 select * into v_req
 from public.ils_professional_profile_change_requests
 where id=p_request_id for update;
 if not found or v_req.status<>'PENDING_REVIEW' then
  raise exception 'PROFILE_CHANGE_NOT_PENDING';
 end if;
 v_changes:=v_req.requested_changes;
 select lower(coalesce(email,'')) into v_email
 from auth.users where id=v_req.user_id;

 select id into v_adv_id
 from public.advocate_registrations
 where auth_user_id=v_req.user_id
    or (auth_user_id is null and lower(coalesce(email,''))=v_email)
 order by (auth_user_id=v_req.user_id) desc, created_at desc
 limit 1;

 select id into v_prof_id
 from public.professional_join_requests
 where auth_user_id=v_req.user_id
    or (auth_user_id is null and lower(coalesce(email,''))=v_email)
 order by (auth_user_id=v_req.user_id) desc, created_at desc
 limit 1;

 select id into v_assoc_id
 from public.ils_associate_applications
 where user_id=v_req.user_id
 order by created_at desc limit 1;

 if v_decision='APPROVED' then
  if v_adv_id is not null then
   update public.advocate_registrations
   set mobile=coalesce(v_changes->>'mobile',mobile),
       practice_state=coalesce(v_changes->>'practice_state',practice_state),
       district_court=coalesce(v_changes->>'district_court',district_court),
       primary_practice_area=coalesce(v_changes->>'primary_practice_area',primary_practice_area)
   where id=v_adv_id;
  elsif v_prof_id is not null then
   update public.professional_join_requests
   set mobile=coalesce(v_changes->>'mobile',mobile),
       state=coalesce(v_changes->>'state',state),
       city=coalesce(v_changes->>'city',city),
       specialization=coalesce(v_changes->>'specialization',specialization),
       years_of_experience=case when v_changes ? 'years_of_experience'
         then (v_changes->>'years_of_experience')::integer else years_of_experience end,
       firm_or_organization=coalesce(v_changes->>'firm_or_organization',firm_or_organization),
       address=coalesce(v_changes->>'address',address),
       extra_skills=coalesce(v_changes->>'extra_skills',extra_skills)
   where id=v_prof_id;
  elsif v_assoc_id is not null then
   update public.ils_associate_applications
   set mobile=coalesce(v_changes->>'mobile',mobile),
       city=coalesce(v_changes->>'city',city),
       state=coalesce(v_changes->>'state',state),
       additional_skills=coalesce(v_changes->>'extra_skills',additional_skills),
       updated_at=now()
   where id=v_assoc_id;
  elsif exists(
   select 1 from public.ils_associate_trust_profiles
   where user_id=v_req.user_id and role_type in ('ASSISTANT','PROFESSIONAL')
  ) then
   update public.ils_associate_trust_profiles
   set city=coalesce(v_changes->>'city',city),
       state=coalesce(v_changes->>'state',state),
       updated_at=now()
   where user_id=v_req.user_id and role_type in ('ASSISTANT','PROFESSIONAL');
  else
   raise exception 'PROFESSIONAL_SOURCE_PROFILE_NOT_FOUND';
  end if;
 end if;

 update public.ils_professional_profile_change_requests
 set status=v_decision,
     admin_note=left(coalesce(p_note,''),1000),
     reviewed_by=v_uid,
     reviewed_at=now(),
     applied_at=case when v_decision='APPROVED' then now() else null end
 where id=p_request_id;
 return jsonb_build_object('ok',true,'status',v_decision);
end;
$function$;

revoke all on function public.ils_admin_review_professional_profile_change(uuid,text,text) from public,anon;
grant execute on function public.ils_admin_review_professional_profile_change(uuid,text,text) to authenticated;
