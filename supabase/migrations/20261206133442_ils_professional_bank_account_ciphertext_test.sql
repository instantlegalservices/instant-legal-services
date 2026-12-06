-- Require encrypted bank-account storage and reapply the encrypted RPC after the Vault key is provisioned.
alter table public.ils_professional_bank_accounts add constraint ils_prof_bank_account_ciphertext check (account_number like 'ENC:%');
alter table public.ils_professional_bank_accounts drop constraint if exists ils_prof_bank_account_len;
alter table public.ils_professional_bank_accounts add constraint ils_prof_bank_ciphertext_len check (char_length(account_number) between 8 and 1024);
CREATE OR REPLACE FUNCTION public.ils_professional_save_bank_account(p_account_holder_name text, p_account_number text, p_ifsc_code text, p_bank_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_id uuid; v_last4 text; v_ifsc text:=upper(trim(coalesce(p_ifsc_code,''))); v_key text; v_cipher text;
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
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
$function$


revoke all on function public.ils_professional_portal_identity_ok() from public,anon,authenticated;
