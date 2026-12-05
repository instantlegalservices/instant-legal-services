-- Harden SECURITY DEFINER quota RPCs against object shadowing.
-- All application objects in these functions are explicitly schema-qualified.
-- pg_catalog remains implicitly searched by PostgreSQL even with an empty path.
-- Keep the existing function bodies, ownership and EXECUTE ACLs unchanged.

alter function public.ils_professional_member_context()
  set search_path = '';

alter function public.ils_reserve_professional_tool_use(text, uuid, text)
  set search_path = '';

alter function public.ils_settle_professional_tool_use(uuid, text)
  set search_path = '';

-- Reassert the intended caller boundary without granting direct table access.
revoke all on function public.ils_professional_member_context() from public, anon;
revoke all on function public.ils_reserve_professional_tool_use(text, uuid, text) from public, anon;
revoke all on function public.ils_settle_professional_tool_use(uuid, text) from public, anon;

grant execute on function public.ils_professional_member_context() to authenticated, service_role;
grant execute on function public.ils_reserve_professional_tool_use(text, uuid, text) to authenticated, service_role;
grant execute on function public.ils_settle_professional_tool_use(uuid, text) to authenticated, service_role;

comment on function public.ils_professional_member_context() is
  'Returns the authenticated caller approved professional membership context; SECURITY DEFINER with empty search_path.';
comment on function public.ils_reserve_professional_tool_use(text, uuid, text) is
  'Atomically reserves one approved professional free-tool use; SECURITY DEFINER with empty search_path.';
comment on function public.ils_settle_professional_tool_use(uuid, text) is
  'Settles an owned professional tool reservation; only success consumes quota; SECURITY DEFINER with empty search_path.';
