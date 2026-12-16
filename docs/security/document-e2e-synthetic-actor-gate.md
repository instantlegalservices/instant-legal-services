# Document E2E synthetic actor gate

The TEST Document E2E invocation must be a genuine authenticated execution performed by the dedicated TEST synthetic user, not by an arbitrary logged-in customer.

Before evidence capture the function requires:
- Exact TEST Supabase project hostname.
- Authenticated user ID equal to the dedicated TEST synthetic actor.
- `user_metadata.ils_test_synthetic === true` and confirmed email.
- A consumed one-time synthetic-auth handoff for the same correlation ID, with consumption inside its issued/expiry interval.
- Active Document E2E deployment registry entry and restrictive genuine-authenticated evidence contract.
- Evidence remains `UNVERIFIED` and response remains `HOLD`; this patch does not certify or promote evidence.

This separates authenticated invocation (real JWT-backed deployed function execution), synthetic test actor/document fixture (non-customer test inputs), and release evidence (independently verified; synthetic fixture evidence alone never satisfies release).

No real customer data, document upload, persistence, external transmission, Production access or payment is allowed. This change does not relax active bridge flags or historical evidence quarantine.
