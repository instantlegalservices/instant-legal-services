'use strict';

// Offline synthetic adapter primitives. No I/O, key loading, network, clock,
// replay store, identity provider, or authorization side effects are provided.
const crypto = require('node:crypto');
const { types: utilTypes } = require('node:util');

const APPROVAL_PURPOSE = 'ils-aes-human-approval';
const POLICY_PURPOSE = 'ils-aes-policy-signing';
const SIGNATURE_ALGORITHM = 'Ed25519';
// Module-private provenance marker: callers cannot forge a verified result by
// constructing an object with matching public fields. Still test-only because
// the key registry and identity mapping are supplied by the caller.
const verifiedApprovalAttestations = new WeakSet();
const verifiedPolicyAttestations = new WeakSet();
// Descriptor reads reject accessors and Proxy-backed records without invoking
// attacker-controlled getters or traps. Registry contents remain trusted config.
function readOwnDataRecord(record, fields) {
  if (!record || typeof record !== 'object' || Array.isArray(record) || utilTypes.isProxy(record)) return null;
  const values = Object.create(null);
  for (const field of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(record, field);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) return null;
    values[field] = descriptor.value;
  }
  return values;
}


function assertValidUnicode(value) {
  for (let i = 0; i < value.length; i += 1) {
    const n = value.charCodeAt(i);
    if (n >= 0xd800 && n <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) throw new Error('INVALID_UNICODE');
      i += 1;
    } else if (n >= 0xdc00 && n <= 0xdfff) {
      throw new Error('INVALID_UNICODE');
    }
  }
}

function parseJsonNoDuplicateKeys(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source, 'utf8') > 1024 * 1024) {
    throw new Error('INVALID_JSON_INPUT');
  }
  let i = 0;
  let nodes = 0;
  const ws = () => { while (i < source.length && /[\u0009\u000a\u000d\u0020]/.test(source[i])) i += 1; };
  const string = () => {
    const start = i;
    if (source[i] !== '"') throw new Error('INVALID_JSON_STRING');
    i += 1;
    while (i < source.length) {
      const ch = source[i];
      if (ch === '"') {
        i += 1;
        const value = JSON.parse(source.slice(start, i));
        assertValidUnicode(value);
        return value;
      }
      if (ch === '\\') {
        i += 1;
        if (i >= source.length) throw new Error('INVALID_JSON_ESCAPE');
        if (source[i] === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(source.slice(i + 1, i + 5))) throw new Error('INVALID_JSON_ESCAPE');
          i += 5;
          continue;
        }
        if (!/["\\/bfnrt]/.test(source[i])) throw new Error('INVALID_JSON_ESCAPE');
        i += 1;
        continue;
      }
      if (source.charCodeAt(i) < 0x20) throw new Error('INVALID_JSON_STRING');
      i += 1;
    }
    throw new Error('UNTERMINATED_JSON_STRING');
  };
  const value = depth => {
    if (depth > 64) throw new Error('JSON_DEPTH_EXCEEDED');
    nodes += 1;
    if (nodes > 100000) throw new Error('JSON_NODE_LIMIT_EXCEEDED');
    ws();
    const ch = source[i];
    if (ch === '"') return string();
    if (ch === '{') {
      i += 1; ws();
      const out = Object.create(null);
      const seen = new Set();
      if (source[i] === '}') { i += 1; return out; }
      while (true) {
        ws();
        const key = string();
        if (seen.has(key)) throw new Error('DUPLICATE_JSON_KEY');
        seen.add(key);
        ws();
        if (source[i++] !== ':') throw new Error('INVALID_JSON_OBJECT');
        out[key] = value(depth + 1);
        ws();
        const sep = source[i++];
        if (sep === '}') return out;
        if (sep !== ',') throw new Error('INVALID_JSON_OBJECT');
      }
    }
    if (ch === '[') {
      i += 1; ws();
      const out = [];
      if (source[i] === ']') { i += 1; return out; }
      while (true) {
        out.push(value(depth + 1));
        ws();
        const sep = source[i++];
        if (sep === ']') return out;
        if (sep !== ',') throw new Error('INVALID_JSON_ARRAY');
      }
    }
    for (const [literal, result] of [['true', true], ['false', false], ['null', null]]) {
      if (source.startsWith(literal, i)) { i += literal.length; return result; }
    }
    const match = source.slice(i).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
    if (!match) throw new Error('INVALID_JSON_VALUE');
    i += match[0].length;
    const n = Number(match[0]);
    if (!Number.isFinite(n)) throw new Error('INVALID_JSON_NUMBER');
    return n;
  };
  const result = value(0);
  ws();
  if (i !== source.length) throw new Error('TRAILING_JSON_CONTENT');
  return result;
}

function canonicalize(value, depth = 0, ancestors = new Set(), budget = { nodes: 0, bytes: 0 }) {
  if (depth > 64) throw new Error('JSON_DEPTH_EXCEEDED');
  budget.nodes += 1;
  if (budget.nodes > 100000) throw new Error('JSON_NODE_LIMIT_EXCEEDED');
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    if (typeof value === 'string') {
      assertValidUnicode(value);
      budget.bytes += Buffer.byteLength(JSON.stringify(value), 'utf8');
      if (budget.bytes > 4 * 1024 * 1024) throw new Error('JSON_SIZE_LIMIT_EXCEEDED');
    }
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('NON_FINITE_NUMBER');
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (!value || typeof value !== 'object') throw new Error('UNSUPPORTED_JSON_VALUE');
  // Reject proxies before reflective operations: ownKeys, prototype and
  // descriptor inspection can execute attacker-controlled Proxy traps.
  if (utilTypes.isProxy(value)) throw new Error('PROXY_JSON_VALUE');
  if (ancestors.has(value)) throw new Error('CYCLIC_JSON_VALUE');
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      const keys = Reflect.ownKeys(value);
      if (keys.length > 100000) throw new Error('JSON_COLLECTION_LIMIT_EXCEEDED');
      if (keys.some(key => typeof key !== 'string' || (key !== 'length' && !/^(0|[1-9]\d*)$/.test(key)))) {
        throw new Error('NON_JSON_ARRAY_PROPERTY');
      }
      const lengthDescriptor = Object.getOwnPropertyDescriptor(value, 'length');
      if (!lengthDescriptor || !Object.hasOwn(lengthDescriptor, 'value') ||
          !Number.isSafeInteger(lengthDescriptor.value) || lengthDescriptor.value < 0) {
        throw new Error('INVALID_JSON_ARRAY');
      }
      const parts = [];
      for (let index = 0; index < lengthDescriptor.value; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (!descriptor || !Object.hasOwn(descriptor, 'value') || !descriptor.enumerable) {
          throw new Error('INVALID_JSON_ARRAY');
        }
        parts.push(canonicalize(descriptor.value, depth + 1, ancestors, budget));
      }
      return '[' + parts.join(',') + ']';
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw new Error('NON_PLAIN_JSON_OBJECT');
    const keys = Reflect.ownKeys(value);
    if (keys.length > 100000) throw new Error('JSON_COLLECTION_LIMIT_EXCEEDED');
    if (keys.some(key => typeof key !== 'string')) throw new Error('NON_JSON_OBJECT_PROPERTY');
    keys.sort();
    const parts = [];
    for (const key of keys) {
      assertValidUnicode(key);
      budget.bytes += Buffer.byteLength(JSON.stringify(key), 'utf8');
      if (budget.bytes > 4 * 1024 * 1024) throw new Error('JSON_SIZE_LIMIT_EXCEEDED');
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !Object.hasOwn(descriptor, 'value') || !descriptor.enumerable) {
        throw new Error('NON_JSON_OBJECT_PROPERTY');
      }
      parts.push(JSON.stringify(key) + ':' + canonicalize(descriptor.value, depth + 1, ancestors, budget));
    }
    return '{' + parts.join(',') + '}';
  } finally {
    ancestors.delete(value);
  }
}

function snapshotJsonInput(value, errorCode) {
  try {
    return parseJsonNoDuplicateKeys(canonicalize(value));
  } catch {
    throw new Error(errorCode);
  }
}

function canonicalTaskDigest(task) {
  const bytes = Buffer.from(canonicalize(task), 'utf8');
  return crypto.createHash('sha256').update(bytes).digest('hex');
}


function policyDigest(policy) {
  return crypto.createHash('sha256').update(Buffer.from(canonicalize(policy), 'utf8')).digest('hex');
}

function verifyPolicyBundle(source, context, keyRegistry) {
  const hold = reason => Object.freeze({ verified: false, reason });
  try {
    if (typeof source !== 'string' || !context || typeof context !== 'object' ||
        Array.isArray(context) || utilTypes.isProxy(context) ||
        !keyRegistry || typeof keyRegistry !== 'object' ||
        Array.isArray(keyRegistry) || utilTypes.isProxy(keyRegistry)) return hold('POLICY_INPUT_INVALID');
    context = parseJsonNoDuplicateKeys(canonicalize(context));
    const bundle = parseJsonNoDuplicateKeys(source);
    if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle) ||
        !bundle.policy || typeof bundle.policy !== 'object' || Array.isArray(bundle.policy)) {
      return hold('POLICY_BUNDLE_INVALID');
    }
    const required = ['policy_id', 'policy_version', 'policy_sequence', 'policy_sha256', 'key_id',
      'algorithm', 'issued_at', 'expires_at', 'signature'];
    if (required.some(k => !Object.hasOwn(bundle, k))) return hold('POLICY_FIELDS_MISSING');
    if (typeof bundle.policy_id !== 'string' || !bundle.policy_id ||
        typeof bundle.policy_version !== 'string' || !bundle.policy_version ||
        !Number.isSafeInteger(bundle.policy_sequence) || bundle.policy_sequence < 1 ||
        !/^[a-f0-9]{64}$/.test(bundle.policy_sha256) ||
        typeof bundle.key_id !== 'string' || !bundle.key_id ||
        bundle.algorithm !== SIGNATURE_ALGORITHM ||
        typeof bundle.signature !== 'string' || !/^[A-Za-z0-9_-]+$/.test(bundle.signature)) {
      return hold('POLICY_FORMAT_INVALID');
    }
    const digest = policyDigest(bundle.policy);
    if (digest !== bundle.policy_sha256) return hold('POLICY_DIGEST_MISMATCH');
    if (bundle.policy_id !== context.policyId ||
        bundle.policy_version !== context.expectedVersion ||
        (Number.isSafeInteger(context.minimumSequence) && bundle.policy_sequence < context.minimumSequence) ||
        (context.expectedDigest !== undefined && bundle.policy_sha256 !== context.expectedDigest)) {
      return hold('POLICY_VERSION_OR_BINDING_MISMATCH');
    }
    if (!isStrictUtcTimestamp(context.now) ||
        !isStrictUtcTimestamp(bundle.issued_at) ||
        !isStrictUtcTimestamp(bundle.expires_at) ||
        Date.parse(bundle.issued_at) > Date.parse(context.now) ||
        Date.parse(bundle.expires_at) <= Date.parse(context.now) ||
        Date.parse(bundle.expires_at) <= Date.parse(bundle.issued_at)) {
      return hold('POLICY_TIME_INVALID');
    }
    const registryEntry = Object.getOwnPropertyDescriptor(keyRegistry, bundle.key_id);
    if (!registryEntry || !Object.hasOwn(registryEntry, 'value')) return hold('POLICY_KEY_UNTRUSTED');
    const keyFields = ['algorithm', 'purpose', 'status', 'publicKeyPem', 'not_before', 'expires_at'];
    const keyRecord = registryEntry.value;
    if (!keyRecord || typeof keyRecord !== 'object' || Array.isArray(keyRecord) ||
        utilTypes.isProxy(keyRecord) || Reflect.ownKeys(keyRecord).length !== keyFields.length ||
        keyFields.some(field => !Object.hasOwn(keyRecord, field))) {
      return hold('POLICY_KEY_UNTRUSTED');
    }
    const key = readOwnDataRecord(keyRecord, keyFields);
    if (!key || key.algorithm !== SIGNATURE_ALGORITHM || key.purpose !== POLICY_PURPOSE ||
        key.status !== 'active' || typeof key.publicKeyPem !== 'string' ||
        !isStrictUtcTimestamp(key.not_before) || !isStrictUtcTimestamp(key.expires_at) ||
        Date.parse(context.now) < Date.parse(key.not_before) ||
        Date.parse(context.now) >= Date.parse(key.expires_at)) return hold('POLICY_KEY_UNTRUSTED');
    const unsigned = Object.create(null);
    for (const k of Object.keys(bundle)) if (k !== 'signature') unsigned[k] = bundle[k];
    const signature = Buffer.from(bundle.signature, 'base64url');
    if (signature.length !== 64 || signature.toString('base64url') !== bundle.signature) {
      return hold('POLICY_SIGNATURE_FORMAT_INVALID');
    }
    if (!crypto.verify(null, Buffer.from(canonicalize(unsigned), 'utf8'), key.publicKeyPem, signature)) {
      return hold('POLICY_SIGNATURE_INVALID');
    }
    const policy = deepFreeze(JSON.parse(canonicalize(bundle.policy)));
    const attestation = Object.freeze({
      verified: true,
      policyId: bundle.policy_id,
      policyVersion: bundle.policy_version,
      policySequence: bundle.policy_sequence,
      policySha256: bundle.policy_sha256,
      keyId: bundle.key_id,
      expiresAt: bundle.expires_at,
      policy,
      verification: 'signature_digest_version_and_static_time_only'
    });
    verifiedPolicyAttestations.add(attestation);
    return attestation;
  } catch (error) {
    return hold(error && typeof error.message === 'string' ? error.message : 'POLICY_VERIFICATION_ERROR');
  }
}


function createSyntheticPolicyVersionLedger(initialFloors = {}) {
  const safeFloors = snapshotJsonInput(initialFloors, 'POLICY_LEDGER_INITIAL_FLOORS_INVALID');
  if (!safeFloors || typeof safeFloors !== 'object' || Array.isArray(safeFloors)) throw new Error('POLICY_LEDGER_INITIAL_FLOORS_INVALID');
  const highest = new Map();
  for (const [policyId, floor] of Object.entries(safeFloors)) {
    if (!policyId || !Number.isSafeInteger(floor) || floor < 0) {
      throw new Error('POLICY_LEDGER_INITIAL_FLOOR_INVALID');
    }
    highest.set(policyId, { sequence: floor, digest: null, version: null });
  }
  function advance(verified) {
    if (!verified || !verifiedPolicyAttestations.has(verified) ||
        typeof verified.policyId !== 'string' || !verified.policyId ||
        !Number.isSafeInteger(verified.policySequence) || verified.policySequence < 1 ||
        !/^[a-f0-9]{64}$/.test(verified.policySha256)) {
      return Object.freeze({ accepted: false, reason: 'POLICY_LEDGER_INPUT_INVALID' });
    }
    const current = highest.get(verified.policyId) || { sequence: 0, digest: null, version: null };
    if (verified.policySequence < current.sequence) {
      return Object.freeze({ accepted: false, reason: 'POLICY_ROLLBACK_REJECTED', highestSequence: current.sequence });
    }
    if (verified.policySequence === current.sequence) {
      if (current.digest === verified.policySha256 && current.version === verified.policyVersion) {
        return Object.freeze({ accepted: true, idempotent: true, highestSequence: current.sequence });
      }
      return Object.freeze({ accepted: false, reason: 'POLICY_SEQUENCE_CONFLICT', highestSequence: current.sequence });
    }
    highest.set(verified.policyId, {
      sequence: verified.policySequence,
      digest: verified.policySha256,
      version: verified.policyVersion
    });
    return Object.freeze({ accepted: true, idempotent: false, highestSequence: verified.policySequence });
  }
  function check(verified) {
    if (!verified || !verifiedPolicyAttestations.has(verified) ||
        typeof verified.policyId !== 'string' || !verified.policyId ||
        !Number.isSafeInteger(verified.policySequence) || verified.policySequence < 1 ||
        !/^[a-f0-9]{64}$/.test(verified.policySha256)) {
      return Object.freeze({ allowed: false, reason: 'POLICY_LEDGER_INPUT_INVALID' });
    }
    const current = highest.get(verified.policyId) || { sequence: 0, digest: null, version: null };
    if (verified.policySequence < current.sequence) {
      return Object.freeze({ allowed: false, reason: 'POLICY_ROLLBACK_REJECTED', highestSequence: current.sequence });
    }
    if (verified.policySequence === current.sequence &&
        (current.digest !== verified.policySha256 || current.version !== verified.policyVersion)) {
      return Object.freeze({ allowed: false, reason: 'POLICY_SEQUENCE_CONFLICT', highestSequence: current.sequence });
    }
    return Object.freeze({ allowed: true, highestSequence: current.sequence });
  }
  function snapshot(policyId) {
    const current = highest.get(policyId);
    return current ? Object.freeze({ policyId, ...current }) : Object.freeze({ policyId, sequence: 0, digest: null, version: null });
  }
  return Object.freeze({ advance, check, snapshot });
}




function createSyntheticSharedPolicyLedgerCoordinator({ initialState, witnessState } = {}) {
  if (!initialState || typeof initialState !== 'object' || Array.isArray(initialState) ||
      !witnessState || typeof witnessState !== 'object' || Array.isArray(witnessState)) {
    throw new Error('SYNTHETIC_LEDGER_BOOTSTRAP_REQUIRED');
  }
  const safeInitialState = snapshotJsonInput(initialState, 'SYNTHETIC_LEDGER_INITIAL_STATE_INVALID');
  const safeWitnessState = snapshotJsonInput(witnessState, 'SYNTHETIC_LEDGER_WITNESS_STATE_INVALID');
  if (!safeInitialState || typeof safeInitialState !== 'object' || Array.isArray(safeInitialState) || !safeWitnessState || typeof safeWitnessState !== 'object' || Array.isArray(safeWitnessState)) throw new Error('SYNTHETIC_LEDGER_BOOTSTRAP_REQUIRED');
  const state = new Map();
  const witness = new Map();
  for (const [id, row] of Object.entries(safeInitialState)) {
    if (!id || !row || !Number.isSafeInteger(row.sequence) || row.sequence < 0 ||
        (row.sequence > 0 && (typeof row.version !== 'string' || !/^[a-f0-9]{64}$/.test(row.digest)))) {
      throw new Error('SYNTHETIC_LEDGER_INITIAL_STATE_INVALID');
    }
    state.set(id, Object.freeze({ sequence: row.sequence, version: row.version || null, digest: row.digest || null }));
  }
  for (const [id, row] of Object.entries(safeWitnessState)) {
    if (!id || !row || !Number.isSafeInteger(row.sequence) || row.sequence < 0 ||
        (row.sequence > 0 && (typeof row.version !== 'string' || !/^[a-f0-9]{64}$/.test(row.digest)))) {
      throw new Error('SYNTHETIC_LEDGER_WITNESS_STATE_INVALID');
    }
    witness.set(id, Object.freeze({ sequence: row.sequence, version: row.version || null, digest: row.digest || null }));
  }
  if (state.size !== witness.size || [...state.keys()].some(id => !witness.has(id) ||
      canonicalize(state.get(id)) !== canonicalize(witness.get(id)))) {
    throw new Error('SYNTHETIC_LEDGER_BOOTSTRAP_WITNESS_MISMATCH');
  }
  let queue = Promise.resolve();
  let history = [];
  const idempotency = new Map();
  const clientEpochs = new Map();
  const serialized = async work => {
    const prior = queue;
    let release;
    queue = new Promise(resolve => { release = resolve; });
    await prior;
    try { return await work(); } finally { release(); }
  };
  async function advance(clientId, epoch, verified, expectedCurrentSequence, idempotencyKey) {
    return serialized(() => {
      if (clientEpochs.get(clientId) !== epoch) return Object.freeze({ accepted: false, reason: 'POLICY_CLIENT_FENCED' });
      if (!verified || !verifiedPolicyAttestations.has(verified) ||
          !Number.isSafeInteger(expectedCurrentSequence) || expectedCurrentSequence < 0 ||
          typeof idempotencyKey !== 'string' || !idempotencyKey) {
        return Object.freeze({ accepted: false, reason: 'POLICY_LEDGER_INPUT_INVALID' });
      }
      const id = verified.policyId;
      const proposed = Object.freeze({
        policyId: id,
        sequence: verified.policySequence,
        version: verified.policyVersion,
        digest: verified.policySha256
      });
      const prior = idempotency.get(idempotencyKey);
      if (prior) {
        if (canonicalize(prior.proposed) !== canonicalize(proposed) ||
            prior.expectedCurrentSequence !== expectedCurrentSequence) {
          return Object.freeze({ accepted: false, reason: 'POLICY_IDEMPOTENCY_CONFLICT' });
        }
        const currentRow = state.get(id);
        const currentWitness = witness.get(id);
        if (!currentRow || !currentWitness || canonicalize(currentRow) !== canonicalize(currentWitness) ||
            currentRow.sequence < prior.proposed.sequence) {
          return Object.freeze({ accepted: false, reason: 'POLICY_CHECKPOINT_UNTRUSTED' });
        }
        return Object.freeze({
          accepted: true,
          idempotent: true,
          current: Object.freeze({ policyId: id, ...currentRow }),
          entryHash: prior.entryHash
        });
      }
      const row = state.get(id);
      const anchor = witness.get(id);
      if (!row || !anchor || canonicalize(row) !== canonicalize(anchor)) {
        return Object.freeze({ accepted: false, reason: 'POLICY_CHECKPOINT_UNTRUSTED' });
      }
      if (row.sequence !== expectedCurrentSequence) {
        return Object.freeze({ accepted: false, reason: 'POLICY_CAS_CONFLICT', currentSequence: row.sequence });
      }
      if (verified.policySequence <= row.sequence) {
        return Object.freeze({ accepted: false, reason: 'POLICY_ROLLBACK_REJECTED' });
      }
      if (verified.policySequence !== row.sequence + 1) {
        return Object.freeze({ accepted: false, reason: 'POLICY_SEQUENCE_GAP' });
      }
      const next = Object.freeze({
        sequence: verified.policySequence, version: verified.policyVersion, digest: verified.policySha256
      });
      const prevHash = history.length ? history[history.length - 1].entryHash : '0'.repeat(64);
      const body = { policyId: id, previousSequence: row.sequence, next, idempotencyKey, previousHash: prevHash };
      const entryHash = crypto.createHash('sha256').update(canonicalize(body)).digest('hex');
      const entry = Object.freeze({ ...body, entryHash });
      // Shared in-memory coordinator models a single linearizable CAS point only.
      state.set(id, next);
      witness.set(id, next);
      history = [...history, entry];
      idempotency.set(idempotencyKey, Object.freeze({ proposed, expectedCurrentSequence, entryHash }));
      return Object.freeze({ accepted: true, idempotent: false, current: Object.freeze({ policyId: id, ...next }), entryHash });
    });
  }
  async function read(clientId, epoch, id) {
    return serialized(() => {
      if (clientEpochs.get(clientId) !== epoch) return Object.freeze({ available: false, reason: 'POLICY_CLIENT_FENCED' });
      const row = state.get(id);
      const anchor = witness.get(id);
      if (!row || !anchor || canonicalize(row) !== canonicalize(anchor)) {
        return Object.freeze({ available: false, reason: 'POLICY_CHECKPOINT_UNTRUSTED' });
      }
      return Object.freeze({ available: true, current: Object.freeze({ policyId: id, ...row }) });
    });
  }
  function createClient(clientId) {
    if (typeof clientId !== 'string' || !clientId) throw new Error('SYNTHETIC_CLIENT_ID_REQUIRED');
    const epoch = (clientEpochs.get(clientId) || 0) + 1;
    clientEpochs.set(clientId, epoch);
    return Object.freeze({
      clientId,
      epoch,
      advance: (verified, expected, key) => advance(clientId, epoch, verified, expected, key),
      read: id => read(clientId, epoch, id)
    });
  }
  async function historySnapshot() {
    return serialized(() => Object.freeze([...history]));
  }
  return Object.freeze({ createClient, historySnapshot });
}


const syntheticWitnessAuthorityState = new WeakMap();

function createSyntheticRestartWitness(initialState) {
  if (!initialState || typeof initialState !== 'object' || Array.isArray(initialState)) {
    throw new Error('SYNTHETIC_WITNESS_BOOTSTRAP_INVALID');
  }
  const safeInitialState = snapshotJsonInput(initialState, 'SYNTHETIC_WITNESS_STATE_INVALID');
  if (!safeInitialState || typeof safeInitialState !== 'object' || Array.isArray(safeInitialState)) throw new Error('SYNTHETIC_WITNESS_BOOTSTRAP_INVALID');
  const current = new Map();
  for (const [id, row] of Object.entries(safeInitialState)) {
    if (!id || !row || !Number.isSafeInteger(row.sequence) || row.sequence < 0 ||
        (row.sequence > 0 && (typeof row.version !== 'string' || !/^[a-f0-9]{64}$/.test(row.digest)))) {
      throw new Error('SYNTHETIC_WITNESS_STATE_INVALID');
    }
    current.set(id, Object.freeze({ sequence: row.sequence, version: row.version || null, digest: row.digest || null }));
  }
  const authority = Object.freeze({ kind: 'synthetic-independent-witness' });
  syntheticWitnessAuthorityState.set(authority, { current, generation: 0, clientEpochs: new Map(), history: [], idempotency: new Map() });
  return authority;
}

function createSyntheticRestartAwareCoordinator({ initialState, witnessAuthority, witnessGeneration } = {}) {
  const anchor = syntheticWitnessAuthorityState.get(witnessAuthority);
  if (!anchor || !initialState || typeof initialState !== 'object' || Array.isArray(initialState)) {
    throw new Error('SYNTHETIC_WITNESS_AUTHORITY_REQUIRED');
  }
  if (witnessGeneration !== undefined && (!Number.isSafeInteger(witnessGeneration) ||
      witnessGeneration < 0 || witnessGeneration !== anchor.generation)) {
    throw new Error('SYNTHETIC_WITNESS_GENERATION_MISMATCH');
  }
  const safeInitialState = snapshotJsonInput(initialState, 'SYNTHETIC_LEDGER_INITIAL_STATE_INVALID');
  if (!safeInitialState || typeof safeInitialState !== 'object' || Array.isArray(safeInitialState)) throw new Error('SYNTHETIC_WITNESS_AUTHORITY_REQUIRED');
  const state = new Map();
  for (const [id, row] of Object.entries(safeInitialState)) {
    if (!id || !row || !Number.isSafeInteger(row.sequence) || row.sequence < 0 ||
        (row.sequence > 0 && (typeof row.version !== 'string' || !/^[a-f0-9]{64}$/.test(row.digest)))) {
      throw new Error('SYNTHETIC_LEDGER_INITIAL_STATE_INVALID');
    }
    state.set(id, Object.freeze({ sequence: row.sequence, version: row.version || null, digest: row.digest || null }));
  }
  if (state.size !== anchor.current.size || [...state.keys()].some(id => !anchor.current.has(id) ||
      canonicalize(state.get(id)) !== canonicalize(anchor.current.get(id)))) {
    throw new Error('SYNTHETIC_RESTORE_WITNESS_MISMATCH');
  }
  let queue = Promise.resolve();
  let history = anchor.history;
  const idempotency = anchor.idempotency;
  const serialized = async work => {
    const prior = queue;
    let release;
    queue = new Promise(resolve => { release = resolve; });
    await prior;
    try { return await work(); } finally { release(); }
  };
  async function advance(clientId, epoch, verified, expected, key) {
    return serialized(() => {
      if (anchor.clientEpochs.get(clientId) !== epoch) return Object.freeze({ accepted: false, reason: 'POLICY_CLIENT_FENCED' });
      if (!verified || !verifiedPolicyAttestations.has(verified) ||
          !Number.isSafeInteger(expected) || expected < 0 || typeof key !== 'string' || !key) {
        return Object.freeze({ accepted: false, reason: 'POLICY_LEDGER_INPUT_INVALID' });
      }
      const id = verified.policyId;
      const proposed = Object.freeze({
        policyId: id,
        sequence: verified.policySequence,
        version: verified.policyVersion,
        digest: verified.policySha256
      });
      const prior = idempotency.get(key);
      if (prior) {
        if (canonicalize(prior.proposed) !== canonicalize(proposed) ||
            prior.expectedCurrentSequence !== expected) {
          return Object.freeze({ accepted: false, reason: 'POLICY_IDEMPOTENCY_CONFLICT' });
        }
        const currentRow = state.get(id);
        const trustedRow = anchor.current.get(id);
        if (!currentRow || !trustedRow || canonicalize(currentRow) !== canonicalize(trustedRow) ||
            currentRow.sequence < prior.proposed.sequence) {
          return Object.freeze({ accepted: false, reason: 'POLICY_CHECKPOINT_UNTRUSTED' });
        }
        return Object.freeze({
          accepted: true,
          idempotent: true,
          current: Object.freeze({ policyId: id, ...currentRow }),
          entryHash: prior.entryHash
        });
      }
      const row = state.get(id);
      const trusted = anchor.current.get(id);
      if (!row || !trusted || canonicalize(row) !== canonicalize(trusted)) {
        return Object.freeze({ accepted: false, reason: 'POLICY_CHECKPOINT_UNTRUSTED' });
      }
      if (row.sequence !== expected) return Object.freeze({ accepted: false, reason: 'POLICY_CAS_CONFLICT' });
      if (verified.policySequence !== row.sequence + 1) {
        return Object.freeze({ accepted: false, reason: verified.policySequence <= row.sequence ? 'POLICY_ROLLBACK_REJECTED' : 'POLICY_SEQUENCE_GAP' });
      }
      const next = Object.freeze({ sequence: verified.policySequence, version: verified.policyVersion, digest: verified.policySha256 });
      const previousHash = history.length ? history[history.length - 1].entryHash : '0'.repeat(64);
      const body = { policyId: id, previous: row, next, idempotencyKey: key, previousHash };
      const entryHash = crypto.createHash('sha256').update(canonicalize(body)).digest('hex');
      const entry = Object.freeze({ ...body, entryHash });
      state.set(id, next);
      anchor.current.set(id, next);
      if (!Number.isSafeInteger(anchor.generation + 1)) {
        state.set(id, row);
        anchor.current.set(id, row);
        return Object.freeze({ accepted: false, reason: 'POLICY_WITNESS_GENERATION_EXHAUSTED' });
      }
      anchor.generation += 1;
      history = [...history, entry];
      anchor.history = history;
      idempotency.set(key, Object.freeze({ proposed, expectedCurrentSequence: expected, entryHash }));
      return Object.freeze({ accepted: true, idempotent: false, current: Object.freeze({ policyId: id, ...next }), entryHash });
    });
  }
  async function read(clientId, epoch, id) {
    return serialized(() => {
      if (anchor.clientEpochs.get(clientId) !== epoch) return Object.freeze({ available: false, reason: 'POLICY_CLIENT_FENCED' });
      const row = state.get(id);
      const trusted = anchor.current.get(id);
      if (!row || !trusted || canonicalize(row) !== canonicalize(trusted)) {
        return Object.freeze({ available: false, reason: 'POLICY_CHECKPOINT_UNTRUSTED' });
      }
      return Object.freeze({ available: true, current: Object.freeze({ policyId: id, ...row }) });
    });
  }
  function createClient(clientId) {
    if (typeof clientId !== 'string' || !clientId) throw new Error('SYNTHETIC_CLIENT_ID_REQUIRED');
    const epoch = (anchor.clientEpochs.get(clientId) || 0) + 1;
    anchor.clientEpochs.set(clientId, epoch);
    return Object.freeze({
      clientId, epoch,
      advance: (verified, expected, key) => advance(clientId, epoch, verified, expected, key),
      read: id => read(clientId, epoch, id)
    });
  }
  async function snapshot() {
    return serialized(() => Object.freeze({
      state: Object.freeze(Object.fromEntries([...state.entries()].map(([id, row]) => [id, Object.freeze({ ...row })]))),
      witnessGeneration: anchor.generation,
      history: Object.freeze([...history])
    }));
  }
  return Object.freeze({ createClient, snapshot });
}

function verifySyntheticPolicyLedgerSnapshot(snapshot, witnessState) {
  let safeSnapshot;
  let safeWitnessState;
  try {
    safeSnapshot = snapshotJsonInput(snapshot, 'POLICY_SNAPSHOT_INVALID');
    safeWitnessState = snapshotJsonInput(witnessState, 'POLICY_SNAPSHOT_INVALID');
  } catch {
    return Object.freeze({ valid: false, reason: 'POLICY_SNAPSHOT_INVALID' });
  }
  if (!safeSnapshot || typeof safeSnapshot !== 'object' || Array.isArray(safeSnapshot) ||
      !safeSnapshot.state || typeof safeSnapshot.state !== 'object' || Array.isArray(safeSnapshot.state) ||
      !Array.isArray(safeSnapshot.history) || !safeWitnessState ||
      typeof safeWitnessState !== 'object' || Array.isArray(safeWitnessState)) {
    return Object.freeze({ valid: false, reason: 'POLICY_SNAPSHOT_INVALID' });
  }
  snapshot = safeSnapshot;
  witnessState = safeWitnessState;
  const stateIds = Object.keys(snapshot.state).sort();
  const witnessIds = Object.keys(witnessState).sort();
  if (canonicalize(stateIds) !== canonicalize(witnessIds)) {
    return Object.freeze({ valid: false, reason: 'POLICY_CHECKPOINT_UNTRUSTED' });
  }
  for (const id of stateIds) {
    if (canonicalize(snapshot.state[id]) !== canonicalize(witnessState[id])) {
      return Object.freeze({ valid: false, reason: 'POLICY_ROLLBACK_REJECTED' });
    }
  }
  let previousHash = '0'.repeat(64);
  const replayed = new Map();
  for (const entry of snapshot.history) {
    if (!entry || typeof entry !== 'object' || typeof entry.entryHash !== 'string') {
      return Object.freeze({ valid: false, reason: 'POLICY_HISTORY_INTEGRITY_FAILED' });
    }
    const { entryHash, ...body } = entry;
    const expected = crypto.createHash('sha256').update(canonicalize(body)).digest('hex');
    const policyId = body.policyId || body.previous?.policyId;
    if (body.previousHash !== previousHash || entryHash !== expected ||
        typeof policyId !== 'string' || !policyId ||
        !body.previous || !body.next ||
        (body.previous.policyId !== undefined && body.previous.policyId !== policyId) ||
        (body.next.policyId !== undefined && body.next.policyId !== policyId) ||
        !Number.isSafeInteger(body.previous.sequence) || body.previous.sequence < 0 ||
        !Number.isSafeInteger(body.next.sequence) || body.next.sequence !== body.previous.sequence + 1 ||
        typeof body.next.version !== 'string' || !/^[a-f0-9]{64}$/.test(body.next.digest)) {
      return Object.freeze({ valid: false, reason: 'POLICY_HISTORY_INTEGRITY_FAILED' });
    }
    const previousTuple = {
      sequence: body.previous.sequence,
      version: body.previous.version,
      digest: body.previous.digest
    };
    const last = replayed.get(policyId);
    if (last && canonicalize(last) !== canonicalize(previousTuple)) {
      return Object.freeze({ valid: false, reason: 'POLICY_HISTORY_INTEGRITY_FAILED' });
    }
    replayed.set(policyId, {
      sequence: body.next.sequence,
      version: body.next.version,
      digest: body.next.digest
    });
    previousHash = entryHash;
  }
  if (snapshot.historyHead !== previousHash) {
    return Object.freeze({ valid: false, reason: 'POLICY_HISTORY_INTEGRITY_FAILED' });
  }
  for (const [policyId, stateRecord] of Object.entries(snapshot.state)) {
    const finalRecord = replayed.get(policyId);
    if (stateRecord.sequence === 0) {
      if (finalRecord) {
        return Object.freeze({ valid: false, reason: 'POLICY_HISTORY_INTEGRITY_FAILED' });
      }
      continue;
    }
    if (!finalRecord || stateRecord.sequence !== finalRecord.sequence ||
        stateRecord.version !== finalRecord.version || stateRecord.digest !== finalRecord.digest) {
      return Object.freeze({ valid: false, reason: 'POLICY_HISTORY_INTEGRITY_FAILED' });
    }
  }
  return Object.freeze({ valid: true, historyEntries: snapshot.history.length, historyHead: previousHash });
}

function createSyntheticTransactionalPolicyLedger({ initialState, witnessState, faults = {} } = {}) {
  if (!initialState || typeof initialState !== 'object' || Array.isArray(initialState) ||
      !witnessState || typeof witnessState !== 'object' || Array.isArray(witnessState)) {
    throw new Error('SYNTHETIC_LEDGER_BOOTSTRAP_REQUIRED');
  }
  const safeInitialState = snapshotJsonInput(initialState, 'SYNTHETIC_LEDGER_INITIAL_STATE_INVALID');
  const safeWitnessState = snapshotJsonInput(witnessState, 'SYNTHETIC_LEDGER_WITNESS_STATE_INVALID');
  if (!safeInitialState || typeof safeInitialState !== 'object' || Array.isArray(safeInitialState) || !safeWitnessState || typeof safeWitnessState !== 'object' || Array.isArray(safeWitnessState)) throw new Error('SYNTHETIC_LEDGER_BOOTSTRAP_REQUIRED');
  const current = new Map();
  const witness = new Map();
  for (const [policyId, record] of Object.entries(safeInitialState)) {
    if (!policyId || !record || !Number.isSafeInteger(record.sequence) || record.sequence < 0 ||
        (record.sequence > 0 && (typeof record.version !== 'string' || !/^[a-f0-9]{64}$/.test(record.digest)))) {
      throw new Error('SYNTHETIC_LEDGER_INITIAL_STATE_INVALID');
    }
    current.set(policyId, Object.freeze({ sequence: record.sequence, version: record.version || null, digest: record.digest || null }));
  }
  for (const [policyId, record] of Object.entries(safeWitnessState)) {
    if (!policyId || !record || !Number.isSafeInteger(record.sequence) || record.sequence < 0 ||
        (record.sequence > 0 && (typeof record.version !== 'string' || !/^[a-f0-9]{64}$/.test(record.digest)))) {
      throw new Error('SYNTHETIC_LEDGER_WITNESS_STATE_INVALID');
    }
    witness.set(policyId, Object.freeze({ sequence: record.sequence, version: record.version || null, digest: record.digest || null }));
  }
  if (current.size !== witness.size || [...current.keys()].some(id => !witness.has(id) ||
      canonicalize(current.get(id)) !== canonicalize(witness.get(id)))) {
    throw new Error('SYNTHETIC_LEDGER_BOOTSTRAP_WITNESS_MISMATCH');
  }
  let history = [];
  let idempotency = new Map();
  let queue = Promise.resolve();
  const faultState = { ...faults };

  async function serialized(work) {
    const previous = queue;
    let release;
    queue = new Promise(resolve => { release = resolve; });
    await previous;
    try { return await work(); } finally { release(); }
  }
  function tuple(policyId, record) {
    return Object.freeze({ policyId, sequence: record.sequence, version: record.version, digest: record.digest });
  }
  async function advance({ verified, expectedCurrentSequence, idempotencyKey } = {}) {
    return serialized(() => {
      if (!verified || !verifiedPolicyAttestations.has(verified) ||
          !Number.isSafeInteger(expectedCurrentSequence) || expectedCurrentSequence < 0 ||
          typeof idempotencyKey !== 'string' || !idempotencyKey) {
        return Object.freeze({ accepted: false, reason: 'POLICY_LEDGER_INPUT_INVALID' });
      }
      const policyId = verified.policyId;
      const proposed = Object.freeze({
        policyId,
        sequence: verified.policySequence,
        version: verified.policyVersion,
        digest: verified.policySha256
      });
      // A retry must not turn an unavailable authority into a positive
      // reconciliation result. Check authoritative dependencies before the
      // in-memory idempotency cache, including after a lost commit response.
      if (faultState.witnessUnavailable) return Object.freeze({ accepted: false, reason: 'POLICY_WITNESS_UNAVAILABLE' });
      if (faultState.ledgerUnavailable) return Object.freeze({ accepted: false, reason: 'POLICY_LEDGER_UNAVAILABLE' });
      const prior = idempotency.get(idempotencyKey);
      if (prior) {
        if (canonicalize(prior.proposed) !== canonicalize(proposed) ||
            prior.expectedCurrentSequence !== expectedCurrentSequence) {
          return Object.freeze({ accepted: false, reason: 'POLICY_IDEMPOTENCY_CONFLICT' });
        }
        const reconciled = current.get(policyId);
        const witnessRecord = witness.get(policyId);
        if (!reconciled || !witnessRecord || canonicalize(reconciled) !== canonicalize(witnessRecord) ||
            reconciled.sequence < prior.proposed.sequence) {
          return Object.freeze({ accepted: false, reason: 'POLICY_CHECKPOINT_UNTRUSTED' });
        }
        return Object.freeze({ accepted: true, idempotent: true, current: tuple(policyId, reconciled), checkpoint: prior.checkpoint });
      }
      const existing = current.get(policyId);
      const witnessRecord = witness.get(policyId);
      if (!existing || !witnessRecord || canonicalize(existing) !== canonicalize(witnessRecord)) {
        return Object.freeze({ accepted: false, reason: 'POLICY_CHECKPOINT_UNTRUSTED' });
      }
      if (existing.sequence !== expectedCurrentSequence) {
        return Object.freeze({ accepted: false, reason: 'POLICY_CAS_CONFLICT', currentSequence: existing.sequence });
      }
      if (proposed.sequence <= existing.sequence) {
        return Object.freeze({ accepted: false, reason: 'POLICY_ROLLBACK_REJECTED', currentSequence: existing.sequence });
      }
      if (proposed.sequence !== existing.sequence + 1) {
        return Object.freeze({ accepted: false, reason: 'POLICY_SEQUENCE_GAP', currentSequence: existing.sequence });
      }
      if (faultState.auditUnavailable) return Object.freeze({ accepted: false, reason: 'POLICY_HISTORY_INTEGRITY_FAILED' });
      if (faultState.failBeforeCommit) return Object.freeze({ accepted: false, reason: 'POLICY_TRANSACTION_ABORTED' });
      const checkpoint = 'synthetic-checkpoint-' + (history.length + 1);
      const previousHash = history.length ? history[history.length - 1].entryHash : '0'.repeat(64);
      const entryBody = { checkpoint, previous: tuple(policyId, existing), next: proposed, idempotencyKey, previousHash };
      const entryHash = crypto.createHash('sha256').update(canonicalize(entryBody)).digest('hex');
      const nextHistory = [...history, Object.freeze({ ...entryBody, entryHash })];
      const nextIdempotency = new Map(idempotency);
      nextIdempotency.set(idempotencyKey, Object.freeze({ proposed, expectedCurrentSequence, checkpoint }));
      // One in-process state swap models an atomic transaction; it is not durable or cross-process.
      current.set(policyId, Object.freeze({ sequence: proposed.sequence, version: proposed.version, digest: proposed.digest }));
      witness.set(policyId, Object.freeze({ sequence: proposed.sequence, version: proposed.version, digest: proposed.digest }));
      history = nextHistory;
      idempotency = nextIdempotency;
      if (faultState.loseResponseAfterCommit) {
        faultState.loseResponseAfterCommit = false;
        return Object.freeze({ accepted: false, reason: 'POLICY_STATE_UNKNOWN', checkpoint });
      }
      return Object.freeze({ accepted: true, idempotent: false, current: tuple(policyId, current.get(policyId)), checkpoint });
    });
  }
  async function read(policyId) {
    return serialized(() => {
      if (faultState.ledgerUnavailable) return Object.freeze({ available: false, reason: 'POLICY_LEDGER_UNAVAILABLE' });
      if (faultState.witnessUnavailable) return Object.freeze({ available: false, reason: 'POLICY_WITNESS_UNAVAILABLE' });
      const row = current.get(policyId);
      const anchor = witness.get(policyId);
      if (!row || !anchor || canonicalize(row) !== canonicalize(anchor)) {
        return Object.freeze({ available: false, reason: 'POLICY_CHECKPOINT_UNTRUSTED' });
      }
      return Object.freeze({ available: true, current: tuple(policyId, row) });
    });
  }
  async function historySnapshot() {
    return serialized(() => Object.freeze([...history]));
  }
  async function verifyHistory() {
    return serialized(() => {
      let previousHash = '0'.repeat(64);
      for (const entry of history) {
        const { entryHash, ...body } = entry;
        const expected = crypto.createHash('sha256').update(canonicalize(body)).digest('hex');
        if (body.previousHash !== previousHash || entryHash !== expected) {
          return Object.freeze({ valid: false, reason: 'POLICY_HISTORY_INTEGRITY_FAILED' });
        }
        previousHash = entryHash;
      }
      return Object.freeze({ valid: true, entries: history.length, head: previousHash });
    });
  }
  async function exportSnapshot() {
    return serialized(() => Object.freeze({
      state: Object.freeze(Object.fromEntries([...current.entries()].map(([id, row]) => [id, Object.freeze({ ...row })]))),
      history: Object.freeze([...history]),
      historyHead: history.length ? history[history.length - 1].entryHash : '0'.repeat(64)
    }));
  }
  function setFault(name, enabled) {
    if (!['witnessUnavailable', 'ledgerUnavailable', 'auditUnavailable', 'failBeforeCommit', 'loseResponseAfterCommit'].includes(name) ||
        typeof enabled !== 'boolean') return Object.freeze({ accepted: false, reason: 'FAULT_NAME_INVALID' });
    faultState[name] = enabled;
    return Object.freeze({ accepted: true });
  }
  return Object.freeze({ advance, read, historySnapshot, verifyHistory, exportSnapshot, setFault });
}


function createSyntheticTransactionalApprovalAuthority({ initialState, faults = {} } = {}) {
  const state = snapshotJsonInput(initialState, 'SYNTHETIC_APPROVAL_AUTHORITY_BOOTSTRAP_INVALID');
  if (!state || typeof state !== 'object' || Array.isArray(state) ||
      !Number.isSafeInteger(state.generation) || state.generation < 0 ||
      !Array.isArray(state.approvals) || !Array.isArray(state.keys) ||
      state.approvals.some(x => !x || typeof x.approvalId !== 'string' || !x.approvalId ||
        typeof x.keyId !== 'string' || !x.keyId || typeof x.nonce !== 'string' || !x.nonce ||
        typeof x.digest !== 'string' || !/^[a-f0-9]{64}$/.test(x.digest) || x.status !== 'ACTIVE') ||
      state.keys.some(x => !x || typeof x.keyId !== 'string' || !x.keyId || x.status !== 'ACTIVE') ||
      new Set(state.approvals.map(x => x.approvalId)).size !== state.approvals.length ||
      new Set(state.approvals.map(x => x.nonce)).size !== state.approvals.length ||
      new Set(state.keys.map(x => x.keyId)).size !== state.keys.length) {
    throw new Error('SYNTHETIC_APPROVAL_AUTHORITY_BOOTSTRAP_INVALID');
  }
  const approvals = new Map(state.approvals.map(x => [x.approvalId, { ...x }]));
  const keys = new Map(state.keys.map(x => [x.keyId, { ...x }]));
  const consumed = new Set();
  const consumptionRequests = new Map();
  const events = new Map();
  function attestationDigest(verified) {
    return canonicalTaskDigest({
      approvalId: verified.approvalId, keyId: verified.keyId, nonce: verified.nonce,
      approverPrincipalId: verified.approverPrincipalId, approverRole: verified.approverRole,
      taskId: verified.taskId, taskSha256: verified.taskSha256,
      sourceRevision: verified.sourceRevision, environment: verified.environment,
      operations: [...verified.operations].sort(), resourceScope: verified.resourceScope,
      expiresAt: verified.expiresAt
    });
  }
  const operations = new Map();
  let generation = state.generation;
  let queue = Promise.resolve();
  const faultState = { ...faults };
  async function serialized(work) {
    const previous = queue;
    let release;
    queue = new Promise(resolve => { release = resolve; });
    await previous;
    try { return await work(); } finally { release(); }
  }
  function unavailable() {
    return faultState.authorityUnavailable
      ? Object.freeze({ accepted: false, reason: 'APPROVAL_AUTHORITY_UNAVAILABLE' }) : null;
  }
  async function consume(verified, idempotencyKey) {
    return serialized(() => {
      const down = unavailable();
      if (down) return down;
      if (!verified || !verifiedApprovalAttestations.has(verified) ||
          typeof idempotencyKey !== 'string' || !idempotencyKey) {
        return Object.freeze({ accepted: false, reason: 'APPROVAL_AUTHORITY_INPUT_INVALID' });
      }
      const requestDigest = canonicalTaskDigest({
        approvalId: verified.approvalId, keyId: verified.keyId, nonce: verified.nonce,
        approvalDigest: attestationDigest(verified)
      });
      const priorRequest = consumptionRequests.get(idempotencyKey);
      if (priorRequest) return priorRequest.digest === requestDigest
        ? Object.freeze({ accepted: true, idempotent: true, generation: priorRequest.generation })
        : Object.freeze({ accepted: false, reason: 'APPROVAL_CONSUME_IDEMPOTENCY_CONFLICT' });
      const record = approvals.get(verified.approvalId);
      const key = keys.get(verified.keyId);
      if (!record || !key || record.status !== 'ACTIVE' || key.status !== 'ACTIVE' ||
          record.keyId !== verified.keyId || record.nonce !== verified.nonce ||
          record.digest !== attestationDigest(verified)) {
        return Object.freeze({ accepted: false, reason: 'APPROVAL_REVOKED_OR_UNTRUSTED' });
      }
      if (consumed.has(verified.nonce)) return Object.freeze({ accepted: false, reason: 'APPROVAL_REPLAY' });
      if (faultState.auditUnavailable) return Object.freeze({ accepted: false, reason: 'APPROVAL_AUTHORITY_AUDIT_UNAVAILABLE' });
      consumed.add(verified.nonce);
      consumptionRequests.set(idempotencyKey, Object.freeze({ digest: requestDigest, generation }));
      if (faultState.loseConsumeResponseAfterCommit) {
        faultState.loseConsumeResponseAfterCommit = false;
        return Object.freeze({ accepted: false, reason: 'APPROVAL_CONSUME_OUTCOME_UNKNOWN' });
      }
      return Object.freeze({ accepted: true, idempotent: false, generation, approvalId: verified.approvalId });
    });
  }
  async function revoke(targetType, targetId, eventId) {
    return serialized(() => {
      const down = unavailable();
      if (down) return down;
      if (!['approval', 'key'].includes(targetType) || typeof targetId !== 'string' ||
          !targetId || targetId !== targetId.trim() || typeof eventId !== 'string' ||
          !eventId || eventId !== eventId.trim()) {
        return Object.freeze({ accepted: false, reason: 'APPROVAL_REVOCATION_INPUT_INVALID' });
      }
      const prior = events.get(eventId);
      const eventBody = { targetType, targetId };
      if (prior) return canonicalize(prior.body) === canonicalize(eventBody)
        ? Object.freeze({ accepted: true, idempotent: true, generation: prior.generation })
        : Object.freeze({ accepted: false, reason: 'APPROVAL_REVOCATION_EVENT_CONFLICT' });
      const record = (targetType === 'approval' ? approvals : keys).get(targetId);
      if (!record) return Object.freeze({ accepted: false, reason: 'APPROVAL_REVOCATION_TARGET_UNKNOWN' });
      if (faultState.auditUnavailable) return Object.freeze({ accepted: false, reason: 'APPROVAL_AUTHORITY_AUDIT_UNAVAILABLE' });
      const nextGeneration = generation + 1;
      if (!Number.isSafeInteger(nextGeneration)) return Object.freeze({ accepted: false, reason: 'APPROVAL_GENERATION_EXHAUSTED' });
      record.status = 'REVOKED';
      generation = nextGeneration;
      events.set(eventId, { body: eventBody, generation });
      return Object.freeze({ accepted: true, idempotent: false, generation });
    });
  }
  async function commitUse(verified, operationId, descriptor) {
    return serialized(() => {
      const down = unavailable();
      if (down) return down;
      if (!verified || !verifiedApprovalAttestations.has(verified) ||
          typeof operationId !== 'string' || !operationId ||
          !descriptor || typeof descriptor !== 'object' || Array.isArray(descriptor)) {
        return Object.freeze({ committed: false, reason: 'APPROVAL_OPERATION_INPUT_INVALID' });
      }
      let safeDescriptor;
      try { safeDescriptor = parseJsonNoDuplicateKeys(canonicalize(descriptor)); }
      catch { return Object.freeze({ committed: false, reason: 'APPROVAL_OPERATION_INPUT_INVALID' }); }
      const resource = safeDescriptor.resource;
      const operation = safeDescriptor.operation;
      const scope = verified.resourceScope;
      const resourceSegments = typeof resource === 'string' ? resource.split('/') : [];
      const resourceInScope = typeof resource === 'string' &&
        (resource === scope || resource.startsWith(scope + '/')) &&
        !/[\\%?#\u0000-\u001f\u007f]/.test(resource) &&
        resourceSegments.every(segment => segment.length > 0 && segment !== '.' && segment !== '..');
      if (typeof operation !== 'string' || !verified.operations.includes(operation) || !resourceInScope) {
        return Object.freeze({ committed: false, reason: 'APPROVAL_OPERATION_OUT_OF_SCOPE' });
      }
      const digest = canonicalTaskDigest({
        approvalId: verified.approvalId, keyId: verified.keyId,
        approvalDigest: attestationDigest(verified), descriptor: safeDescriptor
      });
      const prior = operations.get(operationId);
      if (prior) return prior.digest === digest
        ? Object.freeze({ committed: true, idempotent: true, generation: prior.generation })
        : Object.freeze({ committed: false, reason: 'APPROVAL_OPERATION_IDEMPOTENCY_CONFLICT' });
      const approval = approvals.get(verified.approvalId);
      const key = keys.get(verified.keyId);
      if (!approval || !key || approval.status !== 'ACTIVE' || key.status !== 'ACTIVE' ||
          approval.keyId !== verified.keyId || approval.nonce !== verified.nonce ||
          approval.digest !== attestationDigest(verified) || !consumed.has(verified.nonce)) {
        return Object.freeze({ committed: false, reason: 'APPROVAL_REVOKED_OR_NOT_CONSUMED' });
      }
      if (faultState.auditUnavailable) return Object.freeze({ committed: false, reason: 'APPROVAL_AUTHORITY_AUDIT_UNAVAILABLE' });
      operations.set(operationId, Object.freeze({ digest, generation, status: 'COMMITTED' }));
      if (faultState.loseResponseAfterCommit) {
        faultState.loseResponseAfterCommit = false;
        return Object.freeze({ committed: false, reason: 'APPROVAL_OPERATION_OUTCOME_UNKNOWN' });
      }
      return Object.freeze({ committed: true, idempotent: false, generation });
    });
  }
  async function snapshot() {
    return serialized(() => Object.freeze({
      generation,
      approvals: Object.freeze([...approvals.values()].map(x => Object.freeze({ ...x }))),
      keys: Object.freeze([...keys.values()].map(x => Object.freeze({ ...x }))),
      consumedNonces: Object.freeze([...consumed].sort()),
      consumptionRequests: Object.freeze([...consumptionRequests.entries()].map(([id, value]) => Object.freeze({ idempotencyKey: id, ...value }))),
      operations: Object.freeze([...operations.entries()].map(([id, value]) => Object.freeze({ operationId: id, ...value })))
    }));
  }
  function setFault(name, enabled) {
    if (!['authorityUnavailable', 'auditUnavailable', 'loseResponseAfterCommit', 'loseConsumeResponseAfterCommit'].includes(name) ||
        typeof enabled !== 'boolean') return Object.freeze({ accepted: false, reason: 'FAULT_NAME_INVALID' });
    faultState[name] = enabled;
    return Object.freeze({ accepted: true });
  }
  return Object.freeze({ consume, revokeApproval: (id, eventId) => revoke('approval', id, eventId),
    revokeKey: (id, eventId) => revoke('key', id, eventId), commitUse, snapshot, setFault });
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    Object.freeze(value);
  }
  return value;
}

function verifyApprovalEnvelope(envelope, context, keyRegistry) {
  const hold = reason => Object.freeze({ verified: false, reason });
  try {
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope) ||
        !context || typeof context !== 'object' || Array.isArray(context) || utilTypes.isProxy(context) ||
        !keyRegistry || typeof keyRegistry !== 'object' ||
        Array.isArray(keyRegistry) || utilTypes.isProxy(keyRegistry)) {
      return hold('APPROVAL_INPUT_INVALID');
    }
    // Snapshot caller-owned JSON records before validation or signature verification.
    // Accessors and Proxy-backed inputs are rejected before validation.
    envelope = parseJsonNoDuplicateKeys(canonicalize(envelope));
    context = parseJsonNoDuplicateKeys(canonicalize(context));
    const required = ['approval_id', 'schema_version', 'key_id', 'algorithm', 'approver_principal_id',
      'approver_role', 'task_id', 'task_sha256', 'source_revision', 'environment', 'operations',
      'resource_scope', 'decision', 'issued_at', 'expires_at', 'nonce', 'signature'];
    if (required.some(k => !Object.hasOwn(envelope, k))) return hold('APPROVAL_FIELDS_MISSING');
    if (Reflect.ownKeys(envelope).length !== required.length) return hold('APPROVAL_FORMAT_INVALID');
    if (envelope.schema_version !== '1.0.0' || envelope.algorithm !== SIGNATURE_ALGORITHM ||
        envelope.decision !== 'APPROVE' || typeof envelope.approval_id !== 'string' || !envelope.approval_id ||
        typeof envelope.approver_principal_id !== 'string' || !envelope.approver_principal_id ||
        envelope.approver_principal_id !== envelope.approver_principal_id.trim() ||
        typeof envelope.approver_role !== 'string' || !envelope.approver_role ||
        envelope.approver_role !== envelope.approver_role.trim() ||
        typeof envelope.key_id !== 'string' || !envelope.key_id ||
        typeof envelope.nonce !== 'string' || !envelope.nonce ||
        !/^[a-f0-9]{64}$/.test(envelope.task_sha256) ||
        !Array.isArray(envelope.operations) || envelope.operations.length === 0 ||
        envelope.operations.some(x => typeof x !== 'string') ||
        new Set(envelope.operations).size !== envelope.operations.length ||
        typeof envelope.resource_scope !== 'string' || typeof envelope.signature !== 'string' ||
        !/^[A-Za-z0-9_-]+$/.test(envelope.signature)) return hold('APPROVAL_FORMAT_INVALID');
    if (envelope.task_id !== context.taskId || envelope.task_sha256 !== context.taskSha256 ||
        envelope.source_revision !== context.sourceRevision || envelope.environment !== context.environment ||
        canonicalize([...envelope.operations].sort()) !== canonicalize([...context.operations].sort()) ||
        envelope.resource_scope !== context.resourceScope) return hold('APPROVAL_SCOPE_MISMATCH');
    if (!Array.isArray(context.approverAuthorizations) || context.approverAuthorizations.length === 0) {
      return hold('APPROVER_NOT_AUTHORIZED');
    }
    const authorizedPrincipals = new Set();
    let approverAuthorized = false;
    for (const authorization of context.approverAuthorizations) {
      if (!authorization || typeof authorization !== 'object' || Array.isArray(authorization) ||
          Reflect.ownKeys(authorization).length !== 2 ||
          !Object.hasOwn(authorization, 'principalId') || !Object.hasOwn(authorization, 'roles') ||
          typeof authorization.principalId !== 'string' || !authorization.principalId.trim() ||
          authorization.principalId !== authorization.principalId.trim() ||
          !Array.isArray(authorization.roles) || authorization.roles.length === 0 ||
          authorization.roles.some(role => typeof role !== 'string' || !role.trim() || role !== role.trim()) ||
          new Set(authorization.roles).size !== authorization.roles.length ||
          authorizedPrincipals.has(authorization.principalId)) {
        return hold('APPROVER_NOT_AUTHORIZED');
      }
      authorizedPrincipals.add(authorization.principalId);
      if (authorization.principalId === envelope.approver_principal_id &&
          authorization.roles.includes(envelope.approver_role)) approverAuthorized = true;
    }
    if (!approverAuthorized) return hold('APPROVER_NOT_AUTHORIZED');
    if (context.environment === 'production') return hold('PRODUCTION_AUTONOMOUS_APPROVAL_FORBIDDEN');
    if (!isStrictUtcTimestamp(context.now) ||
        !isStrictUtcTimestamp(envelope.issued_at) || !isStrictUtcTimestamp(envelope.expires_at) ||
        Date.parse(envelope.issued_at) > Date.parse(context.now) ||
        Date.parse(envelope.expires_at) <= Date.parse(context.now) ||
        Date.parse(envelope.expires_at) <= Date.parse(envelope.issued_at)) return hold('APPROVAL_TIME_INVALID');
    if (!Number.isSafeInteger(context.maxApprovalTtlMs) || context.maxApprovalTtlMs < 1) {
      return hold('APPROVAL_TTL_POLICY_INVALID');
    }
    if (Date.parse(envelope.expires_at) - Date.parse(envelope.issued_at) > context.maxApprovalTtlMs) {
      return hold('APPROVAL_TTL_EXCEEDED');
    }
    const keyDescriptor = Object.getOwnPropertyDescriptor(keyRegistry, envelope.key_id);
    if (!keyDescriptor || !Object.hasOwn(keyDescriptor, 'value')) return hold('APPROVAL_KEY_UNTRUSTED');
    const keyFields = ['algorithm', 'purpose', 'status', 'publicKeyPem', 'not_before', 'expires_at'];
    const keyRecord = keyDescriptor.value;
    if (!keyRecord || typeof keyRecord !== 'object' || Array.isArray(keyRecord) ||
        utilTypes.isProxy(keyRecord) || Reflect.ownKeys(keyRecord).length !== keyFields.length ||
        keyFields.some(field => !Object.hasOwn(keyRecord, field))) return hold('APPROVAL_KEY_UNTRUSTED');
    const key = readOwnDataRecord(keyRecord, keyFields);
    if (!key || key.algorithm !== SIGNATURE_ALGORITHM || key.purpose !== APPROVAL_PURPOSE ||
        key.status !== 'active' || typeof key.publicKeyPem !== 'string' ||
        !isStrictUtcTimestamp(key.not_before) || !isStrictUtcTimestamp(key.expires_at) ||
        Date.parse(context.now) < Date.parse(key.not_before) ||
        Date.parse(context.now) >= Date.parse(key.expires_at)) return hold('APPROVAL_KEY_UNTRUSTED');
    const unsigned = Object.create(null);
    for (const k of Object.keys(envelope)) if (k !== 'signature') unsigned[k] = envelope[k];
    const signature = Buffer.from(envelope.signature, 'base64url');
    if (signature.length !== 64 || signature.toString('base64url') !== envelope.signature) return hold('APPROVAL_SIGNATURE_FORMAT_INVALID');
    const ok = crypto.verify(null, Buffer.from(canonicalize(unsigned), 'utf8'), key.publicKeyPem, signature);
    if (!ok) return hold('APPROVAL_SIGNATURE_INVALID');
    const attestation = Object.freeze({
      verified: true,
      approvalId: envelope.approval_id,
      approverPrincipalId: envelope.approver_principal_id,
      approverRole: envelope.approver_role,
      taskSha256: envelope.task_sha256,
      expiresAt: envelope.expires_at,
      keyId: envelope.key_id,
      nonce: envelope.nonce,
      taskId: envelope.task_id,
      sourceRevision: envelope.source_revision,
      environment: envelope.environment,
      operations: Object.freeze([...envelope.operations]),
      resourceScope: envelope.resource_scope,
      verification: 'signature_and_static_scope_only'
    });
    verifiedApprovalAttestations.add(attestation);
    return attestation;
  } catch (error) {
    return hold(error && typeof error.message === 'string' ? error.message : 'APPROVAL_VERIFICATION_ERROR');
  }
}


function createSyntheticApprovalLedger({ faults = {} } = {}) {
  const faultState = { ...faults };
  const consumedApprovalIds = new Set();
  const consumedNonces = new Set();
  const revokedApprovalIds = new Set();
  const revokedKeyIds = new Set();
  // Synthetic, single-process operation journal. It is deliberately not durable
  // and must never be used as a production authorization or side-effect service.
  const operations = new Map();

  function validNow(now) {
    return isStrictUtcTimestamp(now);
  }
  function consume(verified, now) {
    if (!verified || !verifiedApprovalAttestations.has(verified) ||
        typeof verified.approvalId !== 'string' || !verified.approvalId ||
        typeof verified.nonce !== 'string' || !verified.nonce ||
        !validNow(now) || !validNow(verified.expiresAt)) {
      return Object.freeze({ accepted: false, reason: 'LEDGER_INPUT_INVALID' });
    }
    if (Date.parse(verified.expiresAt) <= Date.parse(now)) {
      return Object.freeze({ accepted: false, reason: 'APPROVAL_EXPIRED' });
    }
    if (revokedApprovalIds.has(verified.approvalId) || revokedKeyIds.has(verified.keyId)) {
      return Object.freeze({ accepted: false, reason: 'APPROVAL_REVOKED' });
    }
    if (consumedApprovalIds.has(verified.approvalId) || consumedNonces.has(verified.nonce)) {
      return Object.freeze({ accepted: false, reason: 'APPROVAL_REPLAY' });
    }
    // Synchronous check-and-set: atomic only within this single JS process.
    consumedApprovalIds.add(verified.approvalId);
    consumedNonces.add(verified.nonce);
    return Object.freeze({ accepted: true, approvalId: verified.approvalId });
  }
  function revoke(approvalId) {
    if (typeof approvalId !== 'string' || !approvalId || approvalId !== approvalId.trim()) {
      return Object.freeze({ revoked: false, reason: 'REVOCATION_ID_INVALID' });
    }
    revokedApprovalIds.add(approvalId);
    return Object.freeze({ revoked: true, approvalId });
  }
  function revokeKey(keyId) {
    if (typeof keyId !== 'string' || !keyId || keyId !== keyId.trim()) {
      return Object.freeze({ revoked: false, reason: 'REVOCATION_KEY_ID_INVALID' });
    }
    revokedKeyIds.add(keyId);
    return Object.freeze({ revoked: true, keyId });
  }
  function checkUse(verified, context) {
    if (!verified || !verifiedApprovalAttestations.has(verified) ||
        !context || typeof context !== 'object' || !validNow(verified.expiresAt)) {
      return Object.freeze({ allowed: false, reason: 'LEDGER_INPUT_INVALID' });
    }
    let safeContext;
    try {
      // checkUse is public as well as an internal commit precondition. Snapshot
      // here too so direct callers cannot execute accessors or Proxy traps.
      safeContext = parseJsonNoDuplicateKeys(canonicalize(context));
    } catch {
      return Object.freeze({ allowed: false, reason: 'LEDGER_INPUT_INVALID' });
    }
    if (!validNow(safeContext.now)) {
      return Object.freeze({ allowed: false, reason: 'LEDGER_INPUT_INVALID' });
    }
    if (revokedApprovalIds.has(verified.approvalId) || revokedKeyIds.has(verified.keyId)) {
      return Object.freeze({ allowed: false, reason: 'APPROVAL_REVOKED' });
    }
    if (Date.parse(verified.expiresAt) <= Date.parse(safeContext.now)) {
      return Object.freeze({ allowed: false, reason: 'APPROVAL_EXPIRED' });
    }
    if (verified.taskId !== safeContext.taskId || verified.taskSha256 !== safeContext.taskSha256 ||
        verified.sourceRevision !== safeContext.sourceRevision || verified.environment !== safeContext.environment ||
        verified.resourceScope !== safeContext.resourceScope ||
        !Array.isArray(safeContext.operations) ||
        canonicalize([...verified.operations].sort()) !== canonicalize([...safeContext.operations].sort())) {
      return Object.freeze({ allowed: false, reason: 'APPROVAL_SCOPE_MISMATCH' });
    }
    if (!consumedApprovalIds.has(verified.approvalId) || !consumedNonces.has(verified.nonce)) {
      return Object.freeze({ allowed: false, reason: 'APPROVAL_NOT_CONSUMED' });
    }
    return Object.freeze({ allowed: true, approvalId: verified.approvalId });
  }
  function commitUse(verified, context, idempotencyKey, operationDescriptor) {
    if (!verified || !verifiedApprovalAttestations.has(verified) ||
        !context || typeof context !== 'object' ||
        typeof idempotencyKey !== 'string' || !idempotencyKey ||
        !operationDescriptor || typeof operationDescriptor !== 'object' ||
        Array.isArray(operationDescriptor)) {
      return Object.freeze({ committed: false, reason: 'OPERATION_INPUT_INVALID' });
    }
    let operationDigest;
    let safeContext;
    try {
      // Snapshot only canonical plain-data JSON. This rejects accessors,
      // exotic prototypes, cycles and unsupported values before any field is
      // read again by the authorization or digest path.
      safeContext = parseJsonNoDuplicateKeys(canonicalize(context));
      // Time is deliberately excluded: retries may arrive at a later trusted
      // time, while all approval-bound scope fields remain identical.
      operationDigest = canonicalTaskDigest({
        approvalId: verified.approvalId,
        signingKeyId: verified.keyId,
        context: {
          taskId: safeContext.taskId,
          taskSha256: safeContext.taskSha256,
          sourceRevision: safeContext.sourceRevision,
          environment: safeContext.environment,
          resourceScope: safeContext.resourceScope,
          operations: Array.isArray(safeContext.operations) ? [...safeContext.operations].sort() : safeContext.operations,
          policyDigest: safeContext.policyDigest ?? null,
          policyVersion: safeContext.policyVersion ?? null,
          authorityScope: safeContext.authorityScope ?? null,
          leaseId: safeContext.leaseId ?? null,
          fencingEpoch: safeContext.fencingEpoch ?? null
        },
        operationDescriptor
      });
    } catch {
      return Object.freeze({ committed: false, reason: 'OPERATION_INPUT_INVALID' });
    }
    const prior = operations.get(idempotencyKey);
    if (prior) {
      if (prior.operationDigest !== operationDigest) {
        return Object.freeze({ committed: false, reason: 'OPERATION_IDEMPOTENCY_CONFLICT' });
      }
      if (prior.status === 'committed') {
        return Object.freeze({ committed: true, idempotent: true, approvalId: prior.approvalId });
      }
      return Object.freeze({ committed: false, reason: 'OPERATION_OUTCOME_UNKNOWN' });
    }

    const authorization = checkUse(verified, safeContext);
    if (!authorization.allowed) {
      return Object.freeze({ committed: false, reason: authorization.reason });
    }

    // The synthetic side effect is the journal's committed record itself.
    // Never invoke an arbitrary callback here: a callback could re-enter the
    // authority, revoke approval, or perform an external write outside this
    // simulator's linearization point.
    operations.set(idempotencyKey, {
      operationDigest,
      approvalId: verified.approvalId,
      status: 'unknown'
    });
    if (faultState.failBeforeCommit) {
      faultState.failBeforeCommit = false;
      return Object.freeze({ committed: false, reason: 'OPERATION_OUTCOME_UNKNOWN' });
    }
    operations.set(idempotencyKey, {
      operationDigest,
      approvalId: verified.approvalId,
      status: 'committed'
    });
    if (faultState.loseResponseAfterCommit) {
      faultState.loseResponseAfterCommit = false;
      return Object.freeze({ committed: false, reason: 'OPERATION_OUTCOME_UNKNOWN' });
    }
    return Object.freeze({ committed: true, idempotent: false, approvalId: verified.approvalId });
  }
  function operationSnapshot() {
    return Object.freeze([...operations.entries()].map(([idempotencyKey, row]) =>
      Object.freeze({ idempotencyKey, ...row })));
  }
  return Object.freeze({ consume, revoke, revokeKey, checkUse, commitUse, operationSnapshot });
}


const verifiedSyntheticCheckpointAttestations = new WeakSet();

function isStrictUtcTimestamp(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return false;
  const milliseconds = Date.parse(value);
  return Number.isFinite(milliseconds) &&
    new Date(milliseconds).toISOString().slice(0, 19) + 'Z' === value;
}

function createSyntheticSignedCheckpoint(payload, keyId, privateKeyPem) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      utilTypes.isProxy(payload) ||
      typeof keyId !== 'string' || !keyId || typeof privateKeyPem !== 'string' || !privateKeyPem) {
    throw new Error('SYNTHETIC_CHECKPOINT_SIGNING_INPUT_INVALID');
  }
  try {
    payload = parseJsonNoDuplicateKeys(canonicalize(payload));
  } catch {
    throw new Error('SYNTHETIC_CHECKPOINT_PAYLOAD_INVALID');
  }
  const required = ['checkpoint_id', 'witness_id', 'policy_id', 'sequence', 'version',
    'digest', 'epoch', 'previous_checkpoint_hash', 'issued_at'];
  if (required.some(key => !Object.hasOwn(payload, key)) ||
      typeof payload.checkpoint_id !== 'string' || !payload.checkpoint_id ||
      typeof payload.witness_id !== 'string' || !payload.witness_id ||
      typeof payload.policy_id !== 'string' || !payload.policy_id ||
      !Number.isSafeInteger(payload.sequence) || payload.sequence < 1 ||
      typeof payload.version !== 'string' || !payload.version ||
      typeof payload.digest !== 'string' || !/^[a-f0-9]{64}$/.test(payload.digest) ||
      !Number.isSafeInteger(payload.epoch) || payload.epoch < 1 ||
      typeof payload.previous_checkpoint_hash !== 'string' || !/^[a-f0-9]{64}$/.test(payload.previous_checkpoint_hash) ||
      !isStrictUtcTimestamp(payload.issued_at)) {
    throw new Error('SYNTHETIC_CHECKPOINT_PAYLOAD_INVALID');
  }
  const canonicalPayload = canonicalize(payload);
  const signedMessage = canonicalize({ domain: 'ILS-AES-SYNTHETIC-CHECKPOINT-V1', key_id: keyId, payload });
  const signature = crypto.sign(null, Buffer.from(signedMessage, 'utf8'), privateKeyPem).toString('base64url');
  return Object.freeze({
    algorithm: 'Ed25519',
    key_id: keyId,
    payload: deepFreeze(JSON.parse(canonicalPayload)),
    signature
  });
}

function verifySyntheticSignedCheckpoint(envelope, context, keyRegistry) {
  const reject = reason => Object.freeze({ verified: false, reason });
  try {
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope) ||
        !context || typeof context !== 'object' || Array.isArray(context) || utilTypes.isProxy(context) ||
        !keyRegistry || typeof keyRegistry !== 'object' ||
        Array.isArray(keyRegistry) || utilTypes.isProxy(keyRegistry)) {
      return reject('CHECKPOINT_INPUT_INVALID');
    }
    envelope = parseJsonNoDuplicateKeys(canonicalize(envelope));
    context = parseJsonNoDuplicateKeys(canonicalize(context));
    if (Object.keys(envelope).length !== 4 ||
        !['algorithm', 'key_id', 'payload', 'signature'].every(key => Object.hasOwn(envelope, key)) ||
        envelope.algorithm !== 'Ed25519' || typeof envelope.key_id !== 'string' ||
        !envelope.key_id || typeof envelope.signature !== 'string' ||
        !/^[A-Za-z0-9_-]+$/.test(envelope.signature)) {
      return reject('CHECKPOINT_ENVELOPE_INVALID');
    }
    const payload = envelope.payload;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return reject('CHECKPOINT_PAYLOAD_INVALID');
    const required = ['checkpoint_id', 'witness_id', 'policy_id', 'sequence', 'version',
      'digest', 'epoch', 'previous_checkpoint_hash', 'issued_at'];
    if (Object.keys(payload).length !== required.length || required.some(key => !Object.hasOwn(payload, key)) ||
        typeof payload.checkpoint_id !== 'string' || !payload.checkpoint_id ||
        typeof payload.witness_id !== 'string' || !payload.witness_id ||
        typeof payload.policy_id !== 'string' || !payload.policy_id ||
        !Number.isSafeInteger(payload.sequence) || payload.sequence < 1 ||
        typeof payload.version !== 'string' || !payload.version ||
        typeof payload.digest !== 'string' || !/^[a-f0-9]{64}$/.test(payload.digest) ||
        !Number.isSafeInteger(payload.epoch) || payload.epoch < 1 ||
        typeof payload.previous_checkpoint_hash !== 'string' || !/^[a-f0-9]{64}$/.test(payload.previous_checkpoint_hash) ||
        !isStrictUtcTimestamp(payload.issued_at)) {
      return reject('CHECKPOINT_PAYLOAD_INVALID');
    }
    if (payload.witness_id !== context.witnessId || payload.policy_id !== context.policyId) {
      return reject('CHECKPOINT_SCOPE_MISMATCH');
    }
    if (!Number.isSafeInteger(context.expectedSequence) || context.expectedSequence < 1 ||
        payload.sequence !== context.expectedSequence ||
        !Number.isSafeInteger(context.minimumSequence) || payload.sequence < context.minimumSequence) {
      return reject('CHECKPOINT_STALE_OR_REPLAYED');
    }
    if (typeof context.expectedVersion !== 'string' || !context.expectedVersion ||
        typeof context.expectedDigest !== 'string' || !/^[a-f0-9]{64}$/.test(context.expectedDigest)) {
      return reject('CHECKPOINT_EXPECTED_STATE_INVALID');
    }
    if (payload.version !== context.expectedVersion || payload.digest !== context.expectedDigest) {
      return reject('CHECKPOINT_STATE_MISMATCH');
    }
    if (!Number.isSafeInteger(context.expectedEpoch) || context.expectedEpoch < 1 ||
        payload.epoch !== context.expectedEpoch) {
      return reject('CHECKPOINT_EPOCH_MISMATCH');
    }
    if (payload.previous_checkpoint_hash !== context.expectedPreviousCheckpointHash) {
      return reject('CHECKPOINT_CHAIN_MISMATCH');
    }
    if (!isStrictUtcTimestamp(context.now) ||
        !Number.isSafeInteger(context.maximumAgeMs) || context.maximumAgeMs < 1 ||
        Date.parse(payload.issued_at) > Date.parse(context.now)) {
      return reject('CHECKPOINT_TIME_INVALID');
    }
    if (Date.parse(context.now) - Date.parse(payload.issued_at) > context.maximumAgeMs) {
      return reject('CHECKPOINT_EXPIRED');
    }
    const registryEntry = Object.getOwnPropertyDescriptor(keyRegistry, envelope.key_id);
    if (!registryEntry || !Object.hasOwn(registryEntry, 'value')) return reject('CHECKPOINT_SIGNING_KEY_UNTRUSTED');
    const keyFields = ['algorithm', 'purpose', 'status', 'publicKeyPem', 'not_before', 'expires_at'];
    const keyRecord = registryEntry.value;
    if (!keyRecord || typeof keyRecord !== 'object' || Array.isArray(keyRecord) ||
        utilTypes.isProxy(keyRecord) || Reflect.ownKeys(keyRecord).length !== keyFields.length ||
        keyFields.some(field => !Object.hasOwn(keyRecord, field))) {
      return reject('CHECKPOINT_SIGNING_KEY_UNTRUSTED');
    }
    const key = readOwnDataRecord(keyRecord, keyFields);
    if (!key || key.algorithm !== 'Ed25519' || key.purpose !== 'ils-aes-policy-checkpoint' ||
        key.status !== 'active' || typeof key.publicKeyPem !== 'string' ||
        !isStrictUtcTimestamp(key.not_before) || !isStrictUtcTimestamp(key.expires_at) ||
        Date.parse(context.now) < Date.parse(key.not_before) ||
        Date.parse(context.now) >= Date.parse(key.expires_at)) {
      return reject('CHECKPOINT_SIGNING_KEY_UNTRUSTED');
    }
    const signature = Buffer.from(envelope.signature, 'base64url');
    if (signature.length !== 64 || signature.toString('base64url') !== envelope.signature ||
        !crypto.verify(null, Buffer.from(canonicalize({ domain: 'ILS-AES-SYNTHETIC-CHECKPOINT-V1', key_id: envelope.key_id, payload }), 'utf8'), key.publicKeyPem, signature)) {
      return reject('CHECKPOINT_SIGNATURE_INVALID');
    }
    const attestation = Object.freeze({
      verified: true,
      checkpointId: payload.checkpoint_id,
      witnessId: payload.witness_id,
      policyId: payload.policy_id,
      sequence: payload.sequence,
      version: payload.version,
      digest: payload.digest,
      epoch: payload.epoch,
      previousCheckpointHash: payload.previous_checkpoint_hash,
      verification: 'ephemeral_synthetic_signature_and_chain_context_only'
    });
    verifiedSyntheticCheckpointAttestations.add(attestation);
    return attestation;
  } catch {
    return reject('CHECKPOINT_VERIFICATION_ERROR');
  }
}

function isVerifiedSyntheticCheckpoint(value) {
  return Boolean(value && verifiedSyntheticCheckpointAttestations.has(value));
}

module.exports = { parseJsonNoDuplicateKeys, canonicalize, canonicalTaskDigest, policyDigest, verifyPolicyBundle, createSyntheticPolicyVersionLedger, createSyntheticTransactionalPolicyLedger, createSyntheticSharedPolicyLedgerCoordinator, createSyntheticRestartWitness, createSyntheticRestartAwareCoordinator, verifySyntheticPolicyLedgerSnapshot, createSyntheticSignedCheckpoint, verifySyntheticSignedCheckpoint, isVerifiedSyntheticCheckpoint, verifyApprovalEnvelope, createSyntheticApprovalLedger, createSyntheticTransactionalApprovalAuthority };
