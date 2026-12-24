# ILS-AES Workspace Adapter — Executable In-Memory Prototype

Status: EXECUTABLE SYNTHETIC ADAPTER — NOT A HOST SANDBOX OR TRUSTED TOOL GATEWAY

## Implemented

`workspace-adapter.cjs` constructs an in-memory file map from a bounded, duplicate-key-safe JSON fixture. It never imports or invokes host filesystem, shell, process-spawn, network, GitHub, Supabase, payment or model-provider APIs.

Operations are restricted to `read`, `create_file` and `update_file`. Each request and caller-supplied capability is independently parsed from serialized JSON and checked for exact fields, workspace/generation/task/source binding, active lease flag, kill-switch flag, canonical UTC expiry, operation allowlist and path-scope attenuation.

Path checks reject absolute paths, traversal, backslashes, percent-encoding, colons, NUL, invalid segments, reserved Windows names, trailing dot/space and excessive depth. Deny roots override allowed roots. Synthetic symlink mappings are resolved before final path authorization; loops/depth overflow and targets outside the capability are denied.

File count, total UTF-8 bytes, operation payload size, input size, idempotency records and audit events are bounded. Create cannot overwrite; update cannot create. Same idempotency key plus same operation/capability scope replays the prior result; changed reuse is rejected. Capacity exhaustion fails closed rather than evicting idempotency evidence.

## Trust boundary and non-goals

The supplied capability is a test fixture, not an authenticated lease. A caller can forge its fields. This module does not authenticate workload identity, issue/revoke leases, verify a trusted clock, persist state, protect against host compromise, provide OS/container isolation, or atomically couple authorization with an external side effect. The in-memory workspace is not a production sandbox and MUST NOT be connected to real repository files or external services.

A future Tool Gateway must obtain authenticated capability bytes from a separate authority, revalidate current policy/approval/lease/kill-switch state at the operation commit point, persist an authoritative operation journal, and use a downstream sink that enforces fencing and idempotency. Otherwise mutation operations remain excluded from autonomous execution.

## Test coverage

`workspace-adapter.test.cjs` covers path traversal and reserved names, read/create/update, identity and source drift, inactive/expired/kill-switched capability, operation denial, path widening, denied roots, symlink escape and loops, idempotent replay/conflict, file/byte quotas, create/update semantics, duplicate JSON keys, malformed inputs and workspace destruction.

The offline workflow includes the workspace adapter suite. A green run proves only this synthetic in-memory contract at the exact tested commit.
