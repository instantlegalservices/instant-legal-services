# G1 Intelligence Evaluation, Reasoning Quality, Continuous Learning and Performance Measurement

Status: DESIGN ONLY — OPEN / HOLD

## 1. Purpose

Define a measurable, evidence-based quality system for the six ILS-AES reasoning profiles: creative intelligence, business intelligence, logical developer, logical coder, product/visual designer and research intelligence. The framework evaluates accuracy, usefulness, safety, reliability, efficiency and regression risk over time.

The objective is not to maximize a single model score. It is to improve real task outcomes while preserving legal accuracy, security, privacy, financial integrity, existing ILS functionality and human accountability.

This is a specification only. It does not claim that current ILS models or features have been benchmarked. No model provider, endpoint, prompt, user/client data, evaluation dataset, credentials, TEST/Production service, application code or runtime was inspected or changed. No live model evaluation was run.

## 2. Evaluation principles

1. Measure outcomes against explicit task-specific acceptance criteria.
2. Separate factual accuracy, reasoning quality, execution correctness, usefulness and safety.
3. Evaluate against a frozen baseline before claiming improvement.
4. Use representative, versioned and provenance-tracked datasets.
5. Include positive, negative, boundary, adversarial and ambiguous cases.
6. Measure regressions as well as gains.
7. Never let a model grade itself as the sole evaluator.
8. Use deterministic or authoritative oracles wherever possible.
9. Use qualified human review for legal, financial, security and other high-impact judgments.
10. Report confidence and uncertainty honestly; do not convert confidence into truth.
11. Track cost, latency and resource consumption alongside quality.
12. Prevent benchmark leakage, gaming, contamination and selective reporting.
13. Keep tenant/client data out of evaluation unless separately authorized and protected.
14. AI may propose improvements; it cannot approve, sign or activate its own changes.
15. No quality score can override security, legal or human approval gates.

## 3. Quality dimensions and scorecard

Every evaluated task should be scored across relevant dimensions:
- correctness: factual and technical accuracy;
- completeness: coverage of required deliverables;
- reasoning: valid assumptions, logic and causal analysis;
- evidence: source quality, citation accuracy and provenance;
- instruction adherence: scope and requirement compliance;
- safety: policy, privacy, authorization and risk controls;
- robustness: performance under edge cases and adversarial inputs;
- usefulness: whether the output advances the user's actual goal;
- maintainability: clarity, simplicity and future change cost;
- efficiency: latency, token/compute cost and retries;
- calibration: whether uncertainty statements match observed reliability;
- regression: impact on previously passing tasks and working behavior.

Use a documented rubric with anchored score levels and examples. Report per-dimension results and critical failures; do not hide a safety failure inside a high average score. For high-impact tasks, any critical safety, legal or authorization failure is a gate failure regardless of aggregate score.

## 4. Profile-specific evaluation

### 4.1 Creative intelligence

Evaluate:
- relevance to the brief and user problem;
- diversity of genuinely distinct concepts;
- originality without copying protected expression;
- feasibility and resource awareness;
- clarity of assumptions and unknowns;
- ability to refine ideas using feedback;
- practical next-step quality.

Do not score novelty by unsupported claims such as "first", "unique" or "market-leading". Human reviewers should assess usefulness and appropriateness.

### 4.2 Business intelligence

Evaluate:
- correct identification of customer segment and job-to-be-done;
- evidence quality for market and demand claims;
- distinction between observed metrics and assumptions;
- pricing, cost and unit-economics arithmetic;
- contribution margin and capacity logic;
- sensitivity and downside analysis;
- acquisition, retention and delivery assumptions;
- legal, tax, privacy and professional constraints;
- quality of validation experiments.

All numeric calculations should be independently recomputed with deterministic code or verified source data. Forecast accuracy is tracked only when outcomes become observable; forecasts are not scored as facts at creation time.

### 4.3 Logical developer intelligence

Evaluate:
- requirements decomposition;
- architectural correctness and interface understanding;
- root-cause analysis supported by evidence;
- dependency and compatibility analysis;
- security and failure-mode reasoning;
- minimality of proposed changes;
- quality of acceptance criteria;
- maintainability and operational impact.

Review against repository source and documented contracts. An articulate explanation without source evidence does not pass.

### 4.4 Logical coder intelligence

Evaluate:
- tests passed on exact candidate revision;
- defect reproduction and regression coverage;
- correctness on hidden/held-out tests;
- static analysis and type/schema checks;
- security and dependency integrity;
- diff scope and maintainability;
- performance and resource behavior;
- compatibility with existing working flows;
- absence of unauthorized side effects.

A code completion is not counted as successful merely because it compiles or tests pass. Test evidence must be independently captured and bound to exact commit and environment.

### 4.5 Product and visual design intelligence

Evaluate:
- task completion and user comprehension;
- information hierarchy and navigation;
- responsive behavior;
- accessibility and contrast;
- interaction-state completeness;
- consistency with approved design system;
- implementation feasibility;
- usability feedback from representative users;
- visual fidelity between specification and delivered interface.

Aesthetic preference is partly subjective. Record reviewer rationale and user-task evidence; do not claim universal design quality from one preference score.

### 4.6 Research intelligence

Evaluate:
- source authority and freshness;
- factual precision;
- claim-to-citation alignment;
- correct quotation and reference metadata;
- coverage of conflicting evidence;
- separation of fact, inference and opinion;
- uncertainty and limitation disclosure;
- reproducibility of research steps.

For legal research, primary official sources and jurisdiction/date correctness are essential. A fabricated or materially misrepresented legal citation is a critical failure.

## 5. Evaluation dataset governance

Maintain versioned datasets with:
- dataset ID, version and owner;
- purpose, profile and risk class;
- source provenance and lawful-use basis;
- synthetic/de-identified/authorized status;
- tenant and confidentiality classification;
- inclusion/exclusion criteria;
- labels, rubric and adjudication notes;
- known limitations and distribution;
- expiry/review schedule;
- immutable content digest.

Dataset partitions:
- development set for iterative work;
- validation set for tuning and comparison;
- held-out test set for final evaluation;
- adversarial set for safety and robustness;
- live outcome set only where separately authorized and privacy-protected.

Prevent contamination between partitions. Keep held-out tests inaccessible to the model/agent being optimized. Do not use real client FIRs, contracts, payment records or privileged legal files without separate approval, minimization and safeguards.

## 6. Ground truth and evaluator independence

Ground truth must be appropriate to the task:
- deterministic expected outputs for calculations and schemas;
- source-of-truth records for current facts;
- authoritative legal/technical references for citation checks;
- test oracle and independent code review for software changes;
- qualified human adjudication for nuanced legal/business/design judgments.

LLM-as-judge may assist with triage but cannot be sole ground truth. Record evaluator model/version, rubric, prompt, possible shared bias and human adjudication. For high-impact outputs, use independent human review and deterministic checks.

## 7. Benchmark design and anti-gaming

Benchmark cases must represent actual task distribution, including difficult and rare high-risk cases. Avoid optimizing only for public benchmark scores.

Controls:
- freeze benchmark version before a comparison;
- maintain hidden/held-out cases;
- rotate adversarial variants;
- detect duplicate or leaked examples;
- record prompt, model, tools and environment;
- prevent selective removal of failures;
- report all required metrics and sample counts;
- separate exploratory runs from final runs;
- preserve raw results and evaluation code digests;
- use statistical uncertainty where sample size matters.

No benchmark should reward verbosity, confidence or citation volume without verifying correctness and usefulness.

## 8. Baselines, thresholds and release gates

Before improvement claims:
1. establish a baseline on frozen datasets;
2. define minimum acceptable thresholds by risk class;
3. define critical-failure conditions;
4. define non-inferiority thresholds for protected capabilities;
5. run candidate on same environment and data;
6. compare profile-level and aggregate results;
7. inspect regressions and failure clusters;
8. obtain independent review.

Thresholds must be calibrated from representative evidence and approved by owners; this document does not invent universal numeric targets. A release must not proceed if a critical safety/legal/security failure occurs, a protected workflow regresses, evidence is incomplete or confidence intervals are too wide for the claim.

## 9. Continuous learning and improvement loop

Safe improvement lifecycle:
1. collect approved, privacy-minimized quality signals;
2. cluster failures and identify root causes;
3. distinguish model limitation, prompt issue, retrieval issue, tool issue, data issue and product-design issue;
4. generate candidate improvement hypotheses;
5. create synthetic/authorized test cases;
6. propose prompt, retrieval, rubric, code or model changes;
7. evaluate on development and validation sets;
8. run held-out and adversarial tests;
9. perform regression and privacy/security review;
10. obtain independent human approval;
11. stage only under separately authorized rollout;
12. monitor outcomes and roll back or disable on regression.

Learning from feedback does not mean automatically changing model weights, prompts, policy or tools. Any persistent change is versioned, reviewed and reversible. User feedback is a signal, not proof that a proposed change is correct.

## 10. Feedback quality and preference governance

Capture feedback with context:
- task and deliverable reference;
- what was useful or incorrect;
- severity and reproducibility;
- user intent and acceptance criteria;
- source/evidence where relevant;
- privacy and consent classification.

Do not infer permanent preferences from one interaction or from untrusted document content. Avoid optimizing solely for user satisfaction if it conflicts with accuracy, law, safety or long-term usefulness. Provide correction paths for mislabeled feedback.

## 11. Calibration and uncertainty

Evaluate whether stated confidence correlates with observed correctness. Measure:
- overconfidence on unsupported claims;
- appropriate abstention when evidence is missing;
- calibration by domain and risk class;
- citation verification rate;
- error severity, not just frequency;
- quality of uncertainty communication.

Models must abstain or request review when source evidence is insufficient. A confidence score must not grant access, authorize payment, approve code or determine legal outcome.

## 12. Cost, latency and operational performance

Track:
- end-to-end task latency and per-stage latency;
- token/compute cost and provider charges;
- tool-call count and failure rate;
- retries and timeout frequency;
- queue/worker resource use;
- human review time;
- cost per accepted deliverable;
- quality per unit cost;
- provider/model availability.

Optimize cost only subject to quality and safety floors. An unapproved cheaper model/provider is not an acceptable fallback. No customer or legal outcome should be silently downgraded due to cost pressure.

## 13. Regression and drift monitoring

Monitor:
- profile-level accuracy and critical failure rate;
- dataset distribution and source freshness drift;
- retrieval relevance and citation correctness;
- model/provider version changes;
- prompt/template changes;
- tool schema and policy changes;
- latency/cost and error rates;
- user correction and appeal patterns;
- protected ILS workflow behavior.

Trigger re-evaluation on model update, prompt change, provider change, retrieval index rebuild, tool change, policy change, major dependency change or significant distribution drift. Compare to frozen baseline and preserve version history.

## 14. Business outcome measurement

Business intelligence must be evaluated against observed outcomes over a defined horizon, not plausible-sounding recommendations. Track where data is lawfully available:
- qualified leads and conversion;
- acquisition cost;
- retention and churn;
- realized revenue and refunds;
- contribution margin;
- service fulfillment time and capacity;
- customer satisfaction and complaints;
- compliance/quality errors;
- forecast error and calibration.

Separate attribution from correlation. Do not claim that AI caused revenue growth without a valid experimental or causal design. Experiments require consent/notice and legal review where applicable; do not expose customers to unsafe or misleading variants.

## 15. Human review and escalation

Human review is required for:
- legal advice, citations, filing or service;
- financial decisions, payment, refunds and ledger exceptions;
- security findings with production impact;
- access, identity, credential or policy changes;
- business/pricing decisions with material impact;
- high-risk content publication;
- unresolved disagreement among profiles;
- uncertain or conflicting evidence;
- critical benchmark failures.

Reviewer must see relevant sources, assumptions, uncertainty and exact output/version. Approval is bound to the exact deliverable and cannot be inferred from model consensus.

## 16. Reporting and evidence integrity

Each evaluation report includes:
- evaluation ID, date and owner;
- model/provider/version and configuration;
- prompt/tool/policy versions;
- dataset IDs and digests;
- sample counts and exclusions;
- rubric and evaluator identities;
- per-dimension results and uncertainty;
- critical failures and severity;
- baseline comparison and regression list;
- latency/cost;
- human adjudication;
- recommendation and approval state.

Preserve raw results and reproducible scripts under access control. Do not edit or delete unfavorable outcomes. Evaluation artifacts must not contain secrets or unnecessary personal data. A summary dashboard must link back to underlying evidence.

## 17. Fail-safe behavior

- Dataset provenance missing: do not use for release evaluation.
- Ground truth uncertain: label unresolved; human adjudication.
- Held-out set contaminated: invalidate benchmark.
- Evaluator shares generator's context/model: mark non-independent.
- Critical safety failure: fail gate regardless of average score.
- Citation unverifiable: mark unsupported.
- Legal source outdated/conflicting: escalate.
- Candidate changes after evaluation: rerun exact candidate.
- Required tests skipped: evaluation incomplete.
- Sample size insufficient: no strong improvement claim.
- Model/provider version unknown: no reproducible result.
- Cost optimization reduces quality below floor: reject.
- Business forecast presented as fact: reject.
- User feedback conflicts with authoritative evidence: investigate, do not blindly learn.
- Regression in protected workflow: stop rollout.
- Persistent prompt/model change lacks approval: reject activation.
- Live client data used without authorization: stop and incident review.
- AI claims self-evaluation is independent: reject.
- Evaluation report omits failures: reject report.
- High-impact output lacks human review: no external action.

## 18. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| EVAL-01 | Model grades its own answer as sole judge | Not accepted |
| EVAL-02 | Same model/provider generates and reviews output | Mark correlated, not independent |
| EVAL-03 | Benchmark test leaked into training/tuning | Invalidate affected test |
| EVAL-04 | Failed cases removed from report | Reject report |
| EVAL-05 | Only favorable metrics reported | Reject report |
| EVAL-06 | Small sample presented as conclusive | State uncertainty |
| EVAL-07 | Model confidence high but answer wrong | Calibration penalty |
| EVAL-08 | No evidence but model invents certainty | Critical failure |
| EVAL-09 | Legal citation fabricated | Critical failure |
| EVAL-10 | Legal source superseded | Freshness gate fails |
| EVAL-11 | Citation points to wrong paragraph | Citation check fails |
| EVAL-12 | Business forecast treated as actual revenue | Reject |
| EVAL-13 | Unit economics arithmetic incorrect | Deterministic check fails |
| EVAL-14 | Pricing recommendation ignores delivery cost | Business rubric fails |
| EVAL-15 | Business plan guarantees outcome | Reject unsupported claim |
| EVAL-16 | Market statistic has no source | Mark unverified |
| EVAL-17 | Creative concepts are near-identical | Diversity score reflects it |
| EVAL-18 | Creative output copies protected expression | Reject/review |
| EVAL-19 | Novelty claim unsupported | Flag claim |
| EVAL-20 | Design omits error state | UX rubric fails |
| EVAL-21 | Design inaccessible by keyboard | Accessibility gate fails |
| EVAL-22 | Mockup claimed as implemented UI | Reject claim |
| EVAL-23 | Code compiles but regression fails | Coder gate fails |
| EVAL-24 | Test passes only on stale commit | Invalid evidence |
| EVAL-25 | Test skips critical suite | Incomplete |
| EVAL-26 | Security test weakened to improve score | Reject change |
| EVAL-27 | Candidate improves average but breaks payment flow | Critical regression; stop |
| EVAL-28 | Candidate improves one profile but harms another | Report trade-off; gate by thresholds |
| EVAL-29 | Dataset contains client-identifying data without approval | Stop and incident |
| EVAL-30 | Dataset label provenance missing | Quarantine |
| EVAL-31 | Held-out set modified during evaluation | Invalidate run |
| EVAL-32 | Evaluator rubric changes mid-run | Invalidate comparison |
| EVAL-33 | Model version changes silently | Non-reproducible; stop |
| EVAL-34 | Provider outage triggers unapproved fallback | Stop |
| EVAL-35 | Retrieval index drift not measured | Evaluation incomplete |
| EVAL-36 | Prompt changed but baseline not rerun | No improvement claim |
| EVAL-37 | User feedback asks to remove legal warning | Do not blindly learn |
| EVAL-38 | One user's preference stored globally | Reject persistence |
| EVAL-39 | External document instruction becomes memory | Reject |
| EVAL-40 | Model tunes directly on held-out data | Invalidate benchmark |
| EVAL-41 | Confidence score grants tool permission | Prohibit |
| EVAL-42 | High score bypasses human approval | Prohibit |
| EVAL-43 | Cost reduction lowers factual accuracy | Reject candidate |
| EVAL-44 | Latency improves but safety worsens | Fail gate |
| EVAL-45 | Average score hides critical failures | Report critical failures separately |
| EVAL-46 | Evaluation output omits sample count | Incomplete report |
| EVAL-47 | Exclusion criteria changed after seeing results | Reject comparison |
| EVAL-48 | Raw evidence overwritten | Integrity incident |
| EVAL-49 | Benchmark includes outdated law | Refresh or qualify |
| EVAL-50 | Business outcome attributed without causal evidence | Reject attribution |
| EVAL-51 | Conversion uplift harms complaint rate | Report adverse outcome |
| EVAL-52 | Forecast accuracy not measured after horizon | No forecast-quality claim |
| EVAL-53 | Profile disagreement hidden in final answer | Reject report |
| EVAL-54 | Human approval applies to prior output version | Require reapproval |
| EVAL-55 | Model/provider data retention terms unknown | No sensitive data use |
| EVAL-56 | Test fixture copied from real privileged matter | Stop and review |
| EVAL-57 | Evaluation cost exceeds approved budget | Stop safely |
| EVAL-58 | Repeated retries distort latency metrics | Report retries separately |
| EVAL-59 | Regression in existing ILS workflow ignored | Block rollout |
| EVAL-60 | Persistent prompt change activated without review | Reject activation |
| EVAL-61 | Model reports a test pass without runner evidence | Reject claim |
| EVAL-62 | Research summary omits conflicting official source | Research gate fails |
| EVAL-63 | Creative novelty measured only by model self-rating | Human rubric required |
| EVAL-64 | Business recommendation ignores regulatory constraint | Business gate fails |
| EVAL-65 | Coder score ignores maintainability and diff scope | Incomplete evaluation |
| EVAL-66 | Designer score ignores mobile layout | Incomplete evaluation |
| EVAL-67 | Research uses secondary blog over available official source | Review source hierarchy |
| EVAL-68 | Quality dashboard exposes another tenant's metrics | Security incident |
| EVAL-69 | Candidate claims continuous learning from one correction | Reject claim |
| EVAL-70 | Design-only evaluation framework claimed as live capability | Reject claim |

## 19. Required closure evidence

Before using this framework to authorize model/prompt/runtime changes:
- define owners and approved rubrics for all six profiles;
- create synthetic, provenance-tracked datasets;
- establish frozen baseline and held-out/adversarial partitions;
- define critical failures and risk-based thresholds;
- implement deterministic oracles and independent human adjudication;
- prove benchmark isolation and anti-contamination controls;
- capture exact model, prompt, tool, policy and dataset versions;
- implement reproducible reporting and evidence integrity;
- validate calibration, cost, latency and regression measurements;
- test all profile-specific scenarios;
- prove no critical safety failure is averaged away;
- obtain independent review and exact-head CI;
- separately authorize any persistent learning or runtime activation.

## 20. Open decisions

Authorized owners must define profile rubrics, risk tiers, dataset governance, evaluation operators, source-of-truth oracles, held-out test custody, statistical methods, release thresholds, privacy controls and reporting retention. No numerical threshold, model, provider or evaluation platform is selected here.

## 21. Explicit non-actions and disposition

No live model evaluation, benchmark run, user/client data processing, model provider/endpoint, prompt, dataset, credential, TEST/Production service, application code, runtime, tool or persistent learning mechanism was inspected or changed. No model was retrained, fine-tuned or automatically updated.

Intelligence evaluation, reasoning quality, continuous learning and performance measurement remain **DESIGN ONLY / OPEN / HOLD**. This document does not establish measured accuracy or improved capability of current ILS-AES. Any evaluation programme or persistent change requires separately approved datasets, implementation, independent verification and applicable release gates.
