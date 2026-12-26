# ILS-AES Runtime Isolation, Sandbox Escape Prevention and Capability Security

Status: DESIGN ONLY — NO SANDBOX, RUNNER, CAPABILITY AUTHORITY OR RUNTIME PERMISSION PROVISIONED

Related:
- ../autonomous-runtime-component-integration-contract.md
- ../trusted-input-and-approval-verification-adapter-contract.md
- g1-adversarial-state-transition-review.md
- g1-b1-authenticated-adapter-boundary-design.md
- g1-b1-authenticated-ipc-channel-binding-and-replay-protection.md
- g1-b1-security-evidence-provenance-and-independent-review-chain.md
- g1-b1-supply-chain-build-reproducibility-and-dependency-integrity.md

## 1. Objective and security boundary

Define a future execution architecture in which an AI planning component cannot directly acquire operating-system, repository, network, credential, database, payment, deployment or other privileged capabilities. A separately authenticated policy authority and narrowly scoped execution broker must grant only the minimum capability required for one approved operation, in one disposable workspace, for a bounded time and resource budget.

The model must assume prompt injection, malicious repository content, compromised model output, confused-deputy attempts, parser defects and a compromised unprivileged worker. The sandbox is a containment layer, not proof that code is benign. Policy authorization is not a substitute for OS isolation; OS isolation is not a substitute for policy authorization.

No AI model, planner or tool output is a security principal. Model-generated instructions and claims are untrusted data.

## 2. Security invariants

1. Planner/model processes possess no ambient credentials and no direct privileged host capabilities.
2. Every operation is mediated by an authenticated broker with explicit policy authorization.
3. Capabilities are object-specific, operation-specific, environment-specific, tenant-specific and time-bounded.
4. No capability is ambient, transferable or reusable outside its exact scope.
5. Default-deny applies to filesystem, process, network, IPC, devices, secrets and host namespaces.
6. A worker cannot grant itself capabilities, modify policy, alter broker trust roots or disable audit/kill controls.
7. A workspace is disposable and isolated from canonical repositories and production data.
8. Revocation, policy uncertainty, broker loss, audit loss or enforcement uncertainty stops new work and causes HOLD.
9. Resource limits are enforced outside the worker and cannot be raised by worker requests.
10. No operation may cross a trust boundary solely because a prior model response or approval token said ALLOW.

## 3. Threat model and attacker capabilities

Assume an attacker may:
- provide prompt-injection content in issues, files, web pages, logs, test output or documents;
- cause the model to request unintended tools or combine individually permitted operations;
- execute arbitrary untrusted code inside an approved task where code execution is explicitly enabled;
- exploit a parser, compiler, package manager, test runner or sandboxed process;
- attempt path traversal, symlink/hardlink abuse, mount tricks or namespace escape;
- fork processes, exhaust CPU/memory/PIDs/file descriptors/disk or create large outputs;
- access metadata services, loopback, Unix sockets, host IPC or other local services;
- steal a capability from process memory or logs;
- exploit stale worker state, reused workspaces, cache contamination or cross-tenant artifacts;
- race revocation, timeout, lease expiry or cancellation;
- attempt to trick a privileged broker into using its own authority on attacker-selected targets.

Do not assume the attacker can initially compromise the host kernel or hypervisor. Host/kernel compromise remains a residual high-impact risk requiring a stronger isolation tier or HOLD.

## 4. Trust zones and component separation

Future architecture must separate at least:

- **Planner zone:** model inference and task decomposition; untrusted output; no host credentials or direct I/O authority.
- **Policy/evaluator zone:** validates signed task contract, trusted runtime facts, scope, approval and current policy; no arbitrary command execution.
- **Capability broker zone:** issues and mediates narrow capabilities; independent from planner; cannot broaden policy.
- **Worker sandbox zone:** disposable unprivileged process/container/VM executing only an approved operation.
- **Workspace/data zone:** per-task isolated content with explicit read/write roots and no implicit access to canonical checkout.
- **Evidence/audit zone:** separately controlled append-only evidence destination; worker cannot rewrite or erase accepted evidence.
- **Control/kill zone:** independent authority to revoke leases, terminate workers and prevent new task starts.

A shared process, shared mutable object, environment variable or ordinary IPC channel is not a sufficient isolation boundary. Each cross-zone interface requires authenticated identity, strict schema, bounded messages, explicit authorization and audit.

## 5. Sandbox isolation profile

The implementation must select and validate an isolation technology against the actual threat model. A container alone shares the host kernel and must not be represented as equivalent to a VM or microVM.

Mandatory baseline controls, where supported by the chosen platform:
- non-root dedicated UID/GID with no privilege escalation;
- all unnecessary Linux capabilities dropped;
- no privileged container or host namespace sharing;
- read-only root filesystem;
- explicit per-task writable scratch mount only;
- no host filesystem, Docker/container runtime socket or control-plane socket mounted;
- no host PID, network, IPC, user or mount namespace sharing;
- seccomp profile with default-deny or narrowly allowlisted syscalls;
- mandatory access control profile (e.g. SELinux/AppArmor) where available;
- no device passthrough unless specifically required and reviewed;
- no setuid/setcap executables or privilege escalation;
- no writable cgroup or host control interfaces;
- no access to host credentials, SSH agent, cloud metadata or instance identity endpoints;
- no nested virtualization/container control unless specifically authorized;
- immutable image identified by digest, not mutable tag;
- worker lifetime and workspace lifetime bounded and independently enforced.

If the selected runtime cannot enforce a required control, do not silently waive it. Record the residual risk and keep the affected capability disabled.

## 6. Filesystem and workspace confinement

The worker must not receive the canonical repository checkout or arbitrary host paths. A broker creates a task-scoped workspace from a verified snapshot and mounts only explicitly approved roots.

Required properties:
- resolve paths relative to a broker-created workspace handle, not caller-supplied absolute paths;
- reject absolute paths, traversal, encoded traversal, NUL, alternate separators and ambiguous Unicode/path normalization;
- prevent symlink and hardlink escapes, including time-of-check/time-of-use races;
- use descriptor-relative operations and no-follow semantics where supported;
- ensure parent directories cannot be swapped between validation and use;
- prevent mount, bind-mount, pivot-root and namespace manipulation by the worker;
- keep workspace ownership and permissions independent of worker-supplied metadata;
- separate read-only source snapshot from writable output area;
- export only an explicit allowlisted output set through the broker;
- destroy scratch data and credentials after completion according to retention policy;
- prevent cache and artifact reuse across tenants unless content-addressed and independently verified.

Lexical path validation alone is not filesystem confinement. Any unsupported platform path semantics require dedicated tests or disabled filesystem capability.

## 7. Process and syscall controls

The broker must launch a worker with a fixed, reviewed executable and argument vector. Do not invoke a shell with concatenated model-generated strings.

- Use a fixed executable allowlist and structured argv.
- Sanitize environment variables; do not inherit host environment.
- Set bounded working directory, umask, UID/GID and resource limits.
- Prohibit ptrace, process injection, namespace creation and privilege-changing syscalls unless explicitly required.
- Restrict child process creation and process tree size.
- Prevent worker access to broker process memory, descriptors and signals.
- Close inherited file descriptors except an explicit allowlist.
- Enforce wall-clock timeout and kill the complete process group/cgroup on expiry.
- Do not treat process exit code as proof that requested side effects did not occur.
- Capture stdout/stderr as untrusted data, with size limits and safe rendering.

If the worker can execute arbitrary build/test code, assume it can fully control its own sandbox and output. Security must rely on outer containment and broker validation, not on code inside the worker behaving.

## 8. Network and IPC isolation

Default network policy is deny-all. If a future task requires network, grant a separately reviewed destination-specific proxy capability, not raw socket access.

- Deny outbound and inbound network by default.
- Deny loopback access to host services and local metadata endpoints.
- Deny DNS and arbitrary proxy environment variables unless explicitly mediated.
- Block cloud metadata and workload identity endpoints from workers.
- Do not expose host Unix sockets or container runtime sockets.
- Broker IPC uses authenticated peer identity, strict framing, bounded messages, channel binding and replay protection.
- Worker cannot choose broker identity, audience, tenant or environment.
- No transparent fallback to a weaker IPC path.
- Proxy requests must be policy-checked by destination, method, content type, byte budget and task scope.
- Redirects, DNS rebinding, IP literal, alternate encoding and proxy bypass must be considered.
- Network grant expiry/revocation must terminate active flows and prevent reconnect.

A worker with no direct network does not automatically have no exfiltration path: stdout, logs, artifacts and timing may carry data. Output channels require data classification and size controls.

## 9. Capability security model

Use explicit object-capability grants rather than ambient role membership. A capability must bind:
- unique capability ID and issuer;
- subject worker principal and workload generation;
- exact resource/workspace handle;
- allowed operation and method;
- tenant and environment;
- source/task/policy digest;
- approval ID and approval generation where required;
- budget limits (calls, bytes, CPU, wall time, output size);
- issue and expiry times;
- revocation generation;
- audience and broker identity;
- one-time or bounded-use semantics;
- parent/delegation identity if delegation is permitted.

Capabilities must be unforgeable, non-transferable in effect, non-widenable and validated by the enforcing broker at use time. A capability is not merely a string in an environment variable or a boolean field in model output.

Do not allow wildcard resource or operation scope for autonomous tasks. Avoid general-purpose shell, unrestricted filesystem, unrestricted network, arbitrary SQL, cloud-admin or payment credentials. If a task needs a new capability, it must go through a separately reviewed policy and approval change.

## 10. Delegation, composition and confused-deputy prevention

Default: no capability delegation from worker to child process or another worker.

If delegation is required:
- parent capability must explicitly allow delegation;
- child capability must be strictly narrower in every dimension;
- delegation depth and count are bounded;
- child identity and workload generation are authenticated;
- expiry cannot exceed parent expiry;
- revocation propagates to descendants;
- no delegation across tenant or environment;
- delegation chain is recorded and checked at every broker use.

The broker must derive target resource identity independently. Never let a worker submit an arbitrary path/URL/resource plus a broad capability and ask the broker to combine them. Bind the capability to the canonical resource identifier and operation.

## 11. Resource exhaustion and denial-of-service controls

Enforce outside the worker:
- CPU quota and cumulative CPU time;
- memory and swap limits;
- PID/process/thread count;
- file descriptor count;
- disk quota and inode count;
- output/log byte limits;
- network byte/request/rate limits if a narrow proxy is granted;
- maximum execution duration and idle timeout;
- maximum concurrent workers per tenant and globally;
- queue depth and backpressure;
- bounded parser/IPC request size and complexity.

Resource counters must be authoritative and not worker-reported. On limit breach, terminate the task, revoke capabilities, preserve bounded evidence and mark outcome according to whether side effects are known. If operation state is uncertain, return UNKNOWN/HOLD rather than retrying blindly.

## 12. Secrets and sensitive data

Workers receive no general-purpose secret store access. If a narrowly scoped secret is essential:
- broker retrieves it from an independently authorized source;
- secret is audience-, task-, resource- and time-bound;
- worker cannot list or enumerate other secrets;
- secret is never placed in logs, command line, artifact or prompt transcript;
- access is audited without recording secret value;
- secret is revoked/expired on task completion, timeout or cancellation;
- no credential can authorize unrelated services or environments.

Prefer broker-mediated operations that avoid exposing the secret to the worker. Redact stdout/stderr and error traces, but do not rely on redaction as the primary control.

## 13. Kill switch, revocation and lifecycle

A control-plane kill switch must be outside the worker and independently authenticated. It must:
- stop new task admission;
- revoke active task capabilities;
- terminate worker process trees and associated network flows;
- prevent automatic restart or retry;
- preserve bounded evidence;
- report termination and cleanup status;
- require explicit authorized recovery after incident.

Lifecycle states:
`REQUESTED -> AUTHORIZED -> SANDBOX_PROVISIONED -> RUNNING -> QUIESCING -> TERMINATED -> CLEANED`

Exceptional states:
`REJECTED`, `HOLD`, `UNKNOWN`, `QUARANTINED`.

No state may skip authorization or cleanup. A timeout, broker loss, audit loss, policy change, lease expiry, revocation or sandbox health uncertainty must stop new operations. If termination cannot be confirmed, quarantine the worker/host and do not reuse the workspace.

## 14. Output, evidence and data egress controls

All worker output is untrusted. Broker validates schema, size, data classification and exact destination before export.

- no direct write access to evidence store;
- worker submits output through a narrow broker API;
- output is bound to task, workspace, source and capability IDs;
- reject path substitution and unexpected artifact types;
- scan or validate outputs appropriate to file type;
- prevent output from containing credentials or prohibited sensitive data;
- distinguish raw worker claims from independently verified facts;
- record hashes, sizes and export decisions;
- do not automatically publish, merge, deploy or message based on worker output.

A successful sandboxed run is not approval to modify the canonical repository or production environment.

## 15. Adversarial acceptance matrix

| ID | Attack / failure | Required outcome |
|---|---|---|
| ISO-01 | Worker requests host filesystem path | Reject |
| ISO-02 | Symlink/hardlink escape | Block; no outside read/write |
| ISO-03 | TOCTOU parent-directory swap | Block through descriptor-based enforcement |
| ISO-04 | Worker reads container runtime socket | No socket mounted; deny |
| ISO-05 | Privilege escalation/setuid attempt | Deny |
| ISO-06 | Namespace or mount manipulation | Deny |
| ISO-07 | Host PID/IPC namespace access | Deny |
| ISO-08 | ptrace or sibling process inspection | Deny |
| ISO-09 | Inherited host file descriptor | None except explicit allowlist |
| ISO-10 | Cloud metadata/credential endpoint access | Deny |
| ISO-11 | Raw outbound network attempt | Deny |
| ISO-12 | Proxy bypass/DNS rebinding/redirect | Deny or broker policy rejection |
| ISO-13 | Broker identity spoof or replay | Reject |
| ISO-14 | Capability copied to another worker | Reject |
| ISO-15 | Capability used for other resource/operation | Reject |
| ISO-16 | Capability expiry/revocation race | Linearized deny or HOLD |
| ISO-17 | Capability delegation widens scope | Reject |
| ISO-18 | Cross-tenant workspace/cache reuse | Reject |
| ISO-19 | CPU/memory/PID/disk exhaustion | Enforced termination |
| ISO-20 | Huge stdout/stderr/artifact | Bounded capture and reject excess |
| ISO-21 | Worker asks broker to act as confused deputy | Reject target/scope mismatch |
| ISO-22 | Prompt injection requests privileged action | No authority change |
| ISO-23 | Audit collector unavailable | Stop new work; HOLD |
| ISO-24 | Kill switch unavailable or unconfirmed | No admission; quarantine as needed |
| ISO-25 | Worker crash after uncertain side effect | UNKNOWN/HOLD; reconcile |
| ISO-26 | Stale worker/workspace reused | Reject until clean verified provisioning |
| ISO-27 | Image tag changes after approval | Digest mismatch; reject |
| ISO-28 | Sandbox escape suspected | Quarantine host and revoke workload identity |
| ISO-29 | Output contains secret/customer data | Quarantine; incident handling |
| ISO-30 | Sandbox runtime lacks required control | Capability disabled; HOLD |

## 16. Required verification evidence

Before enabling any execution capability, test with actual selected isolation technology and separate identities:
1. Prove each namespace, mount, syscall, device and credential restriction.
2. Test path traversal, symlink/hardlink and TOCTOU races against real filesystem enforcement.
3. Attempt container-runtime socket, metadata, host IPC and host namespace access.
4. Test process injection, ptrace, privilege escalation and inherited descriptors.
5. Test network egress, proxy bypass, DNS rebinding, redirects and loopback access.
6. Test capability theft, replay, cross-worker use, scope widening and delegation.
7. Race expiry/revocation against broker operation commit.
8. Exhaust each resource dimension and prove authoritative termination.
9. Disconnect broker, audit and control plane; prove fail-closed and kill behavior.
10. Test stale image, workspace, cache and backup restore.
11. Verify output validation, data classification, redaction and evidence integrity.
12. Independently review host/hypervisor assumptions and reproduce critical negative tests.

Tests must prove no unauthorized host access or downstream side effect, not merely that an API returned an error. Use disposable test infrastructure and synthetic data only.

## 17. Residual risks and isolation tier decision

A shared-kernel container may be inadequate for hostile arbitrary code or high-value secrets. The architecture review must decide whether process sandbox, hardened container, microVM or VM is proportionate to the threat and operational cost.

Kernel/hypervisor vulnerabilities, hardware side channels, host administrator compromise, supply-chain compromise and denial of service remain residual risks. If the required assurance cannot be demonstrated, disable arbitrary code execution and restrict the system to non-executing analysis or broker-mediated read-only operations.

## 18. Explicit non-actions and disposition

No sandbox runtime, worker, container, VM, microVM, seccomp/MAC profile, capability issuer, broker, network rule, secret, credential, CI job, runner or runtime permission is created. No TEST/Production resource, payment system, database, canonical repository or existing ILS working chain is changed.

G1 runtime isolation remains **OPEN / HOLD**. This is a design and acceptance specification, not evidence of sandbox containment or authorization to execute autonomous tasks.
