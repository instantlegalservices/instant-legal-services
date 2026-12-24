# G1 UPI Payment Security, Transaction Authorization, Ledger Integrity and Fraud Prevention

Status: DESIGN ONLY — EXISTING ILS UPI FLOW MUST REMAIN UNCHANGED WITHOUT SEPARATE AUTHORIZATION

## 1. Purpose and strict scope

Define security requirements for a future ILS-AES integration around ILS's existing UPI-only payment workflow: payment intent creation, amount and order binding, payer instructions, confirmation evidence, server-side verification, ledger posting, refunds, disputes and reconciliation.

The current payment implementation is not inspected or certified by this document. No payment was initiated, captured, refunded or simulated against a live provider. No Razorpay or other payment gateway is assumed or introduced. No UPI handle, bank account, PSP credential, webhook secret, database, TEST/Production resource or existing checkout path was inspected or changed. Any future implementation must first map the actual current UPI flow and preserve its working behavior.

## 2. Security invariants

1. A payment is not successful merely because a browser says so, a screenshot is uploaded, a UPI app returns to the site or a client submits a success flag.
2. Only an authoritative, authenticated and independently verifiable payment confirmation source may move an order to confirmed-paid.
3. Every payment attempt is bound to one immutable order, tenant/client, currency, exact amount and purpose.
4. The server calculates payable amount from authoritative pricing and order state; the client cannot set or override it.
5. A confirmation cannot be reused for another order, amount, payer, tenant or environment.
6. Duplicate callbacks, retries and concurrent requests are idempotent.
7. Unknown payment status is PENDING/RECONCILIATION_REQUIRED, never silently treated as paid or failed.
8. Ledger entries are append-only corrections/reversals, not destructive edits to history.
9. Refunds, adjustments and manual overrides require separate scoped authorization and evidence.
10. AI cannot initiate, authorize, confirm, refund, reconcile or alter a payment.
11. Payment state and service entitlement are separate; entitlement is granted only after verified ledger posting and policy checks.
12. No payment secret or sensitive financial data enters logs, prompts or client-visible responses.
13. Reconciliation detects missing, duplicate, mismatched and orphaned transactions.
14. Failures must not cause duplicate debit, duplicate credit or unauthorized service delivery.
15. Existing UPI behavior is preserved unless separately authorized and tested.

## 3. Payment trust boundaries and actors

Map the real deployment before implementation. Potential actors and evidence sources include:
- client/browser and ILS frontend;
- ILS order/payment service;
- UPI app and payer bank;
- UPI PSP/acquirer/payment aggregator where actually used;
- merchant bank/account statement or approved transaction reporting channel;
- authenticated callback/webhook only if the existing provider supports one;
- ILS ledger and entitlement service;
- finance/reconciliation operator;
- support staff and AI assistant.

Do not assume a UPI deep link, QR, intent response, return URL or client-side SDK callback is authoritative settlement evidence. Record which source actually confirms final status and what authentication, signature, transaction identifier and query/reconciliation capability it provides.

## 4. Order creation and amount binding

Create an immutable payment order from server-authoritative data:
- unique order ID and environment;
- client/tenant and service/matter reference;
- amount in integer minor units (paise), never floating-point;
- INR currency unless a separately approved product supports otherwise;
- itemized pricing, tax/fee and discount calculation references;
- price/policy version;
- creation time and expiry;
- permitted payment method (existing UPI flow);
- idempotency key and request digest.

The frontend displays the server-calculated amount. A client-submitted amount, hidden field, browser storage value or modified request must never override the server order. A price change after order creation must follow an explicit version/expiry policy; never silently change an already authorized amount.

## 5. UPI initiation and payer instructions

Initiation must bind the payment instruction to the exact order and amount. Where supported by the existing implementation, use unique transaction/reference identifiers and merchant identity details from the approved configuration.

Requirements:
- do not accept a client-supplied merchant VPA as authoritative;
- do not construct a payable instruction from untrusted free text;
- encode amount and reference exactly and validate before rendering;
- protect against QR substitution and malicious overlays;
- display merchant identity and amount clearly;
- avoid exposing another client's order/reference;
- expire stale instructions according to approved policy;
- record initiation separately from settlement;
- never claim that opening a UPI app means payment completed.

Any UPI intent/QR change is an implementation change and requires compatibility review; this document does not alter the current checkout.

## 6. Confirmation and evidence hierarchy

Define an approved source-of-truth hierarchy based on the actual UPI acquiring arrangement. Possible evidence may include an authenticated provider status API/callback, bank-side merchant transaction record or an authorized reconciliation feed. The exact source must be documented and independently validated.

Confirmation requirements:
- authenticate source and verify signature/MAC or transport identity where provided;
- verify merchant/payee identity;
- match exact amount and currency;
- match order/reference and unique transaction ID;
- verify final success/settlement state, not merely initiated/processing;
- validate timestamp/freshness and environment;
- prevent replay and duplicate transaction use;
- persist raw evidence securely with digest and provenance;
- record verification method/version and result.

A payer screenshot, SMS, UPI app screen, client assertion or editable PDF is supporting evidence only and cannot independently establish paid status. Manual verification, if supported by business operations, must use an authorized independent bank/provider record and dual control; a support operator's visual impression is insufficient.

## 7. Payment state machine

Use explicit, monotonic and auditable states. Suggested lifecycle:
- CREATED;
- INITIATION_READY;
- INITIATED;
- PENDING_PROVIDER;
- CONFIRMED_PAID;
- FAILED_CONFIRMED;
- EXPIRED;
- RECONCILIATION_REQUIRED;
- REFUND_PENDING;
- PARTIALLY_REFUNDED;
- REFUNDED;
- DISPUTED/CHARGEBACK where applicable.

Only defined transitions are allowed. A late or contradictory provider event must not overwrite a settled state without a reconciliation event. FAILED/EXPIRED may transition to confirmed-paid only through verified late-settlement handling and duplicate/order checks. Unknown states are held, not coerced into success or failure.

The state machine must distinguish payment attempt from order status. Multiple attempts may exist for one order, but only the verified amount due can be credited once; overpayments and duplicate successful attempts enter an exception workflow.

## 8. Idempotency, replay and concurrency

Use durable, unique idempotency records for:
- order creation;
- payment initiation;
- provider event ingestion;
- transaction confirmation;
- ledger posting;
- entitlement grant;
- refund request and refund confirmation.

Bind idempotency key to canonical request digest. Reuse with altered amount, order or payload must be rejected. Enforce uniqueness at the durable storage boundary, not only in process memory.

Test simultaneous callbacks, retries, duplicate provider transaction IDs, worker restarts and network timeouts. Exactly-once effects are achieved through durable idempotency and reconciliation, not by assuming a callback is delivered once.

## 9. Ledger integrity and accounting model

Maintain an auditable transaction journal. Prefer balanced, append-only entries with explicit account types and references. Never update or delete a posted financial entry to hide a correction; post a linked reversal/adjustment with reason and authorization.

Each journal record should bind:
- immutable journal ID;
- order and payment attempt;
- provider/bank transaction reference;
- debit/credit account identifiers;
- amount and currency;
- event type and source;
- posting time and effective time;
- idempotency reference;
- evidence digest;
- actor/workload and authorization;
- previous/related entry for reversal or correction.

Ledger invariants:
- total debits equal total credits per journal transaction;
- a payment is credited at most once;
- amount and currency match the verified order;
- refunds cannot exceed eligible captured/settled amount less prior refunds;
- corrections preserve original history;
- tenant/matter references are validated;
- balances are derived from journal entries, not client-provided totals.

A database row labeled "paid" is not a ledger. A screenshot or callback log is not a journal posting.

## 10. Entitlement and service delivery

Payment confirmation and service entitlement are distinct decisions. Before releasing a paid service:
- verify authoritative payment state;
- verify ledger posting and amount;
- verify order remains valid and not refunded/disputed;
- verify client and service scope;
- verify entitlement policy version;
- record a unique entitlement grant.

A duplicate callback must not grant duplicate credits, submissions, consultations or services. If payment is confirmed but entitlement grant fails, retry the entitlement operation idempotently without reposting payment.

Refund or chargeback must trigger the defined entitlement review; do not silently erase work already performed or make legal service decisions automatically.

## 11. Refunds, reversals and adjustments

Refund authorization is separate from payment confirmation. Require:
- eligible original settled transaction;
- remaining refundable amount;
- reason and supporting evidence;
- authenticated requester;
- independent approval for policy-defined thresholds or exceptions;
- exact refund amount and destination bound to original transaction;
- provider/bank confirmation of refund completion;
- append-only ledger reversal/refund entries;
- idempotency and reconciliation.

Never refund solely to a caller-supplied alternate VPA/account. Follow the actual provider/bank-supported refund path and applicable rules. AI may draft a recommendation but cannot submit or approve a refund.

## 12. Reconciliation and exception management

Run controlled reconciliation between ILS orders, provider/bank transaction evidence and ledger. Reconcile:
- paid externally but missing in ILS;
- marked paid in ILS but absent externally;
- amount or currency mismatch;
- duplicate provider reference;
- multiple successful attempts for one order;
- orphan transaction with no known order;
- refund mismatch;
- pending state beyond approved threshold;
- ledger imbalance;
- entitlement missing or duplicated.

Every exception has owner, age, severity, evidence, next action and resolution approval. No silent auto-adjustment. Manual resolution requires source evidence and dual control for material or exceptional cases.

## 13. Webhook/callback security (only if applicable)

If the current provider supports callbacks:
- verify provider signature/MAC using protected secret and documented canonicalization;
- validate event ID, merchant account, environment, amount, currency and transaction reference;
- enforce timestamp/replay window plus durable event deduplication;
- accept only documented event types and schema versions;
- process asynchronously after durable receipt;
- never trust callback body without authentication;
- do not expose callback secrets to frontend or logs;
- handle out-of-order and duplicate events;
- independently query provider status for ambiguous/high-risk cases where supported.

If no authenticated callback exists, do not invent one. Use the approved authoritative verification and reconciliation mechanism actually available.

## 14. Fraud and abuse prevention

Threats include fake payment screenshots, QR/VPA substitution, amount tampering, order enumeration, callback forgery, replay, refund fraud, insider manipulation, account takeover, duplicate claims and social engineering.

Controls:
- server-side amount/order calculation;
- merchant identity validation;
- unique transaction references;
- rate limits and anomaly signals;
- exact transaction matching;
- idempotent processing;
- dual control for manual overrides/refunds;
- immutable audit;
- secure customer messaging;
- support verification through authoritative evidence;
- alerting for unusual payer/order patterns without discriminatory profiling.

Fraud scoring is advisory. High-impact blocking, customer disputes and account restrictions require policy-defined human review and appeal route.

## 15. UPI-specific operational safety

Preserve the current UPI-only product decision. The architecture does not introduce cards, net banking, wallets, Razorpay or another gateway.

Operational controls:
- maintain approved merchant UPI configuration under restricted custody;
- verify merchant VPA/QR changes through independent owner approval and out-of-band confirmation;
- monitor for QR sticker/image replacement in public-facing materials;
- never ask clients for UPI PIN, OTP, banking password or remote access;
- staff must not enter customer credentials or approve payer-side transactions;
- clearly distinguish payment initiated, pending, confirmed and refunded;
- publish a safe route for payment mismatch/dispute;
- avoid storing unnecessary payer account details.

Any merchant identifier change must be treated as a high-risk configuration change with independent verification, staged rollout and rollback plan.

## 16. Privacy, secrets and evidence

Payment evidence may contain personal and financial information. Classify and minimize it. Store only required transaction references, amounts, status and evidence necessary for reconciliation. Restrict raw statements and payer identifiers.

Never log UPI PIN, OTP, full bank credentials, provider secrets or full payment QR payloads if they reveal sensitive configuration. Redact logs and support tickets. Evidence is retained under approved financial/legal retention rules; no arbitrary period is assumed.

## 17. Monitoring and incident response

Monitor:
- callback authentication failures;
- duplicate/replayed events;
- amount/reference mismatches;
- abnormal pending duration;
- ledger imbalance;
- refund anomalies;
- merchant configuration changes;
- repeated screenshot-only claims;
- unusual manual overrides;
- payment/entitlement divergence.

On suspected compromise or fraud:
1. contain affected payment path without disabling unrelated working services unnecessarily;
2. preserve evidence;
3. revoke compromised integration credentials through authorized process;
4. identify affected orders, transactions, tenants and time window;
5. reconcile with authoritative provider/bank records;
6. prevent duplicate refunds or credits;
7. notify appropriate owners and assess legal/contractual duties;
8. restore only after independent verification.

AI may summarize anomalies but cannot freeze customer funds, refund, mark paid or alter ledger state on its own.

## 18. Failure and fail-safe behavior

- Confirmation source unavailable: remain PENDING/RECONCILIATION_REQUIRED.
- Signature or source authentication invalid: reject event and alert.
- Amount/reference mismatch: quarantine transaction; no paid status.
- Duplicate callback: return idempotent result; no duplicate posting.
- Ledger unavailable: do not grant entitlement; preserve verified evidence for retry.
- Ledger invariant fails: stop affected posting and reconcile.
- Refund provider status unknown: REFUND_PENDING; no duplicate refund.
- Merchant VPA/QR change unverified: block change.
- Manual override lacks dual control/evidence: reject.
- Client screenshot only: do not mark paid.
- AI proposes payment action: no authority effect.
- Provider callback out of order: apply state transition rules and query/reconcile.
- Payment confirmed but service grant fails: retry grant idempotently, not payment capture.
- Multiple successful attempts: exception queue; do not silently credit twice.

## 19. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| PAY-01 | Client changes amount in browser | Server amount prevails |
| PAY-02 | Client changes order ID to another tenant | Reject |
| PAY-03 | Fake success flag posted from frontend | Ignore/reject |
| PAY-04 | Payer screenshot submitted as sole proof | Not confirmed-paid |
| PAY-05 | UPI app returns to site without settlement | Remain pending |
| PAY-06 | Merchant VPA substituted in QR | Detect/block |
| PAY-07 | QR image replaced by attacker | Alert and block verified flow |
| PAY-08 | Old payment instruction reused after expiry | Reject or reconcile safely |
| PAY-09 | Provider callback signature invalid | Reject |
| PAY-10 | Callback references wrong merchant | Reject |
| PAY-11 | Callback amount differs from order | Quarantine |
| PAY-12 | Callback currency differs | Reject |
| PAY-13 | Callback uses unknown event type | Reject/quarantine |
| PAY-14 | Callback replayed with same event ID | Idempotent no-op |
| PAY-15 | Same transaction ID used for two orders | Reject second use |
| PAY-16 | Duplicate callbacks arrive concurrently | One durable posting |
| PAY-17 | Worker crashes after ledger post before response | Retry without duplicate |
| PAY-18 | Provider event arrives out of order | State machine/reconcile |
| PAY-19 | Provider status unavailable | Pending, not paid |
| PAY-20 | Transaction is initiated but not settled | No entitlement |
| PAY-21 | Amount is partially paid | No full entitlement unless approved partial policy |
| PAY-22 | Overpayment occurs | Exception handling |
| PAY-23 | Two successful attempts pay one order | Detect duplicate; no double credit |
| PAY-24 | Payment has no matching order | Orphan exception |
| PAY-25 | ILS says paid but bank/provider says absent | Reconciliation hold |
| PAY-26 | Bank/provider confirms paid but ILS says pending | Verify and reconcile |
| PAY-27 | Ledger debit and credit do not balance | Stop posting |
| PAY-28 | Posted ledger entry is edited/deleted | Reject; append correction |
| PAY-29 | Refund exceeds remaining refundable amount | Reject |
| PAY-30 | Refund destination changed by caller | Reject |
| PAY-31 | Refund submitted twice | Idempotent no duplicate |
| PAY-32 | Refund response times out | Query/reconcile before retry |
| PAY-33 | Refund requested for unsettled payment | Reject/hold |
| PAY-34 | Support operator marks paid without evidence | Deny and audit |
| PAY-35 | Single operator approves own refund override | Reject |
| PAY-36 | AI attempts to initiate UPI payment | No authority effect |
| PAY-37 | AI marks order paid from screenshot | Reject |
| PAY-38 | AI edits ledger balance | No authority effect |
| PAY-39 | Entitlement granted before ledger post | Reject |
| PAY-40 | Duplicate event grants two service credits | Idempotent single grant |
| PAY-41 | Payment confirmed but entitlement service down | Retry entitlement only |
| PAY-42 | Refunded order still grants new entitlement | Block/review |
| PAY-43 | Chargeback/dispute arrives after service grant | Exception/review |
| PAY-44 | Client enumerates payment references | Rate limit and deny |
| PAY-45 | Merchant VPA change lacks independent approval | Reject |
| PAY-46 | UPI PIN/OTP appears in support ticket | Redact and incident handling |
| PAY-47 | Provider secret appears in logs | Quarantine/rotate via authorized process |
| PAY-48 | Payer identity mismatches approved evidence | Hold and review |
| PAY-49 | Stale callback accepted after environment change | Reject |
| PAY-50 | TEST event presented to Production order | Reject |
| PAY-51 | Payment evidence belongs to another tenant | Deny |
| PAY-52 | Manual reconciliation uses screenshot only | Insufficient evidence |
| PAY-53 | Ledger write succeeds but audit write fails | Hold/atomic evidence policy |
| PAY-54 | Database restore duplicates journal entries | Unique constraints/reconcile |
| PAY-55 | Retry changes idempotency payload | Reject |
| PAY-56 | Provider outage triggers alternate unapproved gateway | Prohibit |
| PAY-57 | UPI flow changed without compatibility test | Block release |
| PAY-58 | Customer is asked for UPI PIN/OTP by staff | Prohibit and report |
| PAY-59 | Payment status message says paid while pending | Block inaccurate notification |
| PAY-60 | Payment security claimed from design document alone | Reject claim |

## 20. Required closure evidence

Closure requires:
- read-only mapping of the actual existing UPI payment flow;
- documented authoritative confirmation source and evidence semantics;
- server-side order/amount binding;
- provider/merchant identity verification;
- authenticated event verification if callbacks exist;
- durable idempotency and replay tests;
- append-only balanced ledger and uniqueness constraints;
- entitlement-after-verification tests;
- refund and manual override separation;
- reconciliation against authoritative bank/provider evidence;
- privacy/secret handling review;
- failure and recovery tests;
- exact-head CI and independent security review;
- compatibility proof that existing UPI checkout behavior is preserved.

A client screenshot, frontend success page, mock callback, unit test or database status field alone cannot close payment security.

## 21. Open decisions

Authorized payment/business owners must identify the actual UPI initiation method, merchant/acquirer arrangement, authoritative settlement evidence, callback availability, reference formats, refund path, reconciliation source, ledger model and operational exception owners. This document does not assume or select a payment gateway, provider, bank, UPI VPA or credential.

## 22. Explicit non-actions and disposition

No payment was initiated, captured, refunded or simulated against a live provider. No Razorpay or other gateway was added. No UPI VPA, QR, bank account, PSP credential, webhook secret, checkout code, database, ledger, payment setting, TEST/Production resource or existing working UPI flow was inspected or changed.

UPI payment security, transaction authorization, ledger integrity and fraud prevention remain **DESIGN ONLY / OPEN / HOLD**. This document is not evidence that the current ILS payment flow has been audited or secured. Any implementation requires a separate authorized change plan, exact compatibility tests and independent verification. G1 autonomous runtime remains prohibited until applicable controls are implemented, independently verified and separately authorized.
