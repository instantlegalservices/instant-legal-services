#!/usr/bin/env bash
set -euo pipefail

: "${PGHOST:=127.0.0.1}"
: "${PGPORT:=5432}"
: "${PGUSER:=postgres}"
: "${PGDATABASE:=postgres}"
: "${PGPASSWORD:=postgres}"

export PGPASSWORD

psql -v ON_ERROR_STOP=1 <<'SQL'
CREATE TABLE public.client_requirements (id bigint PRIMARY KEY);
CREATE TABLE public.customer_profiles (id bigint PRIMARY KEY, client_requirement_id bigint);
CREATE TABLE public.ils_admin_deletion_audit (
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  deleted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.advocate_assignments (
  id bigint PRIMARY KEY,
  lead_id bigint NOT NULL,
  status text NOT NULL CHECK (status IN ('Assigned','Active','Completed','Cancelled','Reassigned')),
  client_can_see_contact boolean NOT NULL DEFAULT false,
  ended_at timestamptz
);

INSERT INTO public.client_requirements(id) VALUES (104);
INSERT INTO public.ils_admin_deletion_audit(entity_type,entity_id,deleted_at) VALUES
  ('client','101','2026-11-25T10:00:00Z'),
  ('client','102','2026-12-05T10:00:00Z'),
  ('client','105','2026-12-06T10:00:00Z');
INSERT INTO public.advocate_assignments(id,lead_id,status,client_can_see_contact) VALUES
  (1,101,'Assigned',true),
  (2,102,'Active',true),
  (3,103,'Assigned',true), -- no deletion audit: must remain untouched
  (4,104,'Active',true),   -- live CRM matter: migration must not reconcile it
  (5,105,'Completed',false); -- historical status: must remain untouched

CREATE OR REPLACE FUNCTION public.ils_admin_delete_data(p_entity_type text, p_entity_id text, p_actor_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
AS $function$
DECLARE
  v_id bigint;
BEGIN
  v_id := p_entity_id::bigint;
  delete from public.customer_profiles where client_requirement_id=v_id;
  delete from public.client_requirements where id=v_id;
  return jsonb_build_object('ok',true);
END;
$function$;
SQL

psql -v ON_ERROR_STOP=1 -f supabase/migrations/20261215010000_close_advocate_assignments_on_client_delete.sql

psql -v ON_ERROR_STOP=1 <<'SQL'
DO $assert$
BEGIN
  IF (SELECT count(*) FROM public.advocate_assignments WHERE lead_id IN (101,102) AND status='Cancelled' AND client_can_see_contact=false AND ended_at IS NOT NULL) <> 2 THEN
    RAISE EXCEPTION 'Legacy audited orphan assignments were not safely cancelled';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.advocate_assignments WHERE lead_id=103 AND status='Assigned' AND client_can_see_contact=true) THEN
    RAISE EXCEPTION 'Orphan without deletion audit was unexpectedly modified';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.advocate_assignments WHERE lead_id=104 AND status='Active' AND client_can_see_contact=true) THEN
    RAISE EXCEPTION 'Assignment for a live client matter was unexpectedly modified';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.advocate_assignments WHERE lead_id=105 AND status='Completed') THEN
    RAISE EXCEPTION 'Completed assignment history was unexpectedly modified';
  END IF;
END
$assert$;

SELECT public.ils_admin_delete_data('client','104',NULL);

DO $assert$
BEGIN
  IF EXISTS (SELECT 1 FROM public.client_requirements WHERE id=104) THEN
    RAISE EXCEPTION 'Client matter was not deleted by the fixture RPC';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.advocate_assignments WHERE lead_id=104 AND status='Cancelled' AND client_can_see_contact=false AND ended_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Active assignment was not closed before client matter deletion';
  END IF;
  IF (SELECT count(*) FROM public.advocate_assignments) <> 5 THEN
    RAISE EXCEPTION 'Assignment history row count changed unexpectedly';
  END IF;
END
$assert$;

SELECT 'CLIENT_DELETE_ASSIGNMENT_POSTGRES_INTEGRATION=PASS';
SQL
