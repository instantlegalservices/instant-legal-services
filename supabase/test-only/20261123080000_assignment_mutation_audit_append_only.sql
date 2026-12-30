-- TEST-only hardening: make assignment mutation audit records append-only.
-- The SECURITY DEFINER mutation_commit owner remains the supported INSERT path.
-- API roles, including service_role, cannot write directly to either audit table.

CREATE OR REPLACE FUNCTION public.ils_professional_assignment_audit_append_only_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  RAISE EXCEPTION 'ASSIGNMENT_MUTATION_AUDIT_APPEND_ONLY';
END;
$function$;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE
  ON public.ils_professional_assignment_mutation_audit
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE
  ON public.ils_professional_assignment_mutation_event_chain
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS ils_professional_assignment_mutation_audit_no_row_mutation
  ON public.ils_professional_assignment_mutation_audit;
CREATE TRIGGER ils_professional_assignment_mutation_audit_no_row_mutation
  BEFORE UPDATE OR DELETE ON public.ils_professional_assignment_mutation_audit
  FOR EACH ROW
  EXECUTE FUNCTION public.ils_professional_assignment_audit_append_only_guard();

DROP TRIGGER IF EXISTS ils_professional_assignment_mutation_audit_no_truncate
  ON public.ils_professional_assignment_mutation_audit;
CREATE TRIGGER ils_professional_assignment_mutation_audit_no_truncate
  BEFORE TRUNCATE ON public.ils_professional_assignment_mutation_audit
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.ils_professional_assignment_audit_append_only_guard();

DROP TRIGGER IF EXISTS ils_professional_assignment_mutation_event_chain_no_row_mutation
  ON public.ils_professional_assignment_mutation_event_chain;
CREATE TRIGGER ils_professional_assignment_mutation_event_chain_no_row_mutation
  BEFORE UPDATE OR DELETE ON public.ils_professional_assignment_mutation_event_chain
  FOR EACH ROW
  EXECUTE FUNCTION public.ils_professional_assignment_audit_append_only_guard();

DROP TRIGGER IF EXISTS ils_professional_assignment_mutation_event_chain_no_truncate
  ON public.ils_professional_assignment_mutation_event_chain;
CREATE TRIGGER ils_professional_assignment_mutation_event_chain_no_truncate
  BEFORE TRUNCATE ON public.ils_professional_assignment_mutation_event_chain
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.ils_professional_assignment_audit_append_only_guard();

DO $verify$
BEGIN
  IF has_table_privilege('anon','public.ils_professional_assignment_mutation_audit','INSERT')
     OR has_table_privilege('anon','public.ils_professional_assignment_mutation_audit','UPDATE')
     OR has_table_privilege('anon','public.ils_professional_assignment_mutation_audit','DELETE')
     OR has_table_privilege('anon','public.ils_professional_assignment_mutation_audit','TRUNCATE')
     OR has_table_privilege('authenticated','public.ils_professional_assignment_mutation_audit','INSERT')
     OR has_table_privilege('authenticated','public.ils_professional_assignment_mutation_audit','UPDATE')
     OR has_table_privilege('authenticated','public.ils_professional_assignment_mutation_audit','DELETE')
     OR has_table_privilege('authenticated','public.ils_professional_assignment_mutation_audit','TRUNCATE')
     OR has_table_privilege('service_role','public.ils_professional_assignment_mutation_audit','INSERT')
     OR has_table_privilege('service_role','public.ils_professional_assignment_mutation_audit','UPDATE')
     OR has_table_privilege('service_role','public.ils_professional_assignment_mutation_audit','DELETE')
     OR has_table_privilege('service_role','public.ils_professional_assignment_mutation_audit','TRUNCATE') THEN
    RAISE EXCEPTION 'ASSIGNMENT_MUTATION_AUDIT_PRIVILEGE_BOUNDARY_FAILED';
  END IF;

  IF has_table_privilege('anon','public.ils_professional_assignment_mutation_event_chain','INSERT')
     OR has_table_privilege('anon','public.ils_professional_assignment_mutation_event_chain','UPDATE')
     OR has_table_privilege('anon','public.ils_professional_assignment_mutation_event_chain','DELETE')
     OR has_table_privilege('anon','public.ils_professional_assignment_mutation_event_chain','TRUNCATE')
     OR has_table_privilege('authenticated','public.ils_professional_assignment_mutation_event_chain','INSERT')
     OR has_table_privilege('authenticated','public.ils_professional_assignment_mutation_event_chain','UPDATE')
     OR has_table_privilege('authenticated','public.ils_professional_assignment_mutation_event_chain','DELETE')
     OR has_table_privilege('authenticated','public.ils_professional_assignment_mutation_event_chain','TRUNCATE')
     OR has_table_privilege('service_role','public.ils_professional_assignment_mutation_event_chain','INSERT')
     OR has_table_privilege('service_role','public.ils_professional_assignment_mutation_event_chain','UPDATE')
     OR has_table_privilege('service_role','public.ils_professional_assignment_mutation_event_chain','DELETE')
     OR has_table_privilege('service_role','public.ils_professional_assignment_mutation_event_chain','TRUNCATE') THEN
    RAISE EXCEPTION 'ASSIGNMENT_MUTATION_EVENT_CHAIN_PRIVILEGE_BOUNDARY_FAILED';
  END IF;
END;
$verify$;
