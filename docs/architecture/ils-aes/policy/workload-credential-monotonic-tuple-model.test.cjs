'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { compareMonotonicTuple } = require('./workload-credential-monotonic-tuple-model.cjs');

const base = Object.freeze({
  issuerId: 'issuer-a', keyId: 'key-a', keyGeneration: 4, revocationEpoch: 2,
  jtiSequence: 8, witnessTerm: 3, fencingEpoch: 11,
  checkpointId: 'checkpoint-8', checkpointHash: 'a'.repeat(64)
});
const next = (overrides = {}) => ({ ...base, ...overrides });

test('identical tuple is unchanged', () => {
  assert.deepEqual(compareMonotonicTuple(base, next()), { decision: 'TUPLE_UNCHANGED' });
});

test('each monotonic dimension advances independently without conflation', () => {
  const cases = [
    ['keyGeneration', 5], ['revocationEpoch', 3], ['jtiSequence', 9],
    ['witnessTerm', 4], ['fencingEpoch', 12]
  ];
  for (const [field, value] of cases) {
    const result = compareMonotonicTuple(base, next({
      [field]: value, checkpointId: 'checkpoint-9', checkpointHash: 'b'.repeat(64)
    }));
    assert.equal(result.decision, 'MONOTONIC_ADVANCE_CANDIDATE', field);
    assert.deepEqual(result.advancedDimensions, [field], field);
  }
});

test('multiple dimensions may advance but remain individually identified', () => {
  const result = compareMonotonicTuple(base, next({
    keyGeneration: 5, jtiSequence: 9, fencingEpoch: 12,
    checkpointId: 'checkpoint-9', checkpointHash: 'b'.repeat(64)
  }));
  assert.deepEqual(result, {
    decision: 'MONOTONIC_ADVANCE_CANDIDATE',
    advancedDimensions: ['keyGeneration', 'jtiSequence', 'fencingEpoch']
  });
});

test('rollback in any one independent dimension is held', () => {
  for (const field of ['keyGeneration', 'revocationEpoch', 'jtiSequence', 'witnessTerm', 'fencingEpoch']) {
    assert.equal(compareMonotonicTuple(base, next({
      [field]: base[field] - 1, checkpointId: 'checkpoint-9', checkpointHash: 'b'.repeat(64)
    })).decision, 'HOLD_MONOTONIC_ROLLBACK', field);
  }
});

test('a non-JTI dimension may advance with a new checkpoint hash', () => {
  const result = compareMonotonicTuple(base, next({
    witnessTerm: 4, checkpointId: 'checkpoint-9', checkpointHash: 'b'.repeat(64)
  }));
  assert.equal(result.decision, 'MONOTONIC_ADVANCE_CANDIDATE');
  assert.deepEqual(result.advancedDimensions, ['witnessTerm']);
});

test('same counters with a changed checkpoint identity or hash is equivocation', () => {
  assert.equal(compareMonotonicTuple(base, next({ checkpointHash: 'b'.repeat(64) })).decision,
    'HOLD_CHECKPOINT_EQUIVOCATION');
  assert.equal(compareMonotonicTuple(base, next({ checkpointId: 'checkpoint-other' })).decision,
    'HOLD_CHECKPOINT_EQUIVOCATION');
});

test('advance cannot reuse checkpoint ID or hash', () => {
  assert.equal(compareMonotonicTuple(base, next({
    jtiSequence: 9, checkpointHash: 'b'.repeat(64)
  })).decision, 'HOLD_CHECKPOINT_NOT_ADVANCED');
  assert.equal(compareMonotonicTuple(base, next({
    jtiSequence: 9, checkpointId: 'checkpoint-9'
  })).decision, 'HOLD_CHECKPOINT_NOT_ADVANCED');
});

test('cross-lineage tuple substitution is held', () => {
  assert.equal(compareMonotonicTuple(base, next({ issuerId: 'issuer-b' })).decision,
    'HOLD_LINEAGE_MISMATCH');
  assert.equal(compareMonotonicTuple(base, next({ keyId: 'key-b' })).decision,
    'HOLD_LINEAGE_MISMATCH');
});

test('malformed, extra-field, symbol, accessor and proxy tuples fail closed', () => {
  assert.equal(compareMonotonicTuple(base, { ...base, extra: true }).decision, 'HOLD_INVALID_TUPLE');
  const symbol = next(); symbol[Symbol('extra')] = true;
  assert.equal(compareMonotonicTuple(base, symbol).decision, 'HOLD_INVALID_TUPLE');
  const hidden = next(); Object.defineProperty(hidden, 'hidden', { value: true });
  assert.equal(compareMonotonicTuple(base, hidden).decision, 'HOLD_INVALID_TUPLE');
  let called = false;
  const accessor = next();
  Object.defineProperty(accessor, 'keyGeneration', {
    enumerable: true, get() { called = true; return 4; }
  });
  assert.equal(compareMonotonicTuple(base, accessor).decision, 'HOLD_INVALID_TUPLE');
  assert.equal(called, false);
  let trapCalled = false;
  const proxy = new Proxy(next(), { ownKeys() { trapCalled = true; throw new Error('trap'); } });
  assert.equal(compareMonotonicTuple(base, proxy).decision, 'HOLD_INVALID_TUPLE');
  assert.equal(trapCalled, false);
});

test('inputs are not mutated and result dimension list is frozen', () => {
  const candidate = next({ jtiSequence: 9, checkpointId: 'checkpoint-9', checkpointHash: 'b'.repeat(64) });
  const before = structuredClone(candidate);
  const result = compareMonotonicTuple(base, candidate);
  assert.deepEqual(candidate, before);
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.advancedDimensions), true);
});
