-- Encrypted PGP payloads are longer than raw bank account numbers.
alter table public.ils_professional_bank_accounts drop constraint if exists ils_prof_bank_account_len;
alter table public.ils_professional_bank_accounts drop constraint if exists ils_prof_bank_ciphertext_len;
alter table public.ils_professional_bank_accounts add constraint ils_prof_bank_ciphertext_len check (char_length(account_number) between 8 and 1024);
