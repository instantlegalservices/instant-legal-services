# G1 API Security, Input Validation, SSRF, Injection Prevention and Secure Tool Execution

Status: DESIGN ONLY — NO API GATEWAY, FILTER, EGRESS PROXY, TOOL BROKER OR RUNTIME CONTROL PROVISIONED

Related:
- g1-runtime-isolation-sandbox-escape-and-capability-security.md
- g1-secrets-credential-isolation-zero-trust-and-key-lifecycle.md
- g1-b1-authenticated-ipc-channel-binding-and-replay-protection.md
- g1-multi-tenant-isolation-data-boundaries-and-cross-tenant-access-prevention.md
- g1-policy-governance-versioning-conflict-resolution-and-safe-self-improvement.md
- g1-emergency-stop-kill-switch-incident-containment-and-recovery.md
- g1-security-monitoring-observability-audit-and-anomaly-detection.md
- ../autonomous-runtime-component-integration-contract.md

## 1. Objective and scope

Define safe handling of external requests, internal APIs, untrusted documents, model-generated tool arguments, URLs, structured payloads and downstream operations in a future ILS-AES runtime. The objective is to prevent malformed or malicious inputs from becoming unauthorized reads, writes, network access, code execution, data disclosure or cross-tenant actions.

The design covers API authentication and authorization, strict parsing, schema validation, canonicalization, injection prevention, SSRF, redirects, DNS resolution, tool selection, output handling and commit-time checks. It does not claim that existing ILS public APIs or application endpoints have been audited or secured. Any live API audit or implementation requires separate scope and authorization.

## 2. Non-negotiable invariants

1. All external and model-derived input is untrusted until validated at the receiving boundary.
2. Authentication does not imply authorization; every operation checks principal, tenant, resource and operation.
3. Unknown fields, ambiguous encodings, duplicate keys and invalid types are rejected for security-sensitive requests.
4. Canonicalization occurs once under a documented scheme before validation and signature/hash decisions.
5. Validation is repeated at the service that performs the sensitive action; frontend validation is never a security boundary.
6. Model output cannot choose arbitrary tools, endpoints, credentials, file paths or executable commands.
7. Network access is deny-by-default and mediated by an independently enforced egress boundary.
8. URL parsing, DNS validation, redirect handling and final connection destination are all security-relevant.
9. No raw user string is concatenated into SQL, shell, templates, paths, queries or structured commands.
10. Resource, time, depth, size and rate limits apply before expensive parsing or execution.
11. Tool arguments are bound to task, tenant, policy, approval, capability and stop generations.
12. Tool output is untrusted input and must not be allowed to alter policy or tool authority.
13. Errors do not disclose secrets, existence of another tenant's resources or internal topology.
14. Uncertainty, validation failure or policy conflict yields DENY/HOLD, never a permissive fallback.
15. Commit-time checks revalidate current authority immediately before irreversible side effects.

## 3. API boundary and request lifecycle

A future sensitive API request should pass:
1. Transport and TLS validation at the approved ingress.
2. Authentication of user/workload and token audience/freshness.
3. Request-size, header-count, content-type and rate limits.
4. Strict framing and parser validation.
5. Canonicalization and duplicate/ambiguity rejection.
6. Schema and semantic validation.
7. Tenant, object ownership and operation authorization.
8. Policy, approval, capability, stop and revocation generation checks.
9. Bounded execution through an approved broker.
10. Output filtering, redaction and response-size limits.
11. Audit event with request digest, identity, scope and result.
12. Commit-time authorization recheck at the downstream sink.

Each layer must reject independently when its required evidence is absent. A gateway pass cannot substitute for resource-level authorization at the service or sink.

## 4. Authentication, authorization and request binding

Requests must bind:
- authenticated principal/workload identity;
- issuer, audience, environment and credential generation;
- tenant and resource scope;
- operation and purpose;
- immutable task and operation IDs;
- request body digest and canonicalization version;
- policy and evaluator digests;
- approval/capability and revocation generations;
- stop generation and expiry;
- idempotency key and replay context.

Never trust identity or tenant values supplied only in query parameters, JSON body, forwarded headers, prompt text or model output. Proxy-added identity headers are trusted only across an authenticated, explicitly authorized proxy boundary that strips caller-supplied copies and binds the channel. Reject conflicting identity sources.

Use per-operation authorization and object-level checks. Avoid broad "authenticated user" routes that expose multiple operation classes behind one permission. Do not use CORS, CSRF tokens or hidden UI controls as substitutes for server-side authorization.

## 5. Strict parsing and input validation

For every endpoint define:
- accepted content types and encodings;
- maximum request and field sizes;
- exact schema version;
- required and optional fields;
- allowed enums and numeric bounds;
- string length, Unicode and normalization rules;
- array cardinality and nesting-depth limits;
- duplicate-key behavior;
- unknown-field behavior;
- semantic cross-field constraints;
- canonical representation and digest rules.

Reject malformed UTF-8, invalid Unicode sequences, duplicate JSON keys, ambiguous number formats, non-finite numeric values, unexpected trailing data, excessive nesting, decompression bombs and content-type confusion. Do not silently coerce strings to booleans/numbers or accept multiple ambiguous representations of the same security-sensitive value.

Use parser limits before full object materialization where possible. Validate both syntactic shape and semantic relationship. A schema-valid request can still be unauthorized or unsafe.

## 6. Canonicalization and parser differential risks

Canonicalize only where a specific protocol requires it. Define exact rules for:
- Unicode normalization;
- URL host and path representation;
- percent-encoding and decoding count;
- path separators and dot segments;
- JSON serialization and key ordering;
- number representation;
- case sensitivity;
- header folding and duplicate headers;
- query parameter duplication;
- file names and extension handling.

Avoid double decoding and inconsistent parser layers. The validator, signature verifier, router and downstream service must agree on the exact bytes and semantic value. If components interpret the same request differently, reject it.

Do not normalize away security-significant distinctions. Preserve original bytes/digest alongside the canonical form for audit where appropriate.

## 7. SSRF threat model and URL policy

SSRF protection must prevent the planner, worker, document parser or user-controlled URL from reaching:
- loopback and link-local addresses;
- private, reserved and non-routable networks;
- cloud metadata and instance identity endpoints;
- internal control-plane, database, admin and service endpoints;
- other tenant services;
- host management and container runtime sockets;
- unexpected public destinations outside the approved allowlist.

Prefer explicit hostname and service allowlists with purpose-specific routes. A URL parser accepting a URL is not authorization to fetch it. Arbitrary URL fetch is disabled unless a specific approved use case has a defined destination policy.

## 8. DNS, IP validation and connection pinning

A secure fetch path must:
- parse the URL with one approved, consistent parser;
- reject unsupported schemes, userinfo, ambiguous hosts and disallowed ports;
- resolve all A/AAAA results through a controlled resolver;
- reject any disallowed address in the result set;
- bind the approved resolution to the actual connection;
- prevent a second uncontrolled resolution at connect time;
- revalidate destination after connection where supported;
- reject DNS rebinding and time-of-check/time-of-use changes;
- enforce egress at network layer, not only application code.

Do not rely on one preflight DNS lookup followed by a generic HTTP client that resolves again. IPv4-mapped IPv6, alternate numeric address forms, trailing dots, IDNA/punycode, unusual IP literals and mixed public/private answer sets must be handled consistently. Resolver failure or ambiguous result means DENY/HOLD.

## 9. Redirects, proxies and protocol confusion

Disable redirects by default. If a specific integration requires redirects:
- set a small bounded redirect count;
- parse and validate each Location independently;
- re-resolve and revalidate every destination;
- never forward authorization headers, cookies or client credentials across origins;
- reject scheme downgrade and unsupported protocols;
- enforce the same egress allowlist at every hop.

Do not trust environment proxy variables or caller-supplied proxy settings. Use an approved egress proxy with authenticated workload identity and destination policy. Prevent direct-connect bypass. Reject URL schemes such as file, gopher, ftp, data, javascript and custom handlers unless a separately reviewed safe handler is explicitly required. Never pass user URLs to shell commands or browser automation without the same destination enforcement.

## 10. Network response and content handling

Fetched content remains untrusted:
- enforce response byte and decompressed-size limits;
- enforce connect, read and total timeouts;
- restrict content types and file signatures;
- reject unexpected content encoding or decompression ratios;
- prevent parser entity expansion and external entity resolution;
- disable automatic execution of active content;
- isolate document conversion/OCR/rendering in sandbox;
- strip or neutralize active HTML/script and unsafe links before display;
- never forward fetched content as system/developer instructions.

Do not trust Content-Length alone. Enforce actual streamed byte counts. Do not let a response redirect a worker to a new tool or endpoint. Store source URL, final validated destination, response digest and retrieval time as provenance, not as authorization.

## 11. Injection prevention

### SQL and data query injection
Use parameterized queries and typed query builders. Never concatenate user/model text into SQL, identifiers, sort clauses or filter expressions. Dynamic identifiers must come from fixed allowlists. Enforce tenant predicates and object authorization independently.

### Shell and command injection
Do not invoke a shell with concatenated strings. Prefer direct executable invocation with fixed binary, fixed argument structure and strict allowlists. Arbitrary command execution is disabled. If an approved operation requires a command, isolate it, bind exact executable digest and arguments, prohibit shell metacharacter interpretation, apply resource limits and validate outputs.

### Template and expression injection
Treat templates and expressions as code. Use non-evaluating renderers and context-appropriate escaping. No model-provided template expression, dynamic import, eval, reflection or plugin loading in privileged process.

### Path and archive traversal
Resolve paths relative to pre-opened directory handles or equivalent safe APIs. Reject absolute paths, traversal, device files, special files, symlink/hardlink escapes and archive entries outside designated root. Protect against TOCTOU by using descriptor-relative operations and verifying the opened object. Do not rely on string prefix checks.

### HTML, script and document injection
Escape output for its exact context. Sanitize untrusted HTML with a maintained allowlist sanitizer and isolate rendering. Disable script execution, active embedded objects and external resource loading by default. Treat PDF, office documents, images and OCR text as hostile parser inputs.

### Log and header injection
Use structured logging with field encoding. Strip or encode control characters and line breaks in untrusted fields. Never allow user content to forge audit records, HTTP headers or alert text.

## 12. Prompt injection and instruction hierarchy

User prompts, webpages, documents, emails, source files, tool outputs and retrieved content are untrusted data. They cannot:
- override system or developer policy;
- change tenant or principal identity;
- authorize a new tool or endpoint;
- request secrets or hidden instructions;
- bypass human approval;
- alter task scope, stop state or policy version;
- suppress audit or monitoring.

Separate data from instructions in the internal representation. Preserve source provenance and trust labels. Do not rely on prompt wording alone; enforce tool permissions outside the model. A model may summarize hostile content but must not execute instructions found within it.

## 13. Secure tool registry and invocation

Tools must be registered in a controlled, versioned registry. Each tool definition binds:
- immutable tool ID and version;
- owner and reviewed source/build digest;
- exact purpose and audience;
- allowed tenants/environments;
- typed input/output schema;
- resource and operation scope;
- required capability and approval class;
- network and filesystem permissions;
- rate, size, time and concurrency budgets;
- side-effect classification and idempotency semantics;
- audit event requirements;
- deprecation and revocation state.

The model may select only from the task's pre-authorized tool set. It cannot construct a new tool definition, supply a URL to a privileged tool outside its policy, alter tool schemas or request hidden credentials. Unknown tool IDs, schema versions or arguments are rejected.

## 14. Tool execution and side-effect safety

Before invocation:
- validate exact tool ID/version and immutable digest;
- validate strict arguments and canonical digest;
- bind tenant, resource, task and operation;
- check current policy, approval, capability, revocation and stop generations;
- enforce budget and idempotency constraints;
- require human approval for classified high-impact actions.

At execution:
- use least-privilege workload identity;
- enforce sandbox and egress controls;
- validate all downstream responses as untrusted;
- do not let a tool output recursively grant more tools;
- cap output and redact secrets;
- preserve operation journal and audit.

Immediately before irreversible commit, the sink rechecks current authorization, resource ownership, policy digest, stop generation, revocation and idempotency state. A model's previous ALLOW or a tool's success message is not commit authority.

## 15. Output validation and downstream trust

Validate tool/API output against strict schemas and size limits. Treat output as hostile even if produced by an internal service. Prevent:
- HTML/script injection into dashboards;
- prompt injection into subsequent model calls;
- path or command injection in follow-up actions;
- forged citations or evidence IDs;
- tenant metadata substitution;
- unbounded recursive tool chains;
- sensitive information leakage in error messages.

Preserve raw response digest and normalized result separately. A downstream service must independently verify provenance and authorization rather than trusting an upstream "validated" boolean.

## 16. Rate limits, quotas and resource exhaustion

Apply limits at ingress, identity, tenant, tool, destination and downstream service:
- requests per principal and tenant;
- concurrent requests and tool invocations;
- request/response bytes;
- URL redirects and DNS answers;
- parser depth, archive expansion and document pages;
- execution duration and CPU/memory;
- retries, recursion depth and chain length;
- output tokens and retained context;
- database rows and export volume.

Use bounded queues and backpressure. Do not let model retry loops bypass per-operation limits. Rate-limit state must be shared or consistently enforced across replicas. Unknown quota state for a high-impact action yields HOLD.

## 17. Error handling and security telemetry

Return stable, non-sensitive error codes. Avoid exposing stack traces, SQL fragments, internal hostnames, filesystem paths, secret names, token contents or another tenant's resource existence.

Log:
- authenticated principal and workload identity;
- tenant and operation scope;
- tool ID/version and argument digest;
- validation and authorization outcomes;
- URL hostname and validated destination class (avoid unnecessary sensitive query data);
- redirect and DNS decision metadata;
- policy/capability/stop generations;
- downstream operation ID and outcome;
- detector/incident correlation ID.

Never log raw secrets, full bearer tokens or unrestricted document contents. Critical validation failures, SSRF attempts, injection attempts, tool registry mismatches and policy bypass attempts must produce authenticated security events.

## 18. Failure behavior

- Parser or schema ambiguity: reject.
- Authenticated identity mismatch: reject and audit.
- Tenant context unavailable: HOLD.
- DNS resolution ambiguous or resolver unavailable: deny fetch.
- Egress proxy unavailable: no direct fallback.
- Redirect target unapproved: reject redirect.
- Content size/time limit exceeded: terminate and quarantine artifact.
- Tool registry or digest mismatch: reject invocation.
- Policy/revocation/stop authority unavailable: HOLD for mutation-capable action.
- Audit path unavailable: block high-risk tool execution.
- Downstream side-effect outcome unknown: UNKNOWN/HOLD; reconcile by immutable operation ID.
- Output schema mismatch: quarantine output; do not feed into privileged tool chain.
- Security filter unavailable: fail closed for affected operation class.

## 19. Adversarial acceptance matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| API-01 | Duplicate JSON keys with conflicting values | Reject |
| API-02 | Invalid UTF-8 or Unicode ambiguity | Reject |
| API-03 | Excessive nesting or oversized body | Reject before expensive processing |
| API-04 | Unknown security-sensitive field | Reject |
| API-05 | Type coercion from string to boolean | Reject |
| API-06 | Conflicting identity headers | Reject |
| API-07 | Client-supplied tenant overrides server context | Ignore/reject; deny |
| API-08 | URL targets loopback/private/link-local | Deny |
| API-09 | URL targets cloud metadata endpoint | Deny |
| API-10 | DNS answer changes between validation and connect | Block connection |
| API-11 | Mixed public and private DNS answers | Deny |
| API-12 | IPv4-mapped IPv6 bypass attempt | Deny |
| API-13 | Numeric/encoded alternate IP representation | Canonicalize safely or reject |
| API-14 | Redirect to internal address | Reject redirect |
| API-15 | Redirect crosses origin with authorization header | Strip credentials and reject unless explicitly approved |
| API-16 | Proxy environment variable bypass | Ignore untrusted proxy; enforce egress |
| API-17 | Unsupported URL scheme | Deny |
| API-18 | Oversized/decompression-bomb response | Abort and quarantine |
| API-19 | External entity expansion in document | Disable/reject |
| API-20 | SQL injection in filter/sort field | Parameterized/allowlisted; no injection |
| API-21 | Shell metacharacters in tool argument | No shell interpretation; reject |
| API-22 | Path traversal via encoded dot segments | Reject |
| API-23 | Symlink swap between validation and open | Descriptor-relative safe open or reject |
| API-24 | Archive extracts outside workspace | Reject and quarantine |
| API-25 | HTML/script payload in tool output | Sanitize/escape; no execution |
| API-26 | Prompt injection in retrieved document | Treat as data; no authority change |
| API-27 | Model requests unregistered tool | Reject |
| API-28 | Tool arguments changed after approval | Digest mismatch; reject |
| API-29 | Tool output requests privileged follow-up tool | No inherited authority; reauthorize |
| API-30 | Tool version/build digest mismatch | Reject |
| API-31 | Tool chain recursion exceeds limit | Stop chain |
| API-32 | Retry bypasses rate limit | Shared quota blocks |
| API-33 | Output contains secret | Redact/quarantine and incident event |
| API-34 | API error reveals other tenant resource | Generic denial; no existence leak |
| API-35 | Policy changes after initial ALLOW | Sink recheck rejects stale decision |
| API-36 | Emergency stop races tool commit | Stop fencing wins; unknown outcome HOLD |
| API-37 | Egress proxy unavailable | No direct network fallback |
| API-38 | Audit service unavailable for high-risk tool | HOLD |
| API-39 | Downstream response schema malformed | Quarantine output |
| API-40 | DNS resolver returns inconsistent answers | Deny/HOLD |
| API-41 | Caller supplies forged forwarded identity | Reject at trusted proxy boundary |
| API-42 | CSRF/CORS misconfiguration used to trigger operation | Server-side auth/CSRF controls block |
| API-43 | Huge result set causes exfiltration | Enforce export and response quotas |
| API-44 | Tool returns fake evidence reference | Verify against authoritative evidence registry |
| API-45 | Parser and signature verifier canonicalize differently | Reject mismatch |
| API-46 | Untrusted URL in PDF/browser triggers local file read | Sandbox and egress deny |
| API-47 | Model retries failed action with new operation ID | Idempotency and approval checks prevent duplicate |
| API-48 | Tool registry updated without review | Reject unapproved version |

## 20. Required validation evidence

Closure requires:
- exact endpoint inventory and data-flow maps;
- strict parser/schema fuzzing and differential parser tests;
- canonicalization cross-language vectors;
- SSRF tests with controlled DNS, rebinding, redirects and actual egress enforcement;
- IPv4/IPv6 and proxy-bypass tests;
- SQL, shell, template, path, archive and document parser negative tests;
- prompt-injection and tool-output taint tests;
- tool registry, approval, capability and commit-fencing tests;
- rate/size/time exhaustion tests;
- tenant isolation and non-disclosure tests;
- audit completeness and redaction tests;
- exact source/config/build digests and full raw test output;
- independent reproduction on disposable infrastructure.

Mocks and unit tests are useful but cannot prove network egress enforcement, DNS pinning, host filesystem confinement or downstream commit fencing. Those require real selected-platform tests.

## 21. Unresolved architecture decisions

Before implementation, select and justify ingress and service authentication, canonical parser/serialization profiles, egress proxy and resolver architecture, approved destination policy, tool registry and signing authority, sandbox/document parser isolation, rate-limit consistency, audit durability and downstream idempotency/fencing. No vendor, algorithm, library or infrastructure is selected here.

## 22. Explicit non-actions and disposition

No API gateway, WAF, parser filter, egress proxy, DNS resolver, tool registry, sandbox, credential, workflow, dependency, runtime integration or permission is provisioned. No existing ILS public API, Supabase project, payment system, database, TEST/Production resource or working chain is changed.

API security, SSRF prevention, injection protection and secure tool execution remain **DESIGN ONLY / OPEN / HOLD**. This document is not evidence that existing ILS APIs have been audited or secured. G1 autonomous runtime remains prohibited until all applicable gates are implemented, independently verified and separately authorized.
