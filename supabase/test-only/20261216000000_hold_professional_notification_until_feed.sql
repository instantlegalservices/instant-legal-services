-- TEST ONLY. Do not apply to Production.
-- Keep professional recipient events out of the customer-only notification projection.
-- The deployed notification engine source is not fully represented in main; this
-- targeted replacement is based on the inspected TEST function definition.
-- It deliberately holds PROFESSIONAL events until a role-scoped feed exists.

CREATE OR REPLACE FUNCTION public.ils_notification_process_event_v1(p_event_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_event public.ils_notification_trigger_events%rowtype;
  v_rule public.ils_notification_trigger_rules%rowtype;
  v_template public.ils_notification_templates%rowtype;
  v_recipient uuid;
  v_recipient_type text;
  v_event_code text;
  v_source_event text;
  v_notification_id uuid;
  v_queue_id uuid;
  v_now timestamptz := now();
  v_priority_class text;
BEGIN
  IF auth.role() <> 'service_role' AND current_user NOT IN ('postgres','service_role') THEN
    RETURN jsonb_build_object('ok',false,'status','BLOCK','reason_code','SERVICE_ROLE_REQUIRED');
  END IF;

  SELECT * INTO v_event
  FROM public.ils_notification_trigger_events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok',false,'status','NOT_FOUND');
  END IF;

  IF v_event.processed THEN
    RETURN jsonb_build_object('ok',true,'status','ALREADY_PROCESSED','notification_id',v_event.notification_id);
  END IF;

  -- A held professional event remains held on retries until a future,
  -- separately reviewed role-specific feed migration explicitly releases it.
  IF v_event.event_payload->>'_notification_hold_reason' = 'PROFESSIONAL_FEED_NOT_CONFIGURED' THEN
    RETURN jsonb_build_object('ok',false,'status','HOLD','reason_code','PROFESSIONAL_FEED_NOT_CONFIGURED');
  END IF;

  SELECT * INTO v_rule
  FROM public.ils_notification_trigger_rules
  WHERE trigger_code = v_event.trigger_code AND enabled = true;

  IF NOT FOUND THEN
    UPDATE public.ils_notification_trigger_events
      SET event_payload = event_payload || jsonb_build_object('_notification_processing_status','RETRY_REQUIRED')
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok',false,'status','HOLD','reason_code','ACTIVE_TRIGGER_RULE_MISSING');
  END IF;

  v_recipient := nullif(v_event.event_payload->>'recipient_user_id','')::uuid;
  v_recipient_type := v_event.event_payload->>'recipient_type';
  v_event_code := v_rule.notification_event_code;
  v_source_event := v_rule.source_event;

  IF v_recipient IS NULL OR v_event.customer_ref IS DISTINCT FROM v_recipient::text
     OR v_recipient_type NOT IN ('CUSTOMER','PROFESSIONAL','ASSOCIATE')
     OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id=v_recipient) THEN
    UPDATE public.ils_notification_trigger_events
      SET event_payload = event_payload || jsonb_build_object('_notification_processing_status','RETRY_REQUIRED')
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok',false,'status','HOLD','reason_code','RECIPIENT_BINDING_INVALID');
  END IF;

  -- Do not label a professional notification as customer-delivered.
  -- Preserve the event for a future role-scoped professional feed.
  IF v_recipient_type = 'PROFESSIONAL' THEN
    UPDATE public.ils_notification_trigger_events
      SET event_payload = event_payload || jsonb_build_object(
        '_notification_processing_status','HOLD',
        '_notification_hold_reason','PROFESSIONAL_FEED_NOT_CONFIGURED'
      )
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok',false,'status','HOLD','reason_code','PROFESSIONAL_FEED_NOT_CONFIGURED');
  END IF;

  SELECT * INTO v_template
  FROM public.ils_notification_templates
  WHERE event_code=v_event_code AND channel=v_rule.channel AND active=true
  ORDER BY priority ASC, template_code ASC
  LIMIT 1;

  IF NOT FOUND THEN
    UPDATE public.ils_notification_trigger_events
      SET event_payload = event_payload || jsonb_build_object('_notification_processing_status','RETRY_REQUIRED')
      WHERE id = p_event_id;
    RETURN jsonb_build_object('ok',false,'status','HOLD','reason_code','ACTIVE_TEMPLATE_MISSING');
  END IF;

  v_priority_class := CASE
    WHEN v_rule.priority_score >= 90 THEN 'URGENT'
    WHEN v_rule.priority_score >= 70 THEN 'IMPORTANT'
    ELSE 'NORMAL'
  END;

  INSERT INTO public.ils_customer_notifications
    (template_code,event_code,channel,recipient_ref,title,message_text,delivery_status,sensitive_data_filtered,delivered_at)
  VALUES
    (v_template.template_code,v_event_code,v_rule.channel,v_recipient::text,
     v_template.title,v_template.message_template,'DELIVERED',true,v_now)
  RETURNING id INTO v_notification_id;

  -- This projection is consumed by the Customer Portal and must contain
  -- CUSTOMER recipients only. Associates use their dedicated feed below.
  IF v_recipient_type = 'CUSTOMER' THEN
    INSERT INTO public.ils_notification_customer_projection
      (user_id,source_event_code,notification_event_code,channel,status,safe_title,safe_message,dedupe_key,delivered_at)
    VALUES
      (v_recipient,v_source_event,v_event_code,v_rule.channel,'DELIVERED',
       v_template.title,v_template.message_template,'ils-notification-event:'||p_event_id::text,v_now)
    ON CONFLICT (user_id,dedupe_key) DO NOTHING;
  END IF;

  INSERT INTO public.ils_notification_rendered_messages
    (notification_id,language_code,original_template_code,rendered_title,rendered_message,personalization_version,meaning_preserved,sensitive_data_filtered)
  VALUES
    (v_notification_id,v_template.language_code,v_template.template_code,
     v_template.title,v_template.message_template,'v1',true,true);

  INSERT INTO public.ils_notification_dispatch_queue
    (notification_id,priority_class,priority_score,scheduled_for,dedupe_key,status,attempts,last_attempt_at)
  VALUES
    (v_notification_id,v_priority_class,v_rule.priority_score,v_now,
     'ils-notification-event:'||p_event_id::text,'DELIVERED',1,v_now)
  RETURNING id INTO v_queue_id;

  INSERT INTO public.ils_notification_delivery_attempts
    (notification_id,queue_id,attempt_no,channel,provider,provider_message_ref,result,attempted_at)
  VALUES
    (v_notification_id,v_queue_id,1,v_rule.channel,'ILS_IN_APP',v_notification_id::text,'SUCCESS',v_now);

  IF v_recipient_type='ASSOCIATE' THEN
    INSERT INTO public.ils_associate_notifications
      (user_id,notification_type,title,short_message,priority)
    VALUES
      (v_recipient,v_event_code,v_template.title,v_template.message_template,v_priority_class);
  END IF;

  UPDATE public.ils_notification_trigger_events
    SET processed=true,processed_at=v_now,notification_id=v_notification_id,
        event_payload=event_payload - '_notification_processing_status' - '_notification_hold_reason'
    WHERE id=p_event_id;

  RETURN jsonb_build_object('ok',true,'status','DELIVERED_IN_APP',
    'notification_id',v_notification_id,'queue_id',v_queue_id,
    'recipient_type',v_recipient_type,'channel',v_rule.channel);
EXCEPTION WHEN OTHERS THEN
  UPDATE public.ils_notification_trigger_events
    SET event_payload=event_payload || jsonb_build_object('_notification_processing_status','RETRY_REQUIRED')
    WHERE id=p_event_id;
  RETURN jsonb_build_object('ok',false,'status','HOLD','reason_code','NOTIFICATION_PROCESSING_ERROR');
END;
$function$;

REVOKE ALL ON FUNCTION public.ils_notification_process_event_v1(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ils_notification_process_event_v1(uuid) TO service_role;
