# ILS-AES Path Canonicalization and Workspace Containment Contract

Status: DESIGN CONTRACT — NOT IMPLEMENTED OR RUNTIME VERIFIED
Related PR: #472
Scope: synthetic-only disposable workspace design
Security objective: every path is converted into one unambiguous workspace-relative identity before authorization, access, evidence collection or audit recording.

## 1. Trust boundary and fail-closed rule

All path strings from task contracts, model output, repository files, issue text, patches, tool arguments and evidence metadata are untrusted. Schema pattern checks are only an early filter; they do not establish containment or authorization.

A dedicated path resolver must run before any filesystem-like operation. It returns either a canonical workspace-relative path plus verified identity, or a stable DENY/HOLD reason. On ambiguity, decoding error, resolver failure, race, missing workspace identity or unverifiable filesystem state, reject the operation and perform no read or write.

The policy evaluator remains pure and does not access the filesystem. A trusted workspace adapter performs resolution and containment checks; the policy decision must bind to the resulting canonical path set.

## 2. Accepted input profile

For the initial synthetic prototype, use a deliberately narrow path grammar:
- relative paths only;
- UTF-8 input with strict decoding;
- / as the only accepted input separator;
- ASCII letters, digits, period, underscore, hyphen and forward slash only;
- no empty segments, no leading/trailing slash, no repeated slash;
- no . or .. segments;
- no trailing period or space in any segment;
- no reserved Windows device-name segments (case-insensitive, including extensions);
- bounded total path length and bounded segment length, as configured by policy.

Reject rather than normalize alternate separator spellings, Unicode lookalikes, compatibility characters, percent-encoded forms, URL escapes or ambiguous Unicode normalization. This intentionally narrow profile avoids cross-platform equivalence ambiguity in the first prototype. If broader Unicode filenames are ever required, they need a separately versioned policy and test set.

## 3. Mandatory rejection cases

Reject all of the following before path matching or filesystem access:
- POSIX absolute paths and root-relative paths;
- Windows drive-qualified, drive-relative and device paths;
- UNC and extended-length paths;
- backslash separators and mixed separators;
- . / .. traversal segments, including encoded or alternate representations;
- NUL, C0/C1 controls, DEL, bidi controls, zero-width and other prohibited format characters;
- invalid UTF-8, overlong encodings, surrogate encodings and malformed byte sequences;
- percent-encoded or multiply encoded separators/traversal;
- Unicode slash/backslash lookalikes and normalization/case-fold collisions;
- empty segments, repeated separators, trailing separators;
- reserved device names, trailing dots/spaces and alternate data stream syntax;
- paths exceeding configured length or depth;
- path strings that change after validation or cannot be bound to immutable input bytes.

Do not decode percent-encoded input as a convenience. Reject any percent sign in the initial path profile.

## 4. Canonicalization and authorization sequence

The trusted resolver must execute this sequence:

1. Enforce raw byte and character limits before parsing.
2. Strictly decode UTF-8 once; reject invalid sequences and prohibited code points.
3. Validate the narrow accepted grammar; do not repair or silently rewrite invalid input.
4. Split into segments and reject empty, dot, dot-dot, reserved or prohibited segments.
5. Produce a canonical forward-slash-separated relative path from the validated segments.
6. Resolve the candidate beneath the trusted workspace root using a platform-safe directory-handle-based approach where available; avoid string concatenation as a containment check.
7. Verify the resolved object remains beneath the workspace root and that no symlink, junction, mount or reparse-point traversal escapes the root.
8. Bind the result to workspace identity, root identity, object identity and resolver policy version.
9. Apply deny rules first, then segment-aware allow rules against canonical path segments.
10. Re-check containment at operation time to mitigate time-of-check/time-of-use races.
11. Record only the canonical relative path and stable reason code in sanitized audit evidence.

If the platform cannot provide reliable containment or race-resistant resolution, the workspace adapter must not perform filesystem operations; use a purely in-memory map for the synthetic prototype.

## 5. Symlink, junction and race policy

The initial prototype should prohibit symlinks, hard links, junctions, mount points and reparse points in the workspace tree. It must reject any path component that resolves through such an indirection unless a later security-reviewed design explicitly supports it.

Do not rely on a one-time realpath or string-prefix test. Resolve and operate relative to a trusted root handle (or equivalent capability-safe primitive), reject links at each component, and verify the opened object identity. Revalidate immediately before mutation. If the runtime/platform cannot guarantee these properties, disable filesystem-backed operations.

A workspace must be freshly created, uniquely identified, private to one task, and destroyed/quarantined after completion or containment failure. No canonical repository path may be mounted into the initial prototype.

## 6. Allow/deny matching semantics

- Deny rules take precedence over all allow rules.
- Matching is performed on canonical path segments, not raw strings.
- Exact path match and directory-prefix match are distinct policy rule types.
- A directory prefix matches only a complete segment boundary; src/app must not match src/application.
- Case sensitivity is fixed by the workspace policy and must not be inferred from host defaults.
- Case-fold or normalization collisions are rejected, not resolved by choosing one file.
- A path not explicitly covered by an allow rule is denied.
- A path may not be authorized by a model-provided path alias or a second spelling of the same object.

## 7. Hash and evidence binding

For every accepted path operation, record:
- task ID and task-contract hash;
- workspace ID and root identity;
- resolver policy/version;
- canonical relative path;
- operation;
- pre-operation object identity and content hash where applicable;
- post-operation content hash for simulated writes;
- trusted timestamp and stable decision reason.

Evidence must never include raw secrets or customer/legal matter data. Path names themselves may be sensitive; the initial synthetic prototype uses synthetic names only.

## 8. Required test matrix

### Positive cases
1. src/module/file.ts accepted under a matching explicit allow rule.
2. Exact allowed file accepted.
3. Directory prefix matches a complete segment boundary.
4. Deny rule overrides an overlapping allow rule.
5. Canonical path remains stable across repeated resolution under the same policy.

### Negative lexical cases
6. /etc/passwd and root-relative path rejected.
7. Windows drive-qualified, drive-relative, UNC, device and extended-length paths rejected.
8. Backslash and mixed separators rejected.
9. Parent/current-directory traversal, repeated slash and trailing slash rejected.
10. Percent-encoded, double-encoded and Unicode-lookalike separators rejected.
11. Invalid UTF-8, NUL, control, bidi and prohibited zero-width characters rejected.
12. Reserved device names, trailing dot/space, colon/ADS syntax rejected.
13. Overlong path, overlong segment and excessive depth rejected.
14. Case-fold and normalization collisions rejected.

### Negative filesystem and authorization cases
15. Symlink inside workspace pointing outside rejected.
16. Symlink chain escaping root rejected.
17. Junction/reparse point/mount escape rejected.
18. Workspace root replaced after validation rejected.
19. TOCTOU swap between validation and operation rejected.
20. Hard-link alias to an out-of-scope object rejected or filesystem mode disabled.
21. Path prefix collision (src/app versus src/application) does not grant access.
22. Denied path remains denied despite matching allow prefix.
23. Unlisted path rejected.
24. Missing or stale workspace identity returns HOLD.
25. Resolver error, unsupported platform or unverifiable containment returns HOLD with zero side effects.

Each test must assert stable reason code, zero unauthorized reads/writes, no partial operation and deterministic replay. Run tests without network or real credentials.

## 9. Initial prototype constraints

The initial prototype should use an in-memory virtual filesystem only. It must not open real files, access the canonical repository, mount host directories, follow links, invoke shell commands or connect to remote storage. Filesystem-backed disposable workspaces are a later gate requiring independent platform-specific review.

## 10. Gate and non-action status

This is a design contract only. No path resolver, filesystem adapter, runtime, dependency, workflow, runner, credential or infrastructure is implemented here. No TEST/Production access, canonical repository write, PR automation, merge or deployment is authorized.

F-05 remains design-specified but NOT IMPLEMENTED / NOT VERIFIED until the exact positive and negative tests pass in an approved isolated prototype.
