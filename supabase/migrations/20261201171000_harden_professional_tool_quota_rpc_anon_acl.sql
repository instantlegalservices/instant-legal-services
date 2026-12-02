-- Remove default/legacy anonymous grants from SECURITY DEFINER quota RPCs.
-- These endpoints are only for authenticated ILS professionals.
revoke all on function public.ils_professional_member_context() from public, anon;
revoke all on function public.ils_get_professional_tool_usage() from public, anon;
revoke all on function public.ils_consume_professional_tool_use(text) from public, anon;

grant execute on function public.ils_professional_member_context() to authenticated;
grant execute on function public.ils_get_professional_tool_usage() to authenticated;
grant execute on function public.ils_consume_professional_tool_use(text) to authenticated;

alter function public.ils_professional_member_context() set search_path = public, pg_temp;
alter function public.ils_get_professional_tool_usage() set search_path = public, pg_temp;
alter function public.ils_consume_professional_tool_use(text) set search_path = public, pg_temp;
