# Document E2E synthetic actor and evidence binding

## Security semantics

Three concepts are intentionally separate:

1. **Authenticated invocation:** a real JWT is validated by the deployed TEST Edge Function.
2. **Synthetic actor and fixture:** only the dedicated TEST synthetic user and the fixed isolated document fixture are allowed. These are not customer data or real uploaded documents.
3. **Release evidence:** captured rows remain `UNVERIFIED`, the response remains `HOLD`, and synthetic fixture evidence never satisfies release verification.

The bridge retains `synthetic_allowed=false` and `fixture_only_allowed=false`. Two additional explicit controls, `synthetic_actor_allowed` and `synthetic_document_fixture_allowed`, permit only the authenticated TEST actor and fixed fixture.

## Atomic capture and binding

The Edge Function calls `ils_document_e2e_capture_and_bind` instead of inserting evidence directly. The SECURITY DEFINER RPC:

- Is executable only by `service_role`.
- Revalidates the consumed handoff, actor, bridge, genuine evidence contract, and active deployment digest.
- Serializes retries by correlation ID and enforces a unique Document E2E correlation.
- Inserts the `UNVERIFIED` evidence row and its binding in one transaction.
- Returns the existing identical evidence on a safe retry; a mismatched replay fails closed.

Historical quarantined evidence is not modified or promoted. No customer data, real document upload, persistence, external transmission, destructive operation, or Production access is permitted.

## Verification boundary

Static regression and Deno type-check validate the code contract. Applying the migration and deploying the function are TEST-only. No live handoff is issued and no E2E invocation is made by this change. The release evaluator is not run; independent verification remains a separate gate.
