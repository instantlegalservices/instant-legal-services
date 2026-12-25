'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { decideRetry } = require('./workload-credential-transition-retry-model.cjs');

test('no existing intent permits preparation of a new immutable intent', () => {
  assert.deepEqual(decideRetry(null, { transitionId: 't-1', requestDigest: 'd-1' }),
    { decision: 'PREPARE_NEW_INTENT' });
});

test('exact same transition ID and digest reconcile the original intent', () => {
  const stored = { transitionId: 't-1', requestDigest: 'd-1' };
  const retry = { transitionId: 't-1', requestDigest: 'd-1' };
  assert.deepEqual(decideRetry(stored, retry), { decision: 'RECONCILE_SAME_INTENT' });
});

test('same transition ID with changed digest enters HOLD', () => {
  assert.deepEqual(decideRetry(
    { transitionId: 't-1', requestDigest: 'd-1' },
    { transitionId: 't-1', requestDigest: 'd-2' }
  ), { decision: 'HOLD_IDEMPOTENCY_CONFLICT' });
});

test('different transition ID cannot overtake an unresolved intent', () => {
  assert.deepEqual(decideRetry(
    { transitionId: 't-1', requestDigest: 'd-1' },
    { transitionId: 't-2', requestDigest: 'd-2' }
  ), { decision: 'BLOCK_UNRESOLVED_INTENT' });
});

test('malformed, accessor-backed and proxy records are rejected without getter or trap execution', () => {
  assert.deepEqual(decideRetry(null, null), { decision: 'REJECT_INVALID_REQUEST' });
  assert.deepEqual(decideRetry(null, { transitionId: '', requestDigest: 'd-1' }),
    { decision: 'REJECT_INVALID_REQUEST' });

  let getterCalled = false;
  const accessor = { requestDigest: 'd-1' };
  Object.defineProperty(accessor, 'transitionId', {
    enumerable: true,
    get() { getterCalled = true; return 't-1'; }
  });
  assert.deepEqual(decideRetry(null, accessor), { decision: 'REJECT_INVALID_REQUEST' });
  assert.equal(getterCalled, false);

  let trapCalled = false;
  const proxy = new Proxy({ transitionId: 't-1', requestDigest: 'd-1' }, {
    get() { trapCalled = true; throw new Error('unexpected get trap'); },
    ownKeys() { trapCalled = true; throw new Error('unexpected ownKeys trap'); }
  });
  assert.deepEqual(decideRetry(null, proxy), { decision: 'REJECT_INVALID_REQUEST' });
  assert.equal(trapCalled, false);
});

test('unknown extra fields in request or stored intent are rejected', () => {
  assert.deepEqual(decideRetry(null, {
    transitionId: 't-1', requestDigest: 'd-1', scope: 'unexpected'
  }), { decision: 'REJECT_INVALID_REQUEST' });

  assert.deepEqual(decideRetry(
    { transitionId: 't-1', requestDigest: 'd-1', scope: 'unexpected' },
    { transitionId: 't-1', requestDigest: 'd-1' }
  ), { decision: 'HOLD_INVALID_STORED_INTENT' });
});

test('symbol, non-enumerable, null-prototype, array and proxy records fail closed', () => {
  const symbolRequest = { transitionId: 't-1', requestDigest: 'd-1' };
  symbolRequest[Symbol('extra')] = 'unexpected';
  assert.deepEqual(decideRetry(null, symbolRequest),
    { decision: 'REJECT_INVALID_REQUEST' });

  const hiddenRequest = { transitionId: 't-1', requestDigest: 'd-1' };
  Object.defineProperty(hiddenRequest, 'hidden', { value: true, enumerable: false });
  assert.deepEqual(decideRetry(null, hiddenRequest),
    { decision: 'REJECT_INVALID_REQUEST' });

  const nullPrototype = Object.assign(Object.create(null), {
    transitionId: 't-1', requestDigest: 'd-1'
  });
  assert.deepEqual(decideRetry(null, nullPrototype),
    { decision: 'REJECT_INVALID_REQUEST' });

  assert.deepEqual(decideRetry(null, ['t-1', 'd-1']),
    { decision: 'REJECT_INVALID_REQUEST' });

  const proxyStored = new Proxy({ transitionId: 't-1', requestDigest: 'd-1' }, {
    getPrototypeOf() { throw new Error('stored proxy trap'); }
  });
  assert.deepEqual(decideRetry(proxyStored,
    { transitionId: 't-1', requestDigest: 'd-1' }),
  { decision: 'HOLD_INVALID_STORED_INTENT' });
});

test('malformed stored intent fails closed', () => {
  assert.deepEqual(decideRetry({ transitionId: 't-1', requestDigest: '' },
    { transitionId: 't-1', requestDigest: 'd-1' }),
  { decision: 'HOLD_INVALID_STORED_INTENT' });
});
