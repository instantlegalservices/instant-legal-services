-- TEST-only bank-account encryption key. Keep this secret out of source control.
do $$ begin if not exists(select 1 from vault.secrets where name='ils_professional_bank_encryption_key') then perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'ils_professional_bank_encryption_key','TEST-only encryption key for professional bank account numbers'); end if; end $$;
