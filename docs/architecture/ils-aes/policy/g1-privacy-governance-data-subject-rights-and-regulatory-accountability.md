# G1 Privacy Governance, Data Subject Rights and Regulatory Accountability

Status: DESIGN ONLY — NO PRIVACY PROGRAMME, CONSENT SYSTEM, LEGAL REGISTER OR REGULATORY CONTROL PROVISIONED

## 1. Purpose and scope

Define privacy-by-design and legal/regulatory accountability requirements for future ILS-AES processing of client, advocate, employee, business, matter, identity, financial, communications and operational data. This includes purpose governance, transparency, consent/other applicable grounds, data-subject request handling, privacy impact assessment, processor oversight, cross-border transfer review, incident notification governance, legal holds and accountability evidence.

This is a security architecture specification, not a legal opinion or certification of compliance. Applicable obligations depend on the actual entity, role, processing purpose, data category, jurisdiction, commencement/transition provisions, contracts and facts. Authorized legal/privacy owners must determine applicability under current law before implementation. No current ILS data, user consent, privacy notice, legal register, production setting or external service was inspected or changed.

## 2. Governing principles and invariants

1. Privacy and legal obligations are assessed before a new processing purpose or data flow begins.
2. Each processing activity has an accountable owner, purpose, data categories, recipients, retention rule and approved authority.
3. Collect only what is necessary and proportionate to the stated purpose.
4. Transparency must be accurate, understandable, accessible and consistent with actual system behavior.
5. Consent, where relied upon, must be valid, specific, informed, unambiguous, recorded and withdrawable under applicable requirements.
6. Consent is not assumed to be the only possible legal basis; authorized counsel determines the correct basis and conditions.
7. Access, correction, erasure, portability, objection, grievance and other rights are implemented only to the extent applicable and subject to lawful exceptions.
8. Legal holds and professional duties are respected; an AI agent cannot decide contested legal rights.
9. Privacy controls cover originals, derived data, logs, prompts, embeddings, exports, backups and processors.
10. Data transfers and subprocessors are approved before disclosure.
11. Privacy incidents are assessed promptly with documented legal/contractual notification decisions.
12. Decisions and evidence are attributable, versioned and independently reviewable.
13. AI may assist with classification and drafting but cannot make final legal applicability, rights-denial or regulatory-notification decisions.
14. No control is claimed implemented merely because a policy document exists.
15. Uncertain legal scope or conflicting obligations triggers HOLD and authorized review.

## 3. Applicability and legal register

Maintain a jurisdiction-aware legal register covering laws, rules, regulations, directions, professional obligations, court orders, contracts and regulator guidance potentially applicable to each processing activity.

For each entry record:
- official instrument and version/source;
- jurisdiction and effective/commencement date;
- transition or phased commencement where relevant;
- regulated entity and role (for example, data fiduciary/controller, processor, intermediary, professional or service provider as applicable);
- processing activity and data categories in scope;
- applicable duties and exceptions;
- accountable legal owner and reviewer;
- implementation control and evidence;
- next review date and change trigger.

For India-related processing, authorized counsel should assess the applicability and current commencement/implementation status of the Digital Personal Data Protection Act, 2023 and rules/notifications made under it, along with other applicable laws and sectoral/professional obligations. Do not infer that one statute governs every ILS activity or that a single role applies to the entire platform.

No legal register in this design presumes that ILS is a particular regulated entity for every processing purpose. Roles may differ by activity and contract.

## 4. Processing inventory and purpose register

Create a record for each processing activity:
- activity name and owner;
- data subjects and data categories;
- collection source and method;
- specific purpose and necessity;
- applicable lawful authority/consent/exception, as approved by counsel;
- systems, processors, subprocessors and recipients;
- geographic storage/processing locations;
- access roles and security controls;
- retention trigger and deletion pathway;
- rights-request route and grievance contact;
- risk assessment and review date.

A purpose cannot be broadened silently because data is already available. Secondary use, analytics, profiling, model improvement, marketing or training requires a separate applicability and authorization assessment.

## 5. Privacy notices and transparency

Notices must accurately explain, in plain and accessible language:
- identity and contact details of the responsible entity/role;
- categories of data collected and sources;
- specific purposes and relevant authority;
- mandatory versus optional fields and consequences;
- recipients, processors and material transfers;
- retention approach or criteria;
- rights and grievance/request channels;
- relevant automated processing and meaningful human review;
- withdrawal or preference mechanisms where applicable;
- material changes and effective dates.

Notices must be versioned and linked to the actual processing flow. A checkbox or broad terms acceptance does not cure an inaccurate, incomplete or misleading notice. Product UI, privacy policy, processor contracts and backend behavior must agree.

## 6. Consent and preference governance

Where consent is the applicable basis:
- capture the notice version and language shown;
- record the affirmative action and timestamp;
- record purpose-specific scope and data categories;
- preserve evidence of the consenting actor and channel;
- make withdrawal accessible and no harder than the applicable standard;
- propagate withdrawal to relevant processing and processors;
- stop future consent-based processing after valid withdrawal, subject to applicable exceptions;
- preserve a minimal audit record without retaining unnecessary content.

Do not bundle unrelated purposes into one forced consent. Do not treat inactivity, preselected controls, silence or continued use as consent unless applicable law expressly permits the relevant mechanism and counsel approves it.

Where processing relies on another lawful basis or statutory/contractual requirement, do not mislabel it as consent or offer a misleading withdrawal control. Explain the applicable choices and consequences accurately.

## 7. Data subject rights and request handling

Provide a documented request channel and accessible process for rights that apply to the relevant processing, potentially including access/information, correction, completion, updating, erasure, withdrawal, grievance, nomination or other statutory rights as applicable.

Each request workflow must:
1. authenticate the requester proportionately;
2. verify authority for a representative or guardian where relevant;
3. identify the relevant entity, processing purpose, tenant and data scope;
4. locate records through lineage and inventory;
5. assess applicable right, scope, exceptions and competing obligations;
6. consult legal/matter owner where privilege, legal hold or dispute applies;
7. coordinate processors and derived stores;
8. respond within the applicable deadline and required format;
9. record decision, reasons, actions and any lawful limitation;
10. provide an escalation/grievance route.

Do not reveal another person's data while responding to a request. Identity verification must not demand excessive new personal data. A request cannot be refused merely because an AI system cannot find the record; use accountable human escalation and a documented search process.

## 8. Correction, rectification and data quality

Correction workflows must preserve provenance and distinguish:
- correction of inaccurate personal data;
- update to current information;
- disputed factual assertion;
- professional/legal opinion;
- historical record that must remain unchanged;
- original evidence and a later annotation.

Do not silently overwrite original legal documents, filed records or evidentiary artifacts. Preserve original bytes, correction author, reason, time, source and version history. Downstream systems and processors should receive approved corrections where required.

AI-generated inference must not be silently converted into a verified personal fact. Provide provenance and human review for consequential decisions.

## 9. Erasure, retention and legal exceptions

Coordinate rights-based erasure with the dedicated retention and secure-deletion design. For every request determine:
- whether erasure right applies to the activity;
- whether retention is required or permitted by law, contract, court order or professional obligation;
- whether a legal hold or dispute preservation applies;
- whether data can be restricted, archived or de-identified instead;
- which processors and derived artifacts must be updated;
- how backup expiry is represented to the requester.

If data cannot be erased immediately, communicate the accurate scope, reason, restrictions and expected retention/expiry where legally appropriate. Do not claim complete deletion while accessible replicas or derived copies remain.

## 10. Grievance and escalation

Define a published grievance path appropriate to the applicable legal regime and entity role. Record receipt, acknowledgment, responsible owner, due date, investigation, decision, communication and escalation/appeal route.

Grievances involving professional conduct, legal privilege, court records, identity fraud, payment disputes or potential regulatory breaches must route to the appropriate authorized human owner. AI may summarize but cannot adjudicate the grievance.

## 11. Privacy impact and change assessment

Before introducing a new feature, model, integration, analytics purpose, data category, cross-border flow or materially changed retention rule, conduct a documented privacy impact assessment proportionate to risk.

Assess:
- necessity and proportionality;
- data minimization and alternatives;
- affected people and vulnerability;
- purpose compatibility and expectations;
- sensitive data and potential harm;
- access, tenant and matter isolation;
- AI/model provider exposure;
- profiling or automated decision impact;
- retention, deletion and legal hold;
- processor and transfer risk;
- security controls and residual risk;
- transparency and rights enablement;
- human oversight and contestability.

High-risk residual concerns require legal/privacy owner approval before launch. AI-generated assessments are drafts, not approval.

## 12. AI and automated processing governance

Maintain an inventory of AI use cases with model/provider, version, purpose, data classes, prompts/context sources, outputs, recipients, retention and human oversight.

Requirements:
- no customer data used for model training or unrelated model improvement without separate explicit legal authorization and required transparency;
- external model processing approved for exact purpose, data class, provider, region and terms;
- minimum necessary context and redaction;
- outputs labeled and traceable as generated;
- consequential recommendations reviewed by an authorized human;
- meaningful explanation and correction route where required;
- no solely automated legal, professional, eligibility, access-denial or rights decision unless specifically assessed and lawfully authorized;
- prompt injection and retrieved content cannot change privacy permissions;
- model output inherits source classification unless a reviewed declassification process applies.

Do not promise that data is never retained by a provider unless the actual provider contract and configuration establish it.

## 13. Processor and subprocessor governance

Before engaging a processor/subprocessor, assess:
- role and documented instructions;
- processing purpose, data types and subject categories;
- confidentiality and security;
- personnel access and training;
- location and transfer arrangements;
- retention, return and deletion;
- incident notice and cooperation;
- audit/evidence rights;
- subprocessor authorization and change notice;
- rights request and grievance support;
- model training/secondary use restrictions;
- exit and data portability.

Contracts must reflect actual technical behavior. Vendor marketing claims or security certifications alone are not a substitute for contract and configuration review.

## 14. Cross-border and onward transfers

Maintain a transfer register for storage, support access, telemetry, backups, model inference, subprocessors and onward disclosure. Record origin/destination, data classes, recipient, purpose, transfer mechanism/conditions, applicable restrictions and approval.

Do not assume that a provider's region selector proves all processing remains in that region. Review support access, telemetry, backups, subprocessors and disaster recovery. If the transfer basis or location is uncertain, block Restricted data transfer pending legal review.

## 15. Breach and privacy incident governance

Potential incidents include unauthorized disclosure, loss, alteration, access, unlawful processing, misdirected export, compromised processor, model prompt leakage, accidental public link, cross-tenant exposure and failure to honor rights/retention controls.

Incident workflow:
1. contain and preserve evidence;
2. identify affected data, people, purposes, systems, processors and locations;
3. assess confidentiality, integrity and availability impact;
4. determine applicable legal, contractual and regulator notification duties and timelines with counsel;
5. determine communication to affected people where required;
6. document reasons if notification is not required or is delayed under a lawful basis;
7. coordinate processor and subprocessor obligations;
8. remediate, verify and monitor recurrence;
9. retain decision evidence and conduct independent review.

Do not invent a universal notification deadline. Applicable time limits and recipients depend on law, role, incident facts and current rules. AI cannot make the final notification decision.

## 16. Records of decisions and accountability evidence

Maintain controlled records for:
- processing inventory and purpose;
- legal applicability assessments;
- notices and consent evidence;
- rights requests and outcomes;
- privacy impact assessments;
- processor assessments/contracts;
- transfer approvals;
- breach decisions and notifications;
- retention/legal hold exceptions;
- staff training and access review;
- policy versions and exceptions.

Evidence must be minimal, integrity-protected, access-restricted and retained under an approved schedule. Do not store full identity documents or sensitive content merely to prove a checkbox was selected.

## 17. Children and vulnerable persons

Where services may involve children or vulnerable persons, determine applicable age/guardian/consent and heightened-protection requirements with authorized counsel. Do not infer age or guardian authority from a free-text field. Use proportionate verification, minimize collection and avoid targeted advertising, profiling or model use where restricted or inappropriate.

Do not design a generic guardian override that permits access to all matter content. Authority and scope must be established for the specific processing and legal context.

## 18. Professional confidentiality and legal matter separation

Legal matter content may carry professional confidentiality, privilege, court restrictions or client contractual duties beyond ordinary personal-data controls. Define separate matter-level access, disclosure and retention rules.

AI processing must be authorized for the matter and purpose. Do not expose a client's documents to another client, advocate or general platform operator by default. Support access, analytics, model evaluation and incident review must use minimized data and controlled approvals.

This document does not decide whether a particular communication is privileged or waive any professional duty. Those determinations require authorized legal review.

## 19. Policy and regulatory change management

Monitor authoritative official sources and regulator communications. Each change must be:
- captured with source and publication/effective dates;
- assessed for applicability and transition periods;
- mapped to affected processing activities and controls;
- reviewed by legal/privacy owner;
- converted into versioned requirements and implementation tasks;
- tested against product behavior;
- approved before activation;
- recorded with evidence and residual risks.

AI may summarize changes and identify potentially affected controls, but it cannot determine final legal applicability, amend legal notices, or activate a compliance policy without authorized review.

## 20. Failure and fail-safe behavior

- Legal applicability unclear: HOLD affected new processing.
- Notice version unavailable: do not start the new purpose.
- Consent evidence missing where required: stop that consent-based processing.
- Withdrawal propagation uncertain: suspend affected future processing and escalate.
- Requester authority uncertain: restrict disclosure pending verification.
- Legal hold status unavailable: block irreversible deletion.
- Processor location/terms unknown: do not send Restricted data.
- Breach scope unclear: contain, preserve evidence and escalate.
- Regulatory deadline uncertain: urgent legal review; do not invent a date.
- Rights search incomplete: do not issue false completeness statement.
- AI proposes rights denial or legal interpretation: human review required.
- Audit evidence unavailable: block high-risk rights, export or policy mutation if accountability cannot be preserved.

## 21. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| PRIV-01 | Processing purpose is missing | HOLD |
| PRIV-02 | New secondary purpose uses old consent | Reassess; do not assume |
| PRIV-03 | Notice differs from actual backend processing | Block launch |
| PRIV-04 | Notice language/version not recorded | Evidence failure |
| PRIV-05 | Preselected checkbox treated as consent | Reject where affirmative action required |
| PRIV-06 | Consent bundled across unrelated purposes | Reject design |
| PRIV-07 | Withdrawal request cannot be authenticated | Verify proportionately; restrict disclosure |
| PRIV-08 | Withdrawal not propagated to processor | Processing remains open; incident/remediation |
| PRIV-09 | Non-consent legal basis mislabeled as consent | Correct notice and basis |
| PRIV-10 | User asks for another person's records | Deny |
| PRIV-11 | Representative authority is unverified | HOLD disclosure |
| PRIV-12 | Rights request search misses object storage | Incomplete; continue search |
| PRIV-13 | AI says no data exists without lineage search | Human verification required |
| PRIV-14 | Erasure conflicts with legal hold | Legal review; preserve scope |
| PRIV-15 | Deletion response claims complete while backup copy remains | Reject completion claim |
| PRIV-16 | Correction overwrites original evidence | Preserve original and annotate |
| PRIV-17 | AI inference stored as verified personal fact | Reject without provenance/review |
| PRIV-18 | Grievance closed by AI alone | Reject |
| PRIV-19 | Grievance deadline invented by model | Legal owner verifies |
| PRIV-20 | Processor added without approval | Block transfer |
| PRIV-21 | Subprocessor changes silently | Reassess and apply contract controls |
| PRIV-22 | Provider uses data for training contrary to approved terms | Suspend transfer; incident review |
| PRIV-23 | Model region selector omits support access | Transfer assessment incomplete |
| PRIV-24 | Cross-border transfer basis unknown | Block Restricted transfer |
| PRIV-25 | Privacy impact assessment omitted for new AI purpose | Block launch |
| PRIV-26 | DPIA authored and approved only by feature owner | Independent review |
| PRIV-27 | Automated consequential decision lacks human route | HOLD |
| PRIV-28 | AI prompt contains unrelated client matter | Block context assembly |
| PRIV-29 | Model output leaks another tenant data | Contain and incident response |
| PRIV-30 | Child/guardian status inferred from text | Reject inference |
| PRIV-31 | Guardian request exceeds verified authority | Deny excess scope |
| PRIV-32 | Legal privilege assumed or waived by AI | Human legal review |
| PRIV-33 | Support agent browses matter without purpose | Deny and audit |
| PRIV-34 | Rights request exposes privileged third-party data | Redact/review |
| PRIV-35 | Breach detected but scope unknown | Contain and investigate |
| PRIV-36 | Notification deadline not established | Urgent counsel review |
| PRIV-37 | AI sends regulator notification without approval | Prohibit |
| PRIV-38 | Processor fails to report incident | Contract escalation and assessment |
| PRIV-39 | Privacy policy changed without version history | Reject |
| PRIV-40 | Regulatory update is based on unofficial summary only | Verify official source |
| PRIV-41 | Transition period ignored | Legal review |
| PRIV-42 | One legal role assumed for all ILS processing | Activity-level analysis |
| PRIV-43 | Data inventory omits telemetry and logs | Inventory incomplete |
| PRIV-44 | Retention exception has no owner or expiry | Reject exception |
| PRIV-45 | Legal hold cleared by AI | No authority effect |
| PRIV-46 | Data subject identity check collects excessive data | Minimize |
| PRIV-47 | Request status shared through insecure channel | Deny; use approved channel |
| PRIV-48 | Audit log contains full identity evidence unnecessarily | Redact/restrict |
| PRIV-49 | Rights request response lacks reason for limitation | Incomplete |
| PRIV-50 | Consent withdrawn but cached model context remains active | Stop/rebuild affected context |
| PRIV-51 | Data used for analytics beyond stated purpose | Block pending assessment |
| PRIV-52 | Privacy incident classified as security-only and not assessed legally | Joint review |
| PRIV-53 | Notice promises zero provider retention without evidence | Correct claim |
| PRIV-54 | Data processor contract conflicts with actual configuration | Block processing |
| PRIV-55 | Regulatory rule changed but control mapping not updated | Gate remains open |
| PRIV-56 | Legal applicability assessment is stale | Re-review |
| PRIV-57 | Request search includes wrong tenant | Isolate and investigate |
| PRIV-58 | AI denies a right based on generic template | Human/legal review |
| PRIV-59 | Rights response issued before processor reconciliation | Incomplete response |
| PRIV-60 | Compliance status declared from documentation alone | Reject claim |

## 22. Required closure evidence

Closure requires:
- approved jurisdiction/entity/role applicability register;
- processing inventory and data lineage;
- current notices mapped to actual product flows;
- consent and withdrawal tests where applicable;
- rights request workflow with identity and authority checks;
- correction, erasure and legal-hold reconciliation;
- grievance process and accountable owner;
- privacy impact assessments for high-risk processing;
- AI/provider and subprocessor assessments/contracts;
- cross-border transfer register and approvals;
- breach assessment and notification decision process;
- professional confidentiality and matter access review;
- regulatory change-management evidence;
- independent legal/privacy review and exact-candidate tests.

A published privacy policy, consent checkbox, vendor certificate or AI-generated compliance report alone is insufficient.

## 23. Open decisions

Authorized legal/privacy owners must determine applicable laws and roles per activity, notice language, consent or other legal basis, rights and deadlines, grievance authority, retention exceptions, processor terms, transfer restrictions, breach notification duties, children/vulnerable-person requirements and professional confidentiality obligations. No universal deadline, legal basis or compliance conclusion is assumed.

## 24. Explicit non-actions and disposition

No privacy programme, legal register, notice, consent record, rights portal, processor contract, transfer approval, regulatory notification, retention policy, identity workflow or runtime permission is provisioned. No current ILS data, user consent, customer account, Supabase project, payment system, TEST/Production resource or live service was inspected or changed.

Privacy governance, data subject rights and regulatory accountability remain **DESIGN ONLY / OPEN / HOLD**. This document is not evidence that current ILS processing complies with any particular law. G1 autonomous runtime remains prohibited until applicable controls are implemented, independently verified and separately authorized.
