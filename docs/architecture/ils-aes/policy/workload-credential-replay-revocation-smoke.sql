-- Disposable PostgreSQL smoke assertions for credential replay/revocation.
-- Run only after workload-credential-replay-revocation-reference.sql in CI.
\set ON_ERROR_STOP on

do $$
declare
  v record;
  v_issuer text := 'ci-test-issuer';
  v_key text := 'ci-test-key';
  v_digest bytea := decode(repeat('a', 64), 'hex');
  v_other_digest bytea := decode(repeat('b', 64), 'hex');
  v_expiry timestamptz := clock_timestamp() + interval '4 minutes';
begin
  insert into ils_aes_identity.workload_keys
    (issuer_id, key_id, algorithm, purpose, status, key_generation,
     public_key_sha256, not_before, expires_at)
  values
    (v_issuer, v_key, 'Ed25519', 'ils-aes-workload-authentication', 'active', 7,
     decode(repeat('c', 64), 'hex'),
     clock_timestamp() - interval '1 hour',
     clock_timestamp() + interval '1 day');

  select * into v from ils_aes_identity.consume_workload_credential_jti(
    v_issuer, v_key, 7, 'ci-jti-once', v_digest, v_expiry);
  if v.consume_status <> 'CONSUMED' or v.consumed_at is null then
    raise exception 'EXPECTED_FIRST_CONSUME: %', row_to_json(v);
  end if;

  select * into v from ils_aes_identity.consume_workload_credential_jti(
    v_issuer, v_key, 7, 'ci-jti-once', v_digest, v_expiry);
  if v.consume_status <> 'DENY_REPLAY' then
    raise exception 'EXPECTED_REPLAY_DENIAL: %', row_to_json(v);
  end if;

  select * into v from ils_aes_identity.consume_workload_credential_jti(
    v_issuer, v_key, 7, 'ci-jti-once', v_other_digest, v_expiry);
  if v.consume_status <> 'DENY_JTI_COLLISION' then
    raise exception 'EXPECTED_JTI_COLLISION_DENIAL: %', row_to_json(v);
  end if;

  select * into v from ils_aes_identity.revoke_workload_key(v_issuer, v_key, 7);
  if v.revoke_status <> 'REVOKED' or v.new_generation <> 8 or v.revoked_at is null then
    raise exception 'EXPECTED_REVOCATION_AND_GENERATION_ADVANCE: %', row_to_json(v);
  end if;

  select * into v from ils_aes_identity.consume_workload_credential_jti(
    v_issuer, v_key, 7, 'ci-jti-after-revoke', v_digest, v_expiry);
  if v.consume_status <> 'DENY_KEY_STALE_OR_INACTIVE' then
    raise exception 'EXPECTED_STALE_KEY_DENIAL: %', row_to_json(v);
  end if;

  select * into v from ils_aes_identity.revoke_workload_key(v_issuer, v_key, 7);
  if v.revoke_status <> 'STALE_OR_ALREADY_REVOKED' or v.new_generation <> 8 then
    raise exception 'EXPECTED_STALE_REVOCATION_RETRY: %', row_to_json(v);
  end if;

  if (select count(*) from ils_aes_identity.workload_credential_jti
       where issuer_id = v_issuer and jti = 'ci-jti-once') <> 1 then
    raise exception 'JTI_LEDGER_DUPLICATE_ROW';
  end if;
  if (select count(*) from ils_aes_identity.workload_credential_jti
       where issuer_id = v_issuer and jti = 'ci-jti-after-revoke') <> 0 then
    raise exception 'REVOKED_CREDENTIAL_WAS_CONSUMED';
  end if;

  -- Privileged accidental reactivation must be rejected by the lifecycle guard.
  begin
    update ils_aes_identity.workload_keys
       set status = 'active', revoked_at = null
     where issuer_id = v_issuer and key_id = v_key;
    raise exception 'TERMINAL_KEY_REACTIVATION_WAS_NOT_BLOCKED';
  exception when check_violation then
    null;
  end;

  -- Consumed replay evidence is append-only in this reference.
  begin
    update ils_aes_identity.workload_credential_jti
       set credential_sha256 = v_other_digest
     where issuer_id = v_issuer and jti = 'ci-jti-once';
    raise exception 'JTI_UPDATE_WAS_NOT_BLOCKED';
  exception when check_violation then
    null;
  end;

  begin
    delete from ils_aes_identity.workload_credential_jti
     where issuer_id = v_issuer and jti = 'ci-jti-once';
    raise exception 'JTI_DELETE_WAS_NOT_BLOCKED';
  exception when check_violation then
    null;
  end;

  begin
    truncate table ils_aes_identity.workload_credential_jti;
    raise exception 'JTI_TRUNCATE_WAS_NOT_BLOCKED';
  exception when check_violation then
    null;
  end;
end;
$$;

select 'WORKLOAD_CREDENTIAL_REPLAY_REVOCATION_SMOKE_PASS' as result;
