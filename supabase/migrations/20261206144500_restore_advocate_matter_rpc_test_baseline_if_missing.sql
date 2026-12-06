-- Restore only the three canonical advocate matter RPCs when absent.
-- This is a compatibility bridge for incomplete TEST baselines. Production already
-- contains these signatures, so this migration leaves their live definitions intact.
-- The following hardening migration then replaces only the reviewed identity block.
DO $baseline$
BEGIN
  IF to_regprocedure('public.get_advocate_client_portal(bigint)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.get_advocate_client_portal(p_client_id bigint)
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO 'public'
      AS $function$
      declare
          v_email text := lower(trim(auth.jwt()->>'email'));
          a record;
          c record;
      begin
          select *
          into a
          from public.advocate_registrations
          where coalesce(verification_status,status,'Pending') = 'Approved'
            and (
                auth_user_id = auth.uid()
                or lower(trim(email)) = v_email
            )
          limit 1;

          if not found then
              raise exception 'Not authorized';
          end if;

          select cr.*
          into c
          from public.client_requirements cr
          join public.advocate_assignments aa
            on aa.lead_id = cr.id
          where cr.id = p_client_id
            and aa.advocate_id = a.id
            and aa.status in ('Assigned','Active')
          limit 1;

          if not found then
              raise exception 'This matter is not assigned to you';
          end if;

          return jsonb_build_object(
              'ok', true,
              'client',
              jsonb_build_object(
                  'id', c.id,
                  'name', c.client_name,
                  'mobile',
                      case
                          when coalesce(c.release_advocate_contact,false)
                          then c.mobile
                          else null
                      end,
                  'matter', c.legal_matter,
                  'status', c.status
              ),
              'messages',
              coalesce(
                  (
                      select jsonb_agg(
                          jsonb_build_object(
                              'id', m.id,
                              'sender_role', m.sender_role,
                              'sender_name', coalesce(m.sender_name,initcap(m.sender_role)),
                              'message', m.message,
                              'created_at', m.created_at
                          )
                          order by m.created_at asc
                      )
                      from public.client_chat_messages m
                      where m.lead_id = c.id
                  ),
                  '[]'::jsonb
              ),
              'progress',
              coalesce(
                  (
                      select jsonb_agg(
                          jsonb_build_object(
                              'id', p.id,
                              'status', p.status,
                              'title', p.title,
                              'note', p.work_note,
                              'previous_fixed_date', p.previous_fixed_date,
                              'next_fixed_date', p.next_fixed_date,
                              'work_done_date', p.work_done_on,
                              'visible_to_client', p.client_visible,
                              'created_by_role', p.updated_by_role,
                              'created_by_name', p.updated_by_name,
                              'created_at', p.created_at
                          )
                          order by p.created_at desc
                      )
                      from public.client_work_progress p
                      where p.lead_id = c.id
                  ),
                  '[]'::jsonb
              ),
              'documents',
              coalesce(
                  (
                      select jsonb_agg(
                          jsonb_build_object(
                              'id', d.id,
                              'file_name', d.file_name,
                              'mime_type', d.mime_type,
                              'size_bytes', d.file_size,
                              'note', null,
                              'uploaded_by_role', d.uploaded_by_role,
                              'uploaded_by_name', d.uploaded_by_name,
                              'visible_to_client', d.client_visible,
                              'created_at', d.created_at
                          )
                          order by d.created_at desc
                      )
                      from public.client_matter_documents d
                      where d.lead_id = c.id
                  ),
                  '[]'::jsonb
              )
          );
      end;
      $function$
    $ddl$;
  END IF;

  IF to_regprocedure('public.advocate_send_client_message(bigint,text)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.advocate_send_client_message(p_client_id bigint, p_message text)
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO 'public'
      AS $function$
      declare
          v_email text := lower(trim(auth.jwt()->>'email'));
          a record;
      begin
          select *
          into a
          from public.advocate_registrations
          where coalesce(verification_status,status,'Pending') = 'Approved'
            and (
                auth_user_id = auth.uid()
                or lower(trim(email)) = v_email
            )
          limit 1;

          if not found then
              raise exception 'Not authorized';
          end if;

          if not exists (
              select 1
              from public.advocate_assignments
              where lead_id = p_client_id
                and advocate_id = a.id
                and status in ('Assigned','Active')
          ) then
              raise exception 'This matter is not assigned to you';
          end if;

          if length(trim(coalesce(p_message,''))) < 1
             or length(trim(p_message)) > 5000 then
              raise exception 'Message must be between 1 and 5000 characters.';
          end if;

          insert into public.client_chat_messages (
              lead_id,
              sender_role,
              sender_name,
              message,
              read_by_client,
              read_by_advocate,
              read_by_admin
          )
          values (
              p_client_id,
              'advocate',
              a.advocate_name,
              trim(p_message),
              false,
              true,
              false
          );

          return jsonb_build_object('ok', true);
      end;
      $function$
    $ddl$;
  END IF;

  IF to_regprocedure('public.advocate_add_work_progress(bigint,text,text,text,boolean,date,date,date)') IS NULL THEN
    EXECUTE $ddl$
      CREATE FUNCTION public.advocate_add_work_progress(
          p_client_id bigint,
          p_status text,
          p_title text,
          p_note text,
          p_visible_to_client boolean,
          p_previous_fixed_date date DEFAULT NULL::date,
          p_next_fixed_date date DEFAULT NULL::date,
          p_work_done_date date DEFAULT NULL::date
      )
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path TO 'public'
      AS $function$
      declare
          v_email text := lower(trim(auth.jwt()->>'email'));
          a record;
      begin
          select *
          into a
          from public.advocate_registrations
          where coalesce(verification_status,status,'Pending') = 'Approved'
            and (
                auth_user_id = auth.uid()
                or lower(trim(email)) = v_email
            )
          limit 1;

          if not found then
              raise exception 'Not authorized';
          end if;

          if not exists (
              select 1
              from public.advocate_assignments
              where lead_id = p_client_id
                and advocate_id = a.id
                and status in ('Assigned','Active')
          ) then
              raise exception 'This matter is not assigned to you';
          end if;

          insert into public.client_work_progress (
              lead_id,
              status,
              title,
              work_note,
              previous_fixed_date,
              next_fixed_date,
              work_done_on,
              updated_by_role,
              updated_by_name,
              client_visible
          )
          values (
              p_client_id,
              trim(p_status),
              trim(p_title),
              nullif(trim(coalesce(p_note,'')), ''),
              p_previous_fixed_date,
              p_next_fixed_date,
              p_work_done_date,
              'advocate',
              a.advocate_name,
              coalesce(p_visible_to_client,true)
          );

          return jsonb_build_object('ok', true);
      end;
      $function$
    $ddl$;
  END IF;
END
$baseline$;

REVOKE ALL ON FUNCTION public.get_advocate_client_portal(bigint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.advocate_send_client_message(bigint,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.advocate_add_work_progress(bigint,text,text,text,boolean,date,date,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_advocate_client_portal(bigint) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.advocate_send_client_message(bigint,text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.advocate_add_work_progress(bigint,text,text,text,boolean,date,date,date) TO authenticated, service_role;
