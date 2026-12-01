# GST professional tool usage reservation and settlement

## Contract
- Reserve before running a professional free-quota tool.
- Each reservation is bound to authenticated user, tool slug, UUID idempotency key and SHA-256 request fingerprint.
- Identical retries return the existing reservation with `can_execute=false`; the caller must not execute the same work again. A key reused for a different tool or fingerprint is rejected.
- Active reservations count against the 50-use allowance to prevent concurrent overbooking.
- A successful settlement increments `free_used` once and writes one usage event.
- Failed or expired reservations consume no use.
- Reservation lifetime is 20 minutes. Expired reservations are terminal; retry with a new idempotency key.
- RPCs are security-definer functions with a fixed search path and authenticated-only execute grants. Reservation rows are not directly accessible to client roles.

## Concurrency and idempotency
Both RPCs serialize on the user's usage row before touching reservation rows. The unique per-user idempotency constraint and unique event reservation index provide database-level duplicate protection. A successful settlement retry returns the already-settled result and does not increment quota again. A reservation replay never authorizes a second execution; only a newly created reservation returns `can_execute=true`.

## Integration boundary
This PR adds SQL contract only. It does not change `assets/ils-tools.js`, so the existing open-tool consumption behavior remains until a later UI/RPC integration PR. Do not deploy this migration until strict eligibility migration PR #261 and this migration have been applied and tested in an isolated TEST project.

## Required TEST E2E
1. Concurrent reservations near quota limit never exceed free_limit.
2. Same idempotency key and same fingerprint replays same reservation with `can_execute=false`; caller does not rerun tool.
3. Same key with different fingerprint/tool slug is rejected.
4. Success consumes exactly one use, including duplicate settlement retries.
5. Failure and expiry consume zero uses.
6. Cross-user reservation ID cannot be settled.
7. Rejected/unverified/unlinked professional cannot reserve.
8. Public/non-member path remains routed to existing paid checkout and does not consume professional quota.
9. Verify UPI-only order → UPI proof upload → admin verification → paid status → report unlock. Do not introduce any new payment gateway.
