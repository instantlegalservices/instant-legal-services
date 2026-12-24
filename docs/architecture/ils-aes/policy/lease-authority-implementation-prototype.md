# ILS-AES Lease Authority — Synthetic Prototype

Status: EXECUTABLE IN-MEMORY SEMANTIC PROTOTYPE — NOT A TRUSTED LEASE SERVICE

## Implemented contract

`lease-authority.cjs` provides a deterministic-testable in-memory authority with bounded serialized inputs, exact schemas, ALLOW-only issuance, a fixed operation allowlist, path-scope attenuation, task/hash/source/workspace ID and generation/worker/decision binding, maximum TTL, exclusive expiry, opaque random lease tokens, token digest verification, per-task monotonic fencing epochs, task revocation, kill-switch stop generation and bounded active lease capacity.

Verification takes its time from a separate authority-context fixture, not from the lease object. It checks the stored lease record and current process-local epoch/stop state before returning ALLOW. A caller cannot widen the lease by editing returned scope fields because the authority compares the token and checks the stored state.

## Critical limits

All identity, policy decision, clock and kill-switch context are synthetic caller-provided fixtures. State is process-local and disappears on restart. This is not a durable queue lease, authenticated worker identity, globally linearizable fencing authority, trusted clock, distributed kill switch or commit-time sink enforcement. The in-memory implementation MUST NOT authorize real ILS mutations or production actions.

## Required real-runtime work

Select and independently review a durable transactional store and trusted time/identity authorities; serialize lease issuance, renewal, revocation and sink commit with monotonic fencing; prove stale-worker rejection across process restart/failover and response loss; enforce the predicate at the downstream side-effect commit point; preserve stop state across restore; independently reproduce the race/fault tests.


## Workspace-generation binding hardening

Lease issuance now requires a positive `workspace_generation`, persists it in the private lease record and returns it as signed-by-authority state (the token still authenticates the stored record, not caller edits). Verification rejects missing, altered or stale generation values. The fenced workspace sink additionally requires the lease generation to equal the immutable workspace snapshot generation before it delegates a mutation. This closes the earlier synthetic prototype's cross-generation reuse gap; it does not make the process-local authority durable or authenticated.
