-- ILS GST professional free-quota eligibility hardening.
-- Only a verified, approved and onboarded professional linked to the authenticated
-- account may qualify. This replaces the permissive legacy "not rejected/cancelled"
-- predicate. It does not alter quota counters, checkout, UPI proof handling or UI.

create or replace function public.ils_professional_member_context()
returns table(is_member boolean, profession text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  approved_profession text;
begin
  if uid is null then
    return query select false, null::text;
    return;
  end if;

  -- Match by immutable authenticated user ID only. Email and JWT metadata are
  -- intentionally not accepted as proof of onboarding or professional status.
  select candidate.profession
    into approved_profession
  from (
    select lower(trim(p.professional_type)) as profession, p.created_at
    from public.professional_join_requests p
    where p.auth_user_id = uid
      and lower(trim(coalesce(p.status, ''))) = 'approved'
      and lower(trim(coalesce(p.verification_status, ''))) = 'approved'
      and p.undertaking_accepted is true
      and lower(trim(p.professional_type)) in
        ('ca', 'cs', 'hr', 'gst_practitioner', 'assistant_associate')

    union all

    select 'advocate'::text as profession, ar.created_at
    from public.advocate_registrations ar
    where ar.auth_user_id = uid
      and lower(trim(coalesce(ar.status, ''))) = 'approved'
      and lower(trim(coalesce(ar.verification_status, ''))) = 'approved'
      and ar.undertaking_accepted is true
  ) candidate
  order by candidate.created_at desc, candidate.profession asc
  limit 1;

  return query
  select approved_profession is not null, approved_profession;
end;
$$;

revoke all on function public.ils_professional_member_context() from public;
grant execute on function public.ils_professional_member_context() to authenticated;

comment on function public.ils_professional_member_context() is
  'Returns professional free-quota eligibility only for the authenticated user linked to an approved, verified registration with accepted undertaking. Email/JWT metadata alone never grants eligibility.';
