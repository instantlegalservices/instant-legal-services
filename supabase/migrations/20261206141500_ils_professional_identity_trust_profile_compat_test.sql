-- TEST-only compatibility: recognize verified system-created Professional Trust Profile identities.
-- Existing Assistant behavior is preserved. No Production migration is authorized by this file.
CREATE OR REPLACE FUNCTION public.ils_professional_portal_identity_ok()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_email text:=lower(coalesce(auth.jwt()->>'email','')); v_count integer:=0;
begin
 if v_uid is null then return false; end if;
 if exists(
  select 1 from public.ils_associate_trust_profiles t
  where t.user_id=v_uid and t.role_type in ('ASSISTANT','PROFESSIONAL')
 ) then return true; end if;
 select
  (select count(*) from public.advocate_registrations a where a.auth_user_id=v_uid or (a.auth_user_id is null and lower(coalesce(a.email,''))=v_email))
 + (select count(*) from public.professional_join_requests p where p.auth_user_id=v_uid or (p.auth_user_id is null and lower(coalesce(p.email,''))=v_email))
 + (select count(*) from public.ils_associate_applications x where x.user_id=v_uid)
 into v_count;
 return v_count=1;
end;
$function$;

revoke all on function public.ils_professional_portal_identity_ok() from public,anon,authenticated;
