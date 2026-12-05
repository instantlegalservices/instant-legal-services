# GST professional free-quota eligibility — SQL integration gate

## Intended rule

The 50-use allowance is available only to an authenticated ILS professional whose registration is linked by `auth_user_id`, whose registration status and verification status are both `approved`, and whose required onboarding undertaking is accepted.

Supported registration types:
- `professional_join_requests`: CA, CS, HR, GST practitioner, associate assistant
- `advocate_registrations`: advocate

Email matching and JWT `app_metadata.profession` are not authorization evidence. Pending, submitted, rejected, cancelled, unverified, unlinked, or undertaking-incomplete records do not qualify.

## Change in this PR

The additive migration replaces only `ils_professional_member_context()` and preserves its return shape. It does not change the quota counter, tool execution lifecycle, browser code, prices, service orders, payment proof storage, UPI flow, admin verification, or paid unlock.

## Verification boundary

CI runs static contract assertions against the migration. This is not a live database integration test. Before deployment, run authenticated TEST-only integration cases for each supported profession and negative cases (pending, rejected, verification pending, no linked auth user, undertaking false, email-only match, metadata-only claim). Verify both RPC output and downstream quota RPC behavior.

Do not apply to Production until the TEST E2E matrix and full UPI payment-to-unlock E2E pass. This PR does not authorize deployment or merge.
