-- Read-only TEST preflight for the professional free-quota migration chain.
-- Intentionally fails closed when any dependency is missing.
do $$
declare
  missing text[] := array[]::text[];
  required record;
begin
  if to_regclass('public.ils_professional_tool_usage') is null then
    missing := array_append(missing, 'public.ils_professional_tool_usage (apply base 50-use migration first)');
  end if;
  if to_regclass('public.ils_professional_tool_usage_events') is null then
    missing := array_append(missing, 'public.ils_professional_tool_usage_events (apply base 50-use migration first)');
  end if;
  if to_regclass('public.professional_join_requests') is null then
    missing := array_append(missing, 'public.professional_join_requests');
  end if;
  if to_regclass('public.advocate_registrations') is null then
    missing := array_append(missing, 'public.advocate_registrations');
  end if;

  for required in
    select * from (values
      ('professional_join_requests','auth_user_id'),
      ('professional_join_requests','status'),
      ('professional_join_requests','verification_status'),
      ('professional_join_requests','undertaking_accepted'),
      ('professional_join_requests','professional_type'),
      ('professional_join_requests','created_at'),
      ('advocate_registrations','auth_user_id'),
      ('advocate_registrations','status'),
      ('advocate_registrations','verification_status'),
      ('advocate_registrations','undertaking_accepted'),
      ('advocate_registrations','created_at')
    ) as x(table_name,column_name)
  loop
    if not exists (
      select 1 from information_schema.columns c
      where c.table_schema='public'
        and c.table_name=required.table_name
        and c.column_name=required.column_name
    ) then
      missing := array_append(missing, format('public.%I.%I', required.table_name, required.column_name));
    end if;
  end loop;

  if cardinality(missing) > 0 then
    raise exception 'PREFLIGHT_BLOCKED: %', array_to_string(missing, '; ');
  end if;

  raise notice 'PREFLIGHT_PASS: base quota tables and strict-eligibility registration schema are present';
end;
$$;
