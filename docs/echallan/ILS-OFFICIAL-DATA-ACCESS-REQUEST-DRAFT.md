# ILS — Official eChallan Data Access Feasibility Enquiry (Draft Only)

**Status:** Draft for internal completion and legal review. Not submitted to MoRTH, NIC, Uttar Pradesh Transport Department, or any government authority.

**Important:** This document is an enquiry for the correct permission and onboarding route. It does not assert that ILS is eligible, that a public API exists, or that any access/payment permission has been granted.

---

## 1. Draft covering request

**To:** The Competent Authority / Nodal Officer  
Ministry of Road Transport and Highways / National Informatics Centre / Uttar Pradesh Transport Department  
(Please confirm the correct receiving authority and channel before submission.)

**Subject: Request for written guidance on eligibility and approved access route for citizen-authorised eChallan assistance integration**

Respected Sir/Madam,

Instant Legal Services (ILS) operates a digital platform intended to help citizens understand the next steps for their traffic eChallan matters and, where requested, obtain independent professional assistance. We are seeking written guidance on whether our proposed use case is eligible for any approved integration or data-sharing arrangement with the eChallan system, and the correct application and onboarding procedure.

Our proposed service is designed around an individual citizen initiating a specific enquiry and providing informed, purpose-specific authorization. We do not intend to obtain bulk challan records, build vehicle-owner profiles, or access data beyond the specific matter for which the citizen has requested assistance.

Before developing any integration, we request clarification on the following:

1. Which authority is competent to receive and decide an application for this use case: MoRTH, NIC, Uttar Pradesh Transport Department, or another designated authority?
2. What legal-entity, ownership, registration, sponsorship or nodal-agency eligibility criteria apply to a private service provider such as ILS?
3. Is there an approved API, partner interface, data-sharing memorandum, or other formal route for citizen-authorised, challan-specific lookups?
4. If such access is available, can the approved interface return only the minimum fields required for an individual matter, such as challan identifier/status, current government payable amount, current official payment availability, court-transfer classification, payment receipt reference and disposal status?
5. What consent wording, identity verification, purpose limitation, retention/deletion, audit logging, hosting/data-residency, encryption, security audit, incident reporting and renewal requirements apply?
6. Are there technical onboarding documents, sandbox facilities, rate limits, fees, service levels, permitted operating hours or other conditions?
7. Is ILS permitted only to guide the citizen to the official portal, or is there any separately approved mechanism for initiating payment through a government-designated gateway? We will not collect or remit government dues unless the competent authority confirms the permitted mechanism in writing.
8. Are there restrictions on charging a separate professional-assistance fee, provided that it is clearly disclosed as an ILS service charge and is not represented as a government fee?

ILS will not scrape the portal, bypass CAPTCHA/OTP or other access controls, automate citizen authentication, or collect portal passwords, OTPs, UPI PINs or payment credentials. Citizens will complete authentication and government payment directly through official channels unless a different method is expressly approved in writing.

We request the applicable policy, prescribed application form, checklist, nodal contact and written guidance on the appropriate next steps.

Yours faithfully,

**For Instant Legal Services**

- Legal entity name: [INSERT EXACT REGISTERED LEGAL NAME]
- Entity type: [Proprietorship / Partnership / LLP / Company / Other — confirm]
- Registration / incorporation number: [INSERT, IF APPLICABLE]
- PAN: [INSERT THROUGH OFFICIAL SECURE SUBMISSION CHANNEL ONLY]
- GSTIN: [INSERT, IF APPLICABLE]
- Registered address: [INSERT]
- Authorized signatory: [INSERT NAME AND DESIGNATION]
- Official email: [INSERT]
- Contact number: [INSERT]
- Website: https://instantlegalservices.in/

**Enclosures:** To be supplied only after the receiving authority confirms the required format and secure submission channel.

---

## 2. Internal application-readiness checklist

Do not submit until every required item is verified and approved by the authorized ILS representative.

### Entity and authority
- [ ] Confirm exact registered legal name and entity type; do not submit the brand name as a legal entity unless it is the registered name.
- [ ] Confirm registration/incorporation proof and current status.
- [ ] Confirm ownership/director/partner/proprietor details requested by the authority.
- [ ] Confirm authorized signatory and board/partner/proprietor authorization, if required.
- [ ] Confirm PAN/GSTIN and registered address.
- [ ] Confirm whether a government or PSU sponsor/nodal department is required.

### Use case and lawful purpose
- [ ] Citizen starts a specific challan enquiry voluntarily.
- [ ] Consent is specific, informed, recorded, revocable where applicable, and limited to the stated purpose.
- [ ] Only minimum challan-specific fields are requested.
- [ ] No bulk vehicle-owner or driver profiling.
- [ ] No reuse for advertising, lead enrichment or unrelated marketing.
- [ ] No OTP/password/UPI PIN collection or authentication bypass.

### Security and data governance
- [ ] Data-flow diagram and system boundary.
- [ ] Hosting provider, hosting region and data-residency confirmation.
- [ ] Encryption in transit and at rest.
- [ ] Role-based access, least privilege and MFA for privileged users.
- [ ] Immutable access/audit logs and monitoring.
- [ ] Retention schedule, deletion workflow and backup expiry.
- [ ] Incident response, breach notification and grievance process.
- [ ] Sub-processor/vendor list and contractual safeguards.
- [ ] Independent security assessment / CERT-In empanelled auditor evidence if required by the applicable policy.

### Technical onboarding
- [ ] Approved interface specification and allowed endpoints.
- [ ] Sandbox/test credentials issued by the authority.
- [ ] API authentication and key-management rules.
- [ ] Rate limits, permitted request volumes and retry policy.
- [ ] Source provenance, timestamps, freshness and response codes.
- [ ] Error/outage and manual-review procedure.
- [ ] Audit correlation IDs and evidence retention rules.

### Separate payment approval
- [ ] Written confirmation of whether ILS may collect any amount.
- [ ] Written confirmation of any approved government-designated gateway / payment aggregator arrangement.
- [ ] Legal review of collection, remittance, reconciliation, refunds and chargebacks.
- [ ] Separate customer consent for exact government dues and ILS service fee.
- [ ] Government receipt and final disposal verification remain distinct statuses.
- [ ] No production payment workflow until these approvals are complete.

---

## 3. Proposed minimum data fields for authority review

These are requested fields only; they are not assumed to be available or permitted.

| Field | Purpose | Required only if approved |
|---|---|---|
| Challan reference | Match the citizen's specific matter | Yes |
| Current challan status | Explain available next step | Yes |
| Current government payable amount and currency | Prevent incorrect amount display | Only when payment is available |
| Current official payment availability | Distinguish payable from unavailable | Yes |
| Court-transfer classification | Route to appropriate legal guidance | If available |
| Source observation timestamp | Enforce freshness | Yes |
| Payment transaction reference/status | Reconcile payment if permitted | Only with payment authority |
| Official receipt reference | Confirm government receipt | Only if available |
| Final disposal status | Avoid equating payment with disposal | If available |

Do not request full vehicle-owner identity, address, mobile number, driving licence profile, historical movement or unrelated records unless the authority establishes a specific lawful need and grants permission.

---

## 4. Source and policy notes

- MoRTH published a National Transport Repository Data Sharing Policy dated 20 August 2025. The precise eligibility, application route, permitted fields and requirements for this ILS use case must be confirmed directly with the competent authority before development or submission.
- The official eChallan privacy notice warns users to use the official portal/app and says it does not request passwords, OTPs, payment details or sensitive personal information through calls, email, messages or links.
- The official eChallan contact page lists the eChallan helpdesk for technical queries. A helpdesk contact is not itself an API approval or data-sharing authorization.

Official references:
- MoRTH policy: https://www.morth.gov.in/sites/default/files/circulars_document/Data-Sharing-policy-20082025-merged.pdf
- eChallan privacy policy: https://staging.parivahan.gov.in/echallan/policy/privacy-policy
- eChallan contact: https://staging.parivahan.gov.in/echallan/policy/contact-us

---

## 5. Release decision

Until written access permission, approved interface details and a separately approved payment/remittance model are obtained:

- ILS may provide general guidance and a safe handoff to the official eChallan portal.
- Challan-specific status, payment availability and government amount must not be fabricated or inferred from a route-health check.
- The Smart Challan engine must return Manual Review when authoritative evidence is unavailable.
- No government dues may be collected or remitted by ILS.
- Any separately priced ILS professional service must remain disabled until its own checkout authorization and compliance controls are implemented.
