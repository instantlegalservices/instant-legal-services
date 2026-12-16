-- TEST-only hardening: bind each synthetic auth handoff to the exact provider magic-link token.
-- Existing rows remain readable; confirmations reject legacy rows without a token digest.
ALTER TABLE public.ils_test_synthetic_auth_handoffs
  ADD COLUMN IF NOT EXISTS provider_token_hash text;

COMMENT ON COLUMN public.ils_test_synthetic_auth_handoffs.provider_token_hash IS
  'SHA-256 hex digest of the exact Supabase provider magic-link token hash issued for this handoff. TEST-only; never stores the raw token.';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.ils_test_synthetic_auth_handoffs'::regclass
      AND conname = 'ils_test_synthetic_auth_handoffs_provider_token_hash_check'
  ) THEN
    ALTER TABLE public.ils_test_synthetic_auth_handoffs
      ADD CONSTRAINT ils_test_synthetic_auth_handoffs_provider_token_hash_check
      CHECK (provider_token_hash IS NULL OR provider_token_hash ~ '^[0-9a-f]{64}$')
      NOT VALID;
  END IF;
END $$;

ALTER TABLE public.ils_test_synthetic_auth_handoffs
  VALIDATE CONSTRAINT ils_test_synthetic_auth_handoffs_provider_token_hash_check;
