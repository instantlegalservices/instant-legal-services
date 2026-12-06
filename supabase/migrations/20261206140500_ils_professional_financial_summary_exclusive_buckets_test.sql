-- Keep financial summary buckets mutually exclusive: APPROVED payouts are available to withdraw, not pending.
CREATE OR REPLACE FUNCTION public.ils_professional_financial_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_bank jsonb; v_available numeric(12,2); v_pending numeric(12,2); v_paid numeric(12,2); v_hold numeric(12,2); v_ledgers jsonb; v_requests jsonb;
begin
 if v_uid is null or not public.ils_professional_portal_identity_ok() then raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode='42501'; end if;
 select case when b.id is null then null else jsonb_build_object('id',b.id,'account_holder_name',b.account_holder_name,'masked_account','••••'||b.account_last4,'ifsc_code',b.ifsc_code,'bank_name',b.bank_name,'verification_status',b.verification_status,'verification_note',b.verification_note) end
 into v_bank from public.ils_professional_bank_accounts b where b.user_id=v_uid;
 select coalesce(sum(l.final_amount),0) into v_available
 from public.ils_associate_payout_ledger l
 where l.user_id=v_uid and l.status='APPROVED'
 and not exists(select 1 from public.ils_professional_withdrawal_requests w where w.payout_ledger_id=l.id and w.status not in ('REJECTED','CANCELLED'));
 -- APPROVED is shown only in available_to_withdraw; avoid double-counting it as pending.
 select coalesce(sum(final_amount),0) into v_pending from public.ils_associate_payout_ledger where user_id=v_uid and status in ('PENDING','PROCESSING');
 select coalesce(sum(final_amount),0) into v_paid from public.ils_associate_payout_ledger where user_id=v_uid and status='PAID';
 select coalesce(sum(final_amount),0) into v_hold from public.ils_associate_payout_ledger where user_id=v_uid and status='ON_HOLD';
 select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'amount',l.final_amount,'status',l.status,'created_at',l.created_at) order by l.created_at desc),'[]'::jsonb)
 into v_ledgers from public.ils_associate_payout_ledger l
 where l.user_id=v_uid and l.status='APPROVED'
 and not exists(select 1 from public.ils_professional_withdrawal_requests w where w.payout_ledger_id=l.id and w.status not in ('REJECTED','CANCELLED'));
 select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'amount',w.amount,'status',w.status,'created_at',w.created_at,'admin_note',w.admin_note) order by w.created_at desc),'[]'::jsonb)
 into v_requests from public.ils_professional_withdrawal_requests w where w.user_id=v_uid;
 return jsonb_build_object('bank_account',v_bank,'available_to_withdraw',v_available,'pending',v_pending,'paid',v_paid,'on_hold',v_hold,'eligible_payouts',v_ledgers,'withdrawal_requests',v_requests);
end;
$function$;
