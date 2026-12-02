-- Expand the existing professional quota profession constraint before the
-- strict approved-member eligibility function is installed.
-- Additive only: no quota counters, paid checkout, UPI proof, or records changed.

do $$
begin
  if to_regclass('public.ils_professional_tool_usage') is null then
    raise exception 'DEPENDENCY_MISSING: apply 20260927081029_professional_tool_free_usage_50.sql first';
  end if;
end;
$$;

alter table public.ils_professional_tool_usage
  drop constraint if exists ils_professional_tool_usage_profession_check;

alter table public.ils_professional_tool_usage
  add constraint ils_professional_tool_usage_profession_check
  check (profession in (
    'advocate', 'ca', 'cs', 'hr', 'gst_practitioner', 'assistant_associate'
  ));

comment on constraint ils_professional_tool_usage_profession_check
  on public.ils_professional_tool_usage is
  'Supported ILS professional categories. Eligibility is independently enforced by ils_professional_member_context().';
