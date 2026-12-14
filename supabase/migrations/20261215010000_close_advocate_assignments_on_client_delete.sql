-- Preserve assignment history while closing active advocate work when a client matter is deleted.
-- Also reconcile only legacy orphan assignments whose matching admin deletion audit exists.
DO $migration$
DECLARE
  v_signature regprocedure := to_regprocedure('public.ils_admin_delete_data(text,text,uuid)');
  v_definition text;
  v_old text := E'  delete from public.customer_profiles where client_requirement_id=v_id;\n  delete from public.client_requirements where id=v_id;';
  v_new text := E'  -- End active advocate work before removing the CRM matter. Keep assignment rows as history.\n  update public.advocate_assignments\n     set status = ''Cancelled'',\n         client_can_see_contact = false,\n         ended_at = coalesce(ended_at, now())\n   where lead_id = v_id\n     and status in (''Assigned'', ''Active'');\n\n  delete from public.customer_profiles where client_requirement_id=v_id;\n  delete from public.client_requirements where id=v_id;';
  v_count integer;
BEGIN
  IF to_regclass('public.advocate_assignments') IS NULL
     OR to_regclass('public.client_requirements') IS NULL
     OR to_regclass('public.ils_admin_deletion_audit') IS NULL
     OR v_signature IS NULL THEN
    RAISE EXCEPTION 'Client deletion assignment lifecycle fix blocked: required Production objects are missing';
  END IF;

  v_definition := pg_get_functiondef(v_signature);
  v_count := (length(v_definition) - length(replace(v_definition, v_old, ''))) / length(v_old);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one reviewed client deletion block; found %', v_count;
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  IF position('status = ''Cancelled''' in v_definition) = 0
     OR position('client_can_see_contact = false' in v_definition) = 0
     OR position('delete from public.client_requirements where id=v_id;' in v_definition) = 0
     OR position('status = ''Cancelled''' in v_definition) > position('delete from public.client_requirements where id=v_id;' in v_definition) THEN
    RAISE EXCEPTION 'Client deletion assignment lifecycle postcondition failed';
  END IF;

  EXECUTE v_definition;
END
$migration$;

-- Reconcile only orphan assignments with a matching immutable admin deletion audit.
-- No assignment rows are deleted; their original identity and timestamps are retained.
WITH verified_client_deletions AS (
  SELECT entity_id::bigint AS lead_id, max(deleted_at) AS deleted_at
  FROM public.ils_admin_deletion_audit
  WHERE entity_type = 'client'
    AND entity_id ~ '^[0-9]+$'
  GROUP BY entity_id
)
UPDATE public.advocate_assignments AS aa
   SET status = 'Cancelled',
       client_can_see_contact = false,
       ended_at = coalesce(aa.ended_at, d.deleted_at)
  FROM verified_client_deletions AS d
 WHERE aa.lead_id = d.lead_id
   AND aa.status IN ('Assigned', 'Active')
   AND NOT EXISTS (
     SELECT 1 FROM public.client_requirements AS cr WHERE cr.id = aa.lead_id
   );

DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.advocate_assignments AS aa
    JOIN public.ils_admin_deletion_audit AS d
      ON d.entity_type = 'client'
     AND d.entity_id = aa.lead_id::text
    WHERE aa.status IN ('Assigned', 'Active')
      AND NOT EXISTS (
        SELECT 1 FROM public.client_requirements AS cr WHERE cr.id = aa.lead_id
      )
  ) THEN
    RAISE EXCEPTION 'Verified deleted client matters still have active orphan advocate assignments';
  END IF;
END
$verify$;
