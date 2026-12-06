-- Serialize bank-account updates and withdrawal submission for the same professional.
-- Without a shared transaction lock, a bank update could pass its "no pending withdrawal"
-- check while a withdrawal is concurrently being inserted against the previous bank account.
CREATE OR REPLACE FUNCTION public.ils_professional_save_bank_account(p_account_holder_name text, p_account_number text, p_ifsc_code text, p_bank_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_id uuid; v_last4 text; v_ifsc text:=upper(trim(coalesce(p_ifsc_code,''))); v_key text; v_cipher text;
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_uid::text,0));
 if length(trim(coalesce(p_account_holder_name,''))) not between 2 and 120 then raise exception 'INVALID_ACCOUNT_HOLDER'; end if;
 if length(trim(coalesce(p_account_number,''))) not between 6 and 34 or trim(p_account_number) !~ '^[0-9]+$' then raise exception 'INVALID_ACCOUNT_NUMBER'; end if;
 if v_ifsc !~ '^[A-Z]{4}0[A-Z0-9]{6}$' then raise exception 'INVALID_IFSC'; end if;
 if length(trim(coalesce(p_bank_name,''))) not between 2 and 120 then raise exception 'INVALID_BANK_NAME'; end if;
 if exists(select 1 from public.ils_professional_withdrawal_requests where user_id=v_uid and status in ('SUBMITTED','UNDER_REVIEW','APPROVED')) then raise exception 'BANK_ACCOUNT_LOCKED_BY_PENDING_WITHDRAWAL'; end if;
 select decrypted_secret into v_key from vault.decrypted_secrets where name='ils_professional_bank_encryption_key' limit 1;
 if v_key is null then raise exception 'BANK_ENCRYPTION_KEY_UNAVAILABLE'; end if;
 v_last4:=right(trim(p_account_number),4);
 v_cipher:='ENC:'||encode(extensions.pgp_sym_encrypt(trim(p_account_number),v_key),'base64');
 insert into public.ils_professional_bank_accounts(user_id,account_holder_name,account_number,account_last4,ifsc_code,bank_name,verification_status,verification_note,verified_by,verified_at,updated_at)
 values(v_uid,trim(p_account_holder_name),v_cipher,v_last4,v_ifsc,trim(p_bank_name),'PENDING',null,null,null,now())
 on conflict(user_id) do update set account_holder_name=excluded.account_holder_name,account_number=excluded.account_number,account_last4=excluded.account_last4,ifsc_code=excluded.ifsc_code,bank_name=excluded.bank_name,verification_status='PENDING',verification_note=null,verified_by=null,verified_at=null,updated_at=now()
 returning id into v_id;
 return jsonb_build_object('ok',true,'bank_account_id',v_id,'masked_account','••••'||v_last4,'ifsc',v_ifsc,'verification_status','PENDING');
end;
$function$;

CREATE OR REPLACE FUNCTION public.ils_professional_request_withdrawal(p_payout_ledger_id uuid, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_ledger public.ils_associate_payout_ledger%rowtype; v_bank public.ils_professional_bank_accounts%rowtype; v_id uuid;
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_uid::text,0));
 if p_payout_ledger_id is null then raise exception 'PAYOUT_LEDGER_REQUIRED'; end if;
 select * into v_bank from public.ils_professional_bank_accounts where user_id=v_uid for update;
 if not found or v_bank.verification_status<>'VERIFIED' then raise exception 'VERIFIED_BANK_ACCOUNT_REQUIRED'; end if;
 select * into v_ledger from public.ils_associate_payout_ledger where id=p_payout_ledger_id and user_id=v_uid for update;
 if not found or v_ledger.status<>'APPROVED' then raise exception 'PAYOUT_NOT_AVAILABLE'; end if;
 if exists(select 1 from public.ils_professional_withdrawal_requests where payout_ledger_id=v_ledger.id and status not in ('REJECTED','CANCELLED')) then raise exception 'WITHDRAWAL_ALREADY_REQUESTED'; end if;
 insert into public.ils_professional_withdrawal_requests(user_id,payout_ledger_id,bank_account_id,amount,professional_note)
 values(v_uid,v_ledger.id,v_bank.id,v_ledger.final_amount,left(coalesce(p_note,''),1000)) returning id into v_id;
 return jsonb_build_object('ok',true,'request_id',v_id,'amount',v_ledger.final_amount,'status','SUBMITTED');
end;
$function$;
