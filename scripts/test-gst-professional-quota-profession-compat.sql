-- Read-only schema contract test. Run after the profession compatibility migration.
do $$
declare
  definition text;
  expected text[] := array['advocate','ca','cs','hr','gst_practitioner','assistant_associate'];
  profession text;
begin
  if to_regclass('public.ils_professional_tool_usage') is null then
    raise exception 'FAIL: professional usage ledger is missing';
  end if;
  select pg_get_constraintdef(c.oid) into definition
  from pg_constraint c
  where c.conrelid = 'public.ils_professional_tool_usage'::regclass
    and c.conname = 'ils_professional_tool_usage_profession_check'
    and c.contype = 'c';
  if definition is null then raise exception 'FAIL: profession constraint is missing'; end if;
  foreach profession in array expected loop
    if position(quote_literal(profession) in definition) = 0 then
      raise exception 'FAIL: profession % is not allowed: %', profession, definition;
    end if;
  end loop;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='ils_professional_tool_usage' and column_name='free_limit') then
    raise exception 'FAIL: free_limit column missing';
  end if;
  raise notice 'PASS: all six professional categories are accepted by schema constraint';
end;
$$;
